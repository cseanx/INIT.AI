# INIT.AI Backend

FastAPI backend for the INIT.AI platform, deployed on **Vercel** (project
`backend`, entrypoint `app.main:app`, see `vercel.json`). Production uses
PostgreSQL (Neon); local development defaults to a separate SQLite database so
it cannot alter production.

## Do I still need to run `uvicorn app.main:app`?

Usually **no**. The production/preview deployment is always live at

```
https://backend-phi-gray-27.vercel.app
```

and the frontend `.env` points straight at it via `VITE_API_URL`, so
`npm run dev` works with zero local backend processes.

A local uvicorn instance is only needed when you want to:

- debug API behavior locally,
- develop against an isolated local database,
- test schema or seeding changes before deploying.

To use a local server instead of the hosted one, set `VITE_API_URL=http://localhost:8000`
in the root `.env` (and re-enable the Vite proxy block in `vite.config.ts` if you prefer same-origin calls), then follow the steps below.

## Requirements

- Python 3.12+
- SQLite for the default local setup (built into Python)
- PostgreSQL only if you want production parity (local Postgres or a Neon
  **dev branch**)

## Setup

```bash
cd backend
python -m venv .venv
# Windows:  .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# The example already points at sqlite:///./local.db
```

The local database file is `backend/local.db` and is gitignored. Never put the
production Neon connection string in `backend/.env`; production credentials
belong only in the deployment environment.

## Database isolation

| Environment | Database | Notes |
|---|---|---|
| Local default | `backend/local.db` (SQLite) | Separate from production; schema comes from `Base.metadata.create_all` on startup |
| Local Postgres parity | local Postgres or Neon dev branch | Use a dev-only connection string |
| Production | Neon (Vercel env) | Never used by a local backend |

If you need to inspect production, use a read-only database role or a Neon
branch, not the app's local `.env`.

## Run locally (optional)

```bash
python -m uvicorn app.main:app --reload
```

API docs: http://localhost:8000/docs

On startup the app runs `Base.metadata.create_all(engine)` plus an additive
column sync (`app/db/ensure.py`), so a fresh database comes up usable without
a manual migration step.

For local SQLite this is the schema path; Alembic migrations target the
Postgres schema. On an existing Postgres database that was brought forward by
startup sync, running `alembic upgrade head` can try to replay changes that
already exist. Check `SELECT version_num FROM alembic_version` first; if the
schema objects are already present, use `alembic stamp <revision>` to align
history instead of `upgrade`.

## Tests

```bash
pip install pytest httpx2        # dev-only dependencies (not in requirements.txt)
python -m pytest tests -q
```

The suite uses an in-memory SQLite database with auth stubbed out — no
PostgreSQL or network access required.

## Pilot hotspot snapshots (32 LGUs)

`/api/hotspots/latest?city=...` serves the newest persisted snapshot for any
supported LGU listed in `app/services/pilot_areas.py`: the 17 NCR
cities/municipalities and the 15 Oriental Mindoro cities/municipalities.
If the database has none, it serves the bundled snapshot from
`app/data/hotspots_ncr/<slug>.json` or
`app/data/hotspots_oriental_mindoro/<slug>.json`; the old
`app/data/hotspots_qc_latest.json` remains as a Quezon City compatibility
alias. Unsupported LGUs return 404. There is no mock hotspot fallback.

`/api/hotspots/overview` returns the same newest snapshot for all 32 LGUs in
one compact payload (summary plus barangay rows as arrays, column order in
`row_fields`). The Heat Map overview uses it instead of 32 `latest` requests
and falls back to those when the endpoint is missing. Both endpoints are
cacheable for five minutes, so a refreshed snapshot can take a few minutes to
appear.

Refresh from `backend/`:

```bash
python -m app.jobs.hotspots_ncr                        # write all bundled NCR JSON snapshots
python -m app.jobs.hotspots_oriental_mindoro           # write all bundled Oriental Mindoro snapshots
python -m app.jobs.hotspots_region --region oriental-mindoro --persist
python -m app.jobs.hotspots_ncr --persist --if-newer   # skip when already current
python -m app.jobs.hotspots_oriental_mindoro --persist --if-newer
```

The `Refresh pilot hotspot snapshots` GitHub Actions workflow runs both region
jobs daily with `--if-newer`. When the `DATABASE_URL` repository secret is set
they also write to the production database; the bundled JSON commit updates the
frontend fallback and triggers deployment. Manual runs can enable **force** to
rebuild and persist the current period even when it is already bundled.

The job reads NASA MODIS Aqua `MYD11A2` 8-day daytime LST and `QC_Day` from the
Microsoft Planetary Computer, selects the newest composite that has enough
clear-sky pixels for every LGU in the region, computes zonal p90 values for all
barangays (`app/data/barangays_ncr.geojson` for 1,715 NCR barangays and
`app/data/barangays_oriental_mindoro.geojson` for 426 Oriental Mindoro
barangays, sourced from `faeldon/philippines-json-maps` PSGC 3Q 2026), samples
ESA WorldCover 2021 v200 reference land-cover fractions
(`app/jobs/decision_layers.py`), and area-weights WorldPop 2020 UN-adjusted
constrained 100 m population estimates to each barangay. It also builds a
separate Sentinel-2 L2A dry-season (January–May) canopy proxy series for
2019–2026 at 40 m (`app/jobs/canopy_series.py`): annual clear-sky median NDVI, a
single NDVI threshold calibrated against WorldCover 2021 tree pixels within the
region and applied to every year, and validation against the 2021 reference.
Severity comes from per-LGU quantiles. It needs network access but no API key. A
barangay needs at least 30% clear-sky pixels; otherwise it is reported as
missing data rather than estimated. WorldPop is downloaded once to
`backend/.cache/worldpop/` (override with `INITAI_WORLDPOP_RASTER`); annual
Sentinel-2 composites are cached per region under `backend/.cache/canopy/`
(`INITAI_CANOPY_CACHE=0` forces recompute; `INITAI_CANOPY_CACHE_ALL=1` also
caches 2026). Both caches are gitignored.

Each LGU payload includes every barangay (not just hotspots), population,
`tree_cover_pct` (WorldCover 2021 reference), `canopy_years` (2019–2026 proxy),
`canopy_proxy_latest_pct`, `canopy_proxy_change_pp`, an LGU summary with
WorldPop exposure totals and `canopy_series` metadata/validation/statistics,
land-cover composition, mitigation recommendations with residents exposed, and a
SHA-256 `snapshot_hash` (`method_version = ncr-8day-v3` /
`summary_version = ncr-summary-v3` for NCR, `om-8day-v1` / `om-summary-v3` for
Oriental Mindoro). Proxy values are screening estimates and are never mixed into
the WorldCover 2021 reference map. Report creation recomputes its metrics
server-side from that LGU's snapshot and stores the hash, period, and method
version as provenance; the client cannot submit its own environmental numbers.

Bundled files are also copied to `../public/data/hotspots_ncr/` and
`../public/data/hotspots_oriental_mindoro/` for the frontend fallback, with the
legacy QC alias at `../public/data/hotspots_qc_latest.json`.

## Migrations (Alembic)

Use these against a Postgres database (local Postgres, Neon dev branch, or
staging) — not the SQLite local default and not production unless you are
deliberately managing it:

```bash
alembic upgrade head      # apply migrations
alembic revision --autogenerate -m "describe change"   # new migration
alembic downgrade -1      # roll back one step
```

## Seed demo data

The seed script creates missing local tables first, so this works on a fresh
SQLite database:

```bash
python -m app.db.seed
```

The seed upserts only the demo users (fixing password hashes on re-runs). No
heat, canopy, mitigation, or report rows are seeded: the live product reads
the real hotspot snapshot.

### Demo accounts (development only)

| Role                | Email             | Password        |
|---------------------|-------------------|-----------------|
| LGU Administrator   | admin@init.ai     | admin123        |
| Climate Analyst     | analyst@init.ai   | analyst123      |
| Field Coordinator   | coordinator@init.ai | coordinator123 |

Passwords are stored as Argon2id hashes — never in plaintext. These
credentials are for local development only.

## Endpoints

All routes are mounted under `/api`.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST   | /api/auth/login | – | Authenticate, sets an HTTP-only session cookie |
| POST   | /api/auth/logout | – | Invalidates the session and clears the cookie |
| GET    | /api/auth/me | – | Current authenticated user (401 if none) |
| GET    | /api/health | - | Service health check |
| GET    | /api/hotspots/overview | - | Compact newest snapshots for all pilot LGUs (Heat Map overview) |
| GET    | /api/hotspots/latest?city=Quezon%20City | - | Newest real hotspot snapshot (DB, else bundled JSON) |
| GET    | /api/preferences | ✓ | Get the current user's preferences |
| PUT    | /api/preferences | ✓ | Update the current user's preferences |
| GET    | /api/mitigation/projects?city=Quezon%20City | ✓ | Tracked mitigation interventions with linked report summary |
| POST   | /api/mitigation/projects | ✓ | Create a tracked intervention (owner assigned server-side) |
| PATCH  | /api/mitigation/projects/{id} | ✓ | Update status, budget, location, notes, or report link (owner or LGU Administrator) |
| DELETE | /api/mitigation/projects/{id} | ✓ | Delete a tracked intervention (owner or LGU Administrator) |
| GET    | /api/reports | ✓ | Reports, newest first (incl. attestation summary) |
| GET    | /api/reports/{id} | ✓ | Single report |
| POST   | /api/reports | ✓ | Create a report (owner assigned server-side) |
| PUT    | /api/reports/{id} | ✓ | Update a report (owner or LGU Administrator) |
| DELETE | /api/reports/{id} | ✓ | Delete a report (owner or LGU Administrator) |
| GET    | /api/reports/{id}/attestation-message | ✓ | Server-authoritative content hash + canonical payload |
| GET    | /api/reports/{id}/xdr-prepare | ✓ | Week 2: unsigned XDR preparation params (hash + prevHash + contract + args) |
| GET    | /api/reports/{id}/attestation | ✓ | Persisted Stellar proof history |
| POST   | /api/reports/{id}/attestation | ✓ | Record a confirmed on-chain attestation (owner or LGU Administrator) |
| GET    | /api/stellar/attestation/{hash} | – | Public lookup: proof by report hash |
| POST   | /api/stellar/geojson-hash | – | Week 2: deterministic GeoJSON hashing pipeline |
| POST   | /api/stellar/simulate | – | Week 2: Soroban RPC simulation proxy with structured codes |
| GET    | /api/climate/status | ✓ | Assistant mode, snapshot availability, and today's remaining quota |
| POST   | /api/climate/ask | ✓ | Grounded answer (Gemini when available, deterministic rules fallback) |

## Climate Intelligence (grounded Gemini + rules fallback)

`POST /api/climate/ask` answers questions over the selected NCR or Oriental
Mindoro LGU's latest hotspot snapshot, its mitigation recommendations, and
stored reports for that LGU. It never uses open-web knowledge or invents
measurements.

1. Hard scope checks refuse questions about other LGUs/unsupported areas,
   verified tree loss/deforestation, canopy before 2019 or after 2026,
   air/weather/hourly data, cooling/cost estimates, and health/legal advice
   before any model call. WorldPop 2020 exposure, the ESA WorldCover 2021
   reference, and the separate Sentinel-2 dry-season canopy proxy (2019–2026)
   are grounded in the snapshot and answered with their caveats.
2. When `GEMINI_API_KEY` is configured, a compact context of relevant snapshot
   rows (top/low-canopy/named barangays), summary metrics, recommendations, and
   recent reports is sent to Gemini with a strict grounded prompt and JSON
   response schema. The key stays server-side in the `x-goog-api-key` header.
3. Gemini output is validated before use: citation IDs must exist in the
   supplied context, every decimal/unit number must appear in the context, and
   uncited answers are rejected.
4. If Gemini is not configured, its per-user daily cap is reached, the provider
   is unavailable, or validation rejects the output, the same question is
   answered by the deterministic rule engine (`fallbackReason` explains why).
5. Per-user daily counters live in the `climate_usage` table: Gemini calls are
   capped separately from total questions so fallback stays available.

Gemini model defaults to `gemini-3.5-flash-lite` and is configurable via
`GEMINI_MODEL`. See `.env.example` for the full settings. Answers include
citations, snapshot period/hash, `source` (`gemini` or `rules`), and optional
`fallbackReason`; responses are rendered as plain text in the UI, never raw
HTML. Free-tier Gemini may use submitted content to improve Google products;
only public pilot snapshot data and stored report fields are sent.

## Report authorization

Reports are created with a server-assigned owner (`reports.created_by_id`).
Only that owner or an `LGU Administrator` can edit, delete, or record an
attestation for it; every other authenticated account gets `403`. Lists and
single-report reads stay public, matching the demo evidence links.

Legacy rows that predate ownership are assigned to the earliest LGU
Administrator on startup/migration; if no administrator exists they stay
administrator-managed. Clients cannot set or transfer ownership through any
request body.

## Email delivery

`app/services/email.py` sends over SMTP when `SMTP_HOST` is configured and
otherwise logs messages to stdout. Production deployments must configure SMTP
(or callers can swap the service for a provider API) or new accounts cannot
receive verification links and cannot log in. Set `EMAIL_LOG_ENABLED=false`
once SMTP is configured so one-time links stay out of server logs.

`DEMO_BYPASS_EMAILS` is empty by default, so every account must verify its
email before login. Seed/demo accounts are created verified; set the variable
only for local accounts that cannot receive mail. If SMTP delivery fails, the
API logs the error (never the message body) and callers keep their generic,
enumeration-safe response.

## Project layout

```
app/
├── main.py          # FastAPI app, CORS, router wiring, schema bootstrap
├── core/config.py   # Settings from environment / .env (incl. STELLAR_RPC_URL)
├── db/              # Engine, session, Base, bootstrap helpers, seed script
├── models/          # SQLAlchemy ORM models
├── schemas/         # Pydantic request/response schemas
├── api/             # Route modules (one per resource)
└── services/        # Report hashing, GeoJSON hashing, Horizon verify, RPC simulate
alembic/             # Migrations
tests/               # pytest suite (SQLite in-memory)
docs/                # canonical-v1.md (hashing spec), rpc-errors.md (simulation matrix)
```

## Frontend integration

The React app talks to this API through `src/services/api.ts`. The base URL
comes from `VITE_API_URL` in the root `.env` — currently the deployed Vercel
URL above, which is why no local server process is needed. Read endpoints
fall back to bundled mock data when the API is unreachable; writes require a
live backend and an authenticated session.

Cross-site cookies: the frontend (`*.vercel.app`) and this API live on
different sites, so the session cookie is issued `SameSite=None; Secure`
(see `app/core/config.py`).

## Notes

- Database credentials live only in `backend/.env` (git-ignored); they are
  never exposed to the frontend.
- Stellar attestation verification is network-aware (Testnet by default;
  Mainnet only behind the explicit contract-id + ACK opt-in); the expected
  contract id is pinned server-side and Horizon is queried read-only —
  no keys or secrets live in this service.
