# INIT.AI

### AI-Powered Urban Heat Intelligence for Philippine Cities

**Monitor urban heat. Verify what matters on Stellar.**

[![Status](https://img.shields.io/badge/Status-Testnet_Alpha-18181b?style=flat-square)](https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3) [![Stellar](https://img.shields.io/badge/Stellar-Soroban-7D00FF?style=flat-square&logo=stellar&logoColor=white)](https://developers.stellar.org/docs/learn/fundamentals/contract-development) [![React](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev) [![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev) [![FastAPI](https://img.shields.io/badge/FastAPI-0.1-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com) [![Rust](https://img.shields.io/badge/Rust-Soroban-dea584?style=flat-square&logo=rust&logoColor=black)](https://soroban.stellar.org) [![License](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)](LICENSE)

[Live dApp](https://www.initai.site) · [User Guide](https://www.initai.site/docs) · [Contract on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3) · [Run Locally](#getting-started) · [Canonical Spec](#canonicalization-specification-initai-canonical-v1)

> **Important:** The deployed INIT.AI instance runs on **Stellar Testnet**. The code is Mainnet-capable behind an explicit two-key opt-in, but **no Mainnet contract is deployed** and no production audit or official endorsement is claimed. Attestations are wallet-submitted, not LGU-certified. See [`contracts/soroban/MAINNET-RUNBOOK.md`](contracts/soroban/MAINNET-RUNBOOK.md).

INIT.AI is a climate intelligence platform designed to help cities understand, monitor, and respond to **urban heat** using satellite-derived environmental data, geospatial analysis, and AI-assisted insights.

The platform transforms complex environmental data into actionable information for local governments, climate analysts, and field teams.

---

## Getting started

```bash
npm install
cp .env.example .env              # frontend env (VITE_API_URL, Stellar Testnet config)
# for local backend only:
cp backend/.env.example backend/.env   # defaults to local SQLite (backend/local.db)
npm run dev        # start the Vite dev server
npm run build      # typecheck + production build (outputs to dist/)
npm run preview    # serve the production build
```

The public user guide lives in [`docs-site/`](docs-site/) and is served from the main site at `https://www.initai.site/docs` (the legacy `docs.initai.site` deployment redirects there). The root Vercel build embeds the guide into `dist/docs`:

```bash
npm run docs:dev     # local guide at http://localhost:4321/docs/
npm run docs:build   # static build -> docs-site/dist (base /docs)
npm run build:full   # app build + embedded docs -> dist/docs
```

`npm run docs:embed` refreshes `dist/docs` after a frontend build; Vercel runs the equivalent via `scripts/embed-docs.mjs` and `vercel.json`.

> Backend is deployed at `https://api.initai.site` — `npm run dev` can also run against it, but local backend development defaults to an isolated SQLite database. Never point a local `backend/.env` at the production Neon database; use a Neon dev branch instead. For local API/database work see [`backend/README.md`](backend/README.md).

## Search and discovery

- `index.html` carries a unique title and meta description, canonical URL, Open Graph/Twitter cards, `robots`/`googlebot` directives, and JSON-LD structured data (`WebSite`, `Organization`, `WebApplication`, and `FAQPage`), plus a crawlable semantic fallback for non-JavaScript crawlers.
- `/` is a public landing page covering capabilities, data sources, coverage, limitations, verification flow, LGU roles, and FAQ; signed-in users still redirect to `/dashboard`.
- `/verify` is public and indexable with its own route title, description, and canonical URL. `/login`, `/register`, password/email flows, and authenticated workspace routes emit `noindex` directives.
- `public/robots.txt`, `public/sitemap.xml`, `public/manifest.webmanifest`, and `public/llms.txt` publish crawl and discovery metadata. The guide is embedded under `/docs` and exposes `/docs/sitemap-index.xml`; `docs-site/public/robots.txt` and `docs-site/public/llms.txt` point at the same canonical `/docs` URLs.
- Stale-chunk failures reload once via `vite:preloadError`; the runtime error fallback sets `noindex, nofollow` and offers home/verify recovery links.
- After deploying, refresh `https://www.initai.site/sitemap.xml` and `https://www.initai.site/docs/sitemap-index.xml` in Google Search Console and request indexing for `/`, `/verify`, and `/docs/` so the refreshed snippet replaces any cached error page.

## Notes

- All chart instances are destroyed on unmount (`components/common/ChartCanvas.tsx`).
- Pages are lazy-loaded; Chart.js is split into its own chunk.
- The Heat Map's LST overlay is real NASA GIBS MODIS daily or 8-day land-surface temperature (1 km, day/night, about a three-to-four-day daily delay), rendered on the INIT.AI 10-40°C color scale. The NCR and Oriental Mindoro 8-day hotspot snapshots are real too: raw NASA MODIS Aqua `MYD11A2` daytime LST with `QC_Day` clear-sky filtering, a p90 per PSA/NAMRIA barangay across all 32 pilot LGUs, and ESA WorldCover 2021 reference land-cover fractions. Population exposure joins WorldPop 2020 UN-adjusted constrained 100 m estimates to barangay polygons. A separate Sentinel-2 L2A dry-season (January–May) canopy proxy series covers 2019–2026 at 40 m, threshold-calibrated to WorldCover 2021 tree cover; it is a screening estimate, not an official tree-cover census, and year-to-year shifts include phenology, atmosphere, and cloud-mask noise. Hotspots are 1 km satellite pixels, not barangay sensors. Dashboard aggregates, canopy reference and proxy metrics, population exposure, mitigation recommendations, inspector readings, and report metrics derive from the selected city's snapshot. Tracked mitigation interventions store team-entered status, budget, and optional report links. Hourly temperature, air temperature, weather forecasts, verified tree loss, and verified cooling-per-peso estimates remain explicitly unavailable.


## 1. The Problem

Cities across the Philippines are experiencing increasing urban heat caused by factors such as:

* Dense built-up areas
* Loss of vegetation and tree canopy
* Impervious surfaces such as concrete and asphalt
* Rapid urban development
* Limited access to localized environmental data
* Difficulty translating satellite and geospatial data into actionable decisions

Although satellite and environmental datasets are increasingly available, the information can be difficult for local governments to interpret and use for planning.

INIT.AI addresses this gap by providing a centralized platform for **visualizing, analyzing, and acting on urban heat data at the city and barangay level.**

---

## 2. Our Solution

INIT.AI combines **satellite data, geospatial analysis, AI-assisted analysis, and a verification layer powered by Stellar** into a single platform.

The system is designed to allow users to:

1. Select and monitor a city
2. Visualize urban heat patterns
3. Identify high-risk heat hotspots
4. Analyze vegetation and canopy coverage
5. Examine barangay-level environmental conditions
6. Generate reports and insights
7. Record and verify important environmental findings

The goal is to turn raw environmental data into information that can support **evidence-based urban planning and climate mitigation.**

---

# 3. Key Features

### Heat Map

Visualizes spatial heat patterns across a selected city, allowing users to quickly identify areas experiencing elevated surface temperatures.

### Hotspot Detection

Ranks areas based on heat severity and identifies locations that may require greater attention or mitigation.

The current pilot covers **all 17 cities and municipalities of the National
Capital Region (NCR)** and **all 15 cities and municipalities of Oriental
Mindoro** — 32 LGUs and 2,141 barangays. Each LGU has its own snapshot from the
latest NASA MODIS Aqua `MYD11A2` 8-day composite on the Microsoft Planetary
Computer:

- **Metric:** p90 daytime land-surface temperature per barangay, from the raw
  Kelvin COG, not the colorized GIBS tiles.
- **Clear sky:** pixels must pass the `QC_Day` mandatory-quality and LST-error
  checks; a barangay needs at least 30% valid pixels or it is reported as
  missing data instead of being estimated.
- **Boundaries:** 2,141 PSA/NAMRIA barangays (1,715 in NCR and 426 in Oriental
  Mindoro) via `faeldon/philippines-json-maps` (PSGC 3Q 2026), treated as
  indicative boundaries. Manila's sub-municipalities are excluded; only
  barangay polygons are used.
- **Canopy reference and annual proxy:** static tree and built-up fractions come
  from ESA WorldCover 2021 v200 (10 m source sampled at 50 m) and remain the
  reference map for heat, hotspot, and priority metrics. A separate Sentinel-2
  L2A dry-season (January–May) canopy proxy series covers 2019–2026: annual
  clear-sky median NDVI at 40 m, with one threshold calibrated against the
  WorldCover 2021 tree class and applied to every year. The 2021 proxy is
  calibrated and validated within each pilot region against WorldCover 2021
  (each snapshot's `canopy_series.validation` records that region's barangay
  correlation, MAE, bias, and pixel F1/precision/recall; the NCR run gives
  barangay r ≈ 0.90, MAE ≈ 2.4 pp, pixel F1 ≈ 0.68, while the Oriental Mindoro
  run gives r ≈ 0.82, MAE ≈ 15.0 pp, bias +12.1 pp, pixel F1 ≈ 0.88 — the
  high recall-favoring threshold runs well above WorldCover reference levels
  there, so compare years within the proxy series rather than treating levels
  as census tree cover). Proxy values are screening estimates, not an
  official tree-cover census or verified tree loss/gain;
  year-to-year shifts include phenology, atmosphere, cloud-mask noise, and a
  threshold that favors tree recall. The Canopy Explorer compares any two
  years, exports CSV, and keeps unavailable barangay-years explicitly blank
  rather than imputed.
- **Population exposure:** WorldPop 2020 UN-adjusted constrained 100 m estimates
  are area-weighted onto barangay polygons. Residents are grouped by their
  barangay's p90 LST severity class for ranking and mitigation priority; the
  count is an area-based estimate, not a census or health-risk estimate.
- **Severity:** per-LGU quantiles of p90 LST, so labels describe each snapshot
  relative to its own city or municipality, not an absolute health standard.
- **Resolution:** 1 km satellite pixels. A barangay reading is a zonal summary
  of those pixels and must not be read as a barangay-level sensor.
- **Snapshot summary:** every barangay, including below-threshold and no-data
  areas, plus city means, severity counts, WorldPop exposure totals, the
  annual canopy proxy series and validation, and WorldCover land-cover shares.
- **Provenance:** each city snapshot carries a SHA-256 `snapshot_hash`. Reports
  pin the period, method version, and hash that produced their metrics.
- **Mitigation:** recommendations are rule-based from measured heat, tree cover,
  built-up share, and residents exposed (WorldPop 2020), ranked by severity then
  residents then p90 heat. Teams can turn recommendations into tracked
  interventions with planned/in-progress/completed status, a PHP budget, and an
  optional link to a saved report. No verified cooling or cooling-per-peso
  estimate is claimed until a validated model is added.

Unsupported LGUs show an explicit unavailable state. Snapshots are refreshed
from `backend/` by `python -m app.jobs.hotspots_ncr --persist` (17 NCR LGUs) or
`python -m app.jobs.hotspots_oriental_mindoro --persist` (15 Oriental Mindoro
LGUs); `python -m app.jobs.hotspots_region --region <ncr|oriental-mindoro>` is
the shared implementation. Each job selects the newest MODIS 8-day composite
that covers every LGU in its region with enough clear-sky pixels,
downloads/caches the WorldPop raster (overridable with
`INITAI_WORLDPOP_RASTER`), samples the WorldCover 2021 reference map, and builds
the Sentinel-2 dry-season canopy proxy series (composites cached under
`backend/.cache/canopy/sentinel2-<region>-v1/`; `INITAI_CANOPY_CACHE=0` forces a
refresh). The API serves the newest persisted snapshot per LGU and the frontend
falls back to the bundled JSON in `public/data/hotspots_ncr/` and
`public/data/hotspots_oriental_mindoro/`.

### Heat Canopy Analysis

The Canopy Explorer combines a clickable barangay choropleth for any two proxy
years (2019–2026) with cover/change layers, quick 1/3/5-year and max presets, a
barangay inspector with the full annual series and heat overlap, a searchable
sortable table, CSV export, and a validation/caveats card. WorldCover 2021
remains the reference tree-cover map for heat and priority logic; the Sentinel-2
dry-season proxy is shown separately and never silently mixed with it.

### Barangay Analysis

Allows users to examine heat conditions at the barangay level rather than relying only on city-wide averages.

### Reports & Analytics

Provides summarized environmental metrics and visualizations that can be used for monitoring and decision-making.

### Satellite Data Integration

Uses satellite-derived environmental data as a foundation for heat and land-cover analysis.

### AI-Assisted Analysis

Provides intelligent interpretation of environmental patterns and can assist users in identifying potential heat drivers and mitigation opportunities.

### Data Verification

Important environmental records can be cryptographically hashed and recorded
on-chain as a **wallet-submitted attestation** on the Stellar Testnet - an
independently verifiable, write-once proof that a specific report existed in
a specific form at a specific time.

> **Terminology note:** attestations prove *wallet-submitted* records. They
> do **not** constitute official LGU certification or government endorsement.

---

# 4. How INIT.AI Uses Stellar

Stellar is used as a **verification and attestation layer**, rather than as the primary database for INIT.AI.

Environmental data remains in the application's backend and database, while selected records can be represented by a cryptographic hash and associated with an on-chain attestation.

Report writes are authorized server-side: each saved report has an owner, and only that account or an `LGU Administrator` may edit, delete, or record an attestation for it. Report reads remain public, matching the linked evidence.

### Data Flow

![INIT.AI Stellar data flow: off-chain report, canonical digest, wallet-signed Soroban transaction, on-chain verification, and public proof](/public/assets/images/DataFlow.png)

The diagram shows the full trust path. Report content, snapshot metadata, and revisions stay in PostgreSQL. The backend canonicalizes the stored report (`initai-canonical-v1`), computes its SHA-256 digest and revision link, and returns authoritative unsigned-XDR parameters from `GET /api/reports/{id}/xdr-prepare`. The client builds and simulates the Soroban transaction, the user reviews the exact digest and metadata, and the wallet signs locally. After submission, the backend verifies the confirmed transaction on Horizon before mirroring it off-chain, while anyone can independently verify the proof through the contract and public `/verify`.

Diagram source: [`DataFlow.svg`](/public/assets/images/DataFlow.svg).

### Why Stellar?

Environmental datasets may be updated, processed, or aggregated over time. A cryptographic attestation provides a way to demonstrate that a particular dataset or environmental report existed in a specific state when it was recorded.

Instead of storing the entire dataset on-chain, INIT.AI stores a **cryptographic representation of the relevant data**, keeping the system practical while still providing verifiability.

### What the chain proves - and what it does not

The trust boundary is explicit:

| The attestation **proves** | The attestation **does not prove** |
| --- | --- |
| The transaction was executed on Stellar Testnet at a specific ledger/time | Scientific accuracy of the data |
| The digest was recorded by a specific wallet | Completeness of the dataset |
| The report content is unchanged since attestation (digest still matches) | That the submitting wallet was authorized by an LGU |
| Tamper-evidence: any later edit produces a different digest | Real-world identity of the signer |

Accordingly, INIT.AI uses the term **"wallet-submitted attestation"** - never "official LGU-certified report."

### On-chain metadata is minimal

The Soroban contract stores only:

| Field | Form |
| --- | --- |
| Report digest | SHA-256, 32 bytes |
| Report reference | Opaque numeric id (e.g. `"7"`) |
| Submitter | Stellar account address |
| Attestation time | Ledger sequence + unix timestamp |
| Previous hash | `Option<BytesN<32>>` — `None` for first version, `Some(prev)` for revisions (on-chain revision chain) |

Report titles, municipality/barangay names, coordinates, GeoJSON, imagery,
reporting periods, and LGU identifiers are **never** placed on-chain.

### Duplicate definition

A **duplicate** means *the same SHA-256 digest globally across the contract* -
regardless of wallet, LGU, or reporting period. The contract rejects a second
attestation of an existing digest, so each proof is unambiguous. A legitimate
re-attestation only occurs when report **content changes**, producing a *new*
digest and therefore a new, independent attestation.

### Revision handling (on-chain)

Revisions are **on-chain linked and immutable**: editing a report produces a
new canonical digest and a **new attestation transaction** that includes
`prev_hash` — the SHA-256 of the previous version.

* First version: `attest(submitter, hash, report_id, None)` — no previous hash.
* Next versions: `attest(submitter, new_hash, report_id, Some(prev_hash))` —
  the contract validates that `prev_hash` exists and belongs to the same
  `report_id`, enforcing a linear, tamper-evident chain. Any mismatch
  (`prev` unknown or different `report_id`) panics.

Original on-chain records are never modified, replaced, or deleted. Off-chain,
the database mirrors the chain in `report_attestations.prev_hash` and groups
history by `report_id`, so the full revision timeline is queryable both
on-chain (`verify(hash).prev_hash`) and off-chain while each proof stands
alone. Walking the chain: `verify(latest_hash)` → `prev_hash` → `verify(prev_hash)` → ...

### Wallet Linking & Transaction Tracking

INIT.AI records every project-relevant Stellar transaction (report attestations) in `project_transactions`, including failed or declined signing attempts — not only confirmed proofs.

* **Wallet links (`user_wallets`)** — linked automatically on the first confirmed attestation (the backend already verifies the transaction on Horizon), or explicitly from **Settings / Transactions** by signing a one-time message (SEP-53, no transaction, no fee). A wallet belongs to one account per network.
* **Attempt lifecycle** — `POST /api/reports/{id}/attestation-attempts` writes a `pending` row before the wallet signs; `PATCH /api/reports/{id}/attestation-attempts/{attemptId}` closes it as `failed` (declined / rejected / timed out); `POST /api/reports/{id}/attestation` confirms it with the tx hash, ledger and fee.
* **Chain sync** — `POST /api/wallets/{id}/sync` (the **Sync from Stellar** button) or the scheduled job `python -m app.jobs.wallet_tx_sync` (from `backend/`) scans linked wallets' Horizon history for `attest` calls to the pinned contract. It backfills from a saved paging cursor, captures attestations made outside the app, and mirrors them into `report_attestations`.
* **Visibility** — regular users, including LGU Administrators, only ever see their **own** wallets and transactions in the **Transactions** page (`/transactions`). The cross-account audit/adoption view is limited to developer accounts configured with `DEVELOPER_EMAILS` (comma-separated env var on the backend) or role `Developer`.
* **Schema** — new tables are created automatically at backend startup (`Base.metadata.create_all`); the Alembic migration is `backend/alembic/versions/0013_wallet_tracking.py`.

### Stellar Technologies Used

* **Soroban**

  * Smart contract layer for environmental data attestations
* **Rust**

  * Smart contract development language
* **soroban-sdk**

  * Soroban smart contract framework
* **stellar-cli**

  * Contract compilation, optimization, testing, and deployment
* **@stellar/stellar-sdk**

  * Stellar transaction and XDR handling
* **StellarWalletsKit**

  * Wallet connection
* **Freighter**

  * Transaction signing (user-controlled keys - the backend never holds
    private keys)
* **Stellar Testnet**

  * Development and demonstration network (the deployed instance)

### Network selection (runtime toggle, Testnet default)

Both networks can be enabled at once. The header badge is a toggle:
**Testnet Demo ↔ Mainnet** — the choice is remembered per browser and every
Stellar call (contract id, RPC, Horizon, passphrase, explorer links, wallet
network check) follows it. Testnet stays the default, so demos, grading, and
the Instawards evidence keep working unchanged.

| Layer | Testnet | Mainnet |
| --- | --- | --- |
| Frontend contract | `VITE_SOROBAN_CONTRACT_ID` | `VITE_MAINNET_SOROBAN_CONTRACT_ID` (unset → Mainnet option disabled) |
| Frontend initial network | `VITE_STELLAR_NETWORK=testnet` | `VITE_STELLAR_NETWORK=mainnet` |
| Backend contract | `STELLAR_TESTNET_CONTRACT_ID` | `STELLAR_MAINNET_CONTRACT_ID` + `STELLAR_MAINNET_ACK=true` |
| Backend default | `STELLAR_NETWORK=testnet` | `STELLAR_NETWORK=mainnet` |
| Horizon / RPC | Testnet endpoints | `horizon.stellar.org` / `soroban-mainnet.stellar.org` (automatic) |
| Fees | free Testnet XLM (friendbot) | real XLM |

The backend refuses to start with a Mainnet contract id unless
`STELLAR_MAINNET_ACK=true`, and refuses `STELLAR_NETWORK=mainnet` with the
Testnet contract id. Every write is verified against the contract and Horizon
of the network the client declared; a disabled network returns 422. Full
checklist, costs, verification and rollback:
[`contracts/soroban/MAINNET-RUNBOOK.md`](contracts/soroban/MAINNET-RUNBOOK.md).

---

# 5. Technology Stack

## Frontend

![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-%23CA4245.svg?style=for-the-badge&logo=react-router&logoColor=white)
![Chart.js](https://img.shields.io/badge/chart.js-%23F5788D.svg?style=for-the-badge&logo=chart.js&logoColor=white)
![MapLibre](https://img.shields.io/badge/MapLibre-%233969FF.svg?style=for-the-badge&logo=maplibre&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-%2388CE02.svg?style=for-the-badge&logo=greensock&logoColor=white)

## Backend

![Python](https://img.shields.io/badge/python-%233670A0.svg?style=for-the-badge&logo=python&logoColor=ffdd54)
![FastAPI](https://img.shields.io/badge/fastapi-%23009688.svg?style=for-the-badge&logo=fastapi&logoColor=white)
![Postgres](https://img.shields.io/badge/postgres-%23316192.svg?style=for-the-badge&logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-%23336791.svg?style=for-the-badge&logo=sqlalchemy&logoColor=white)
![Alembic](https://img.shields.io/badge/Alembic-%23000000.svg?style=for-the-badge&logo=python&logoColor=white)
![Pydantic](https://img.shields.io/badge/Pydantic-%23E92063.svg?style=for-the-badge&logo=pydantic&logoColor=white)
![Uvicorn](https://img.shields.io/badge/Uvicorn-%23009688.svg?style=for-the-badge&logo=gunicorn&logoColor=white)
![Argon2](https://img.shields.io/badge/Argon2-%23EA2D2E.svg?style=for-the-badge&logo=python&logoColor=white)
![pytest](https://img.shields.io/badge/pytest-%230A9EDC.svg?style=for-the-badge&logo=pytest&logoColor=white)

## Stellar, Soroban & Wallet

![Rust](https://img.shields.io/badge/rust-%23000000.svg?style=for-the-badge&logo=rust&logoColor=white)
![Stellar](https://img.shields.io/badge/Stellar-%237D00FF.svg?style=for-the-badge&logo=Stellar&logoColor=white)
![Soroban](https://img.shields.io/badge/Soroban-%237D00FF.svg?style=for-the-badge&logo=stellar&logoColor=white)
![Horizon](https://img.shields.io/badge/Horizon-%2300BFFF.svg?style=for-the-badge&logo=stellar&logoColor=white)
![Freighter](https://img.shields.io/badge/Freighter-%2300A9E0.svg?style=for-the-badge&logo=stellar&logoColor=white)
![Wallets Kit](https://img.shields.io/badge/Wallets_Kit-%2300719F.svg?style=for-the-badge&logo=stellar&logoColor=white)
![stellar--cli](https://img.shields.io/badge/stellar--cli-%23000000.svg?style=for-the-badge&logo=stellar&logoColor=white)

## Deployment & Tooling

![npm](https://img.shields.io/badge/npm-%23CB3837.svg?style=for-the-badge&logo=npm&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-%23000000.svg?style=for-the-badge&logo=vercel&logoColor=white)
![Neon](https://img.shields.io/badge/Neon-%2300E699.svg?style=for-the-badge&logo=neon&logoColor=white)

# 6. Product Showcase

## Evidence Index

One table for reviewers - everything needed to verify this project:

| Item | Value / Link |
| --- | --- |
| Network | Stellar **Testnet** (deployed, default) · **Mainnet-capable** behind a two-key opt-in — no Mainnet contract deployed; see [`contracts/soroban/MAINNET-RUNBOOK.md`](contracts/soroban/MAINNET-RUNBOOK.md) |
| Contract ID | [`CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`](https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3) |
| Contract source | [`contracts/soroban/`](contracts/soroban/) (Rust + soroban-sdk 27, unit-tested, `prev_hash` on-chain) |
| License | [MIT](LICENSE) — Soroban contract, backend, and dashboard integration code |
| WASM artifact | `contracts/soroban/artifacts/initai_spatial_attestation.wasm` — **28,853 bytes**, **SHA-256** `83f8ce7b35c32867d6fb697a3f891a105b6924dc3e23814ea4a5b5c584766bf5` — built `2026-12-04` with the TTL fix via `cargo build --target wasm32v1-none --release` (Rust `1.98.0`, `soroban-sdk 27.0.6`, `opt-level="z"` + `lto=true`) — committed artifact and checksum under [`contracts/soroban/artifacts/`](contracts/soroban/artifacts/); verify with `python contracts/soroban/scripts/verify_week1.py` |
| Live dApp | [https://www.initai.site](https://www.initai.site) |
| API documentation | [https://api.initai.site/docs](https://api.initai.site/docs) (FastAPI/OpenAPI) |
| Weekly evidence | [Week 1](docs/week-1/README.md) · [Week 2](docs/week-2/README.md) · [Week 3](docs/week-3/README.md) · [Week 4](docs/week-4/README.md) — indexes, validation package, Proof of Shipping PDFs, and screenshots |
| Stellar integration guide | [`docs/integration-guide.md`](docs/integration-guide.md) — architecture, contract, canonicalization, wallet flow, APIs, failure recovery, and reviewer commands |
| Week 4 validation package | [`docs/week-4/README.md`](docs/week-4/README.md) · [`validation-output.json`](docs/week-4/validation-output.json) — receipts, adoption target, QA failure-path sign-off, live validation, and reviewer CLI |
| Public proof directory | `/verify` **Recently confirmed proofs** (search, filter, pagination) · `GET /api/stellar/attestations` — confirmed proofs + global adoption snapshot, no owner details |
| Proof receipt verification | `/verify` **Verify a receipt file** (schema/links/trust boundary + live compare) · `npm run verify:proof -- --receipt docs/week-4/sample-proof-receipt.json` · `--all --out` audit artifact · `--receipt-dir` batch mode · [`schema`](shared/proof-receipt-v1.schema.json) ([stable URL](https://www.initai.site/schemas/proof-receipt-v1.schema.json)) + [`fixtures`](shared/proof-receipt-v1.fixtures.json) |
| Canonicalization spec | [`docs/canonical-v1.md`](docs/canonical-v1.md) (`initai-canonical-v1`) + [spec section](#canonicalization-specification-initai-canonical-v1) - rules + `backend/app/services/report_hash.py` (reports) + `backend/app/services/geojson_hash.py` (GeoJSON annex) |
| Test vectors | [`backend/tests/test_report_hash.py`](backend/tests/test_report_hash.py) (10 report vectors) + [`backend/tests/test_geojson_hash.py`](backend/tests/test_geojson_hash.py) (13 GeoJSON vectors) |
| XDR-prepare | `GET /api/reports/{id}/xdr-prepare` → `{hash, prevHash, contractId, args}` (server-authoritative unsigned-XDR params; envelope built client-side) |
| Simulation | `POST /api/stellar/simulate {xdr}` → `{ok, code, message}` — structured codes in [`docs/rpc-errors.md`](docs/rpc-errors.md) |
| Validation | [`docs/qa-checklist.md`](docs/qa-checklist.md) (E2E + Week 4 failure-path sign-off) · [`docs/lgu-quickstart.md`](docs/lgu-quickstart.md) (LGU guide) · `npm run validate:week4` → 16/16 checks |
| GeoJSON hash | `POST /api/stellar/geojson-hash` → `{canonicalJson, hash}` (deterministic pipeline) |
| Transaction receipts | See [Transaction Receipts](#transaction-receipts) below |
| Wallets used | See [Wallets](#wallets) below |
| Latest local verification | Contract `15` tests, backend `188 passed`, frontend `137 passed` (20 files), production build passed, Week 4 live validation `16/16` checks passed. |

## Current Testnet Contract

| Contract | Address | Explorer | Source |
| --- | --- | --- | --- |
| `SpatialAttestationRegistry` | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` | [View on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3) | [`contracts/soroban/`](contracts/soroban/) |

> Deployed `2026-12-04 11:27:02 UTC` with stellar-cli `28.0.0` (wasm `83f8ce...`, 28,853 bytes) — wasm hash on-chain matches the committed artifact. Previous deployments `CDYHVMVLSKZ4IMVO7DICAJYNVUZMMV6DD252IL2WPWKSX4NC2YII5GQ4` (2026-08-31) and `CBQSI2TXAXWNRBPFT457JVH5IUVWKR72XMNQFTSPHDUWRRV76SBDUBXF` (2026-08-24) are superseded. After any redeploy, update this table, `.env.example`, `backend/.env.example`, and `backend/app/core/config.py` together.
>
> **Mainnet:** not deployed (checked `2026-09-22`; the deployer has no funded Mainnet account). The contract and app are Mainnet-capable — use the guarded script and checklist in [`contracts/soroban/MAINNET-RUNBOOK.md`](contracts/soroban/MAINNET-RUNBOOK.md). Never point production at Mainnet with the Testnet contract id; the backend refuses that combination at startup.

## Transaction Receipts

Each Testnet receipt is labeled with its attestation type and a non-sensitive
digest prefix. Full digests live in the database and on-chain. All active
records below use the current v3 contract
`CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`.

### Active v3 production receipts (live)

Nine confirmed wallet-submitted attestations from the production dApp across
eight distinct wallets. Each was verified through Horizon before persistence,
stores the canonical report payload off-chain (`meta.canonical_payload`), and
is the first attested version (`prev_hash: null`).

| # | Report ref | Title | Attested (UTC) | Wallet | Digest prefix | `prev_hash` | Ledger | Transaction |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | [`16`](https://www.initai.site/verify?hash=38505f45a8a3af1240f1910749121acf07d44c350c2a1d6e06dcade873fc5a21&network=testnet) | Baranggay Assessment | 2026-12-19 10:02:33 | `GDJ24SBS...WGQL22` | `38505f45...` | `None` | 6330179 | [`481bef14...e45dde`](https://stellar.expert/explorer/testnet/tx/481bef141eefbe8344e6b201dcbe6ee692c2d677518b2201baf85068dae45dde) |
| 2 | [`17`](https://www.initai.site/verify?hash=d76000068965c6917c244459a2440288619d1de6340500421119d1b18103ff3b&network=testnet) | TestReport1 | 2026-12-15 12:02:56 | `GDJ24SBS...WGQL22` | `d7600006...` | `None` | 6262504 | [`3e302409...591801`](https://stellar.expert/explorer/testnet/tx/3e302409a4a5200ed49500b615559c1a9371912d1f59f5e9a9a4b1bdf7591801) |
| 3 | [`18`](https://www.initai.site/verify?hash=58852b13be3cf916e72e2e4ba55c8e8d81ee67a6baaa410231dd0e1371ca1e9e&network=testnet) | Baranggay Assessment | 2026-12-15 13:47:29 | `GACAKAKF...I35TW5` | `58852b13...` | `None` | 6263758 | [`575b271a...e01db7`](https://stellar.expert/explorer/testnet/tx/575b271a138a63360b11e7e23cf8647a6a5eb568bb9440a2e2a0b17521e01db7) |
| 4 | [`19`](https://www.initai.site/verify?hash=957658ac652abd44b0a4046ace5d77465e4ab3d13e335f334670c61708681697&network=testnet) | QC HEAT | 2026-12-15 23:31:36 | `GDXGB62X...TIUQ3J` | `957658ac...` | `None` | 6270768 | [`4937e342...6e4637`](https://stellar.expert/explorer/testnet/tx/4937e34205d75ebaab52d60b2143c2183dc1ea709e2fce4b4d0e96158a6e4637) |
| 5 | [`20`](https://www.initai.site/verify?hash=4fafa0e7ce3bcae34def8c30a4ef48143a8d4bdc501a48127a013a1d13091211&network=testnet) | Assessment Test INIT.AI | 2026-12-16 05:16:41 | `GAIQ4GYJ...KTQIJK` | `4fafa0e7...` | `None` | 6274907 | [`f29708c3...c2084d`](https://stellar.expert/explorer/testnet/tx/f29708c31753aada662f401a8af214046ce2549cf37c681ec29cddf47ec2084d) |
| 6 | [`21`](https://www.initai.site/verify?hash=00f3fa09f795f92fdf469470e5fbea6e0bbaa319dc127ceed58a6cdea54b7184&network=testnet) | System (Testing) | 2026-12-16 11:15:33 | `GDPYC34K...77E4HZ` | `00f3fa09...` | `None` | 6279215 | [`d314bbdb...aa2e93`](https://stellar.expert/explorer/testnet/tx/d314bbdb760725875936dc0dbc1479bef1c3bcd032c48ac27324240de8aa2e93) |
| 7 | [`22`](https://www.initai.site/verify?hash=1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b&network=testnet) | Q3 Urban Heat Assessment | 2026-12-17 00:23:01 | `GC4L7RVG...4KZ4XR` | `1779da39...` | `None` | 6288665 | [`4fcb2957...2fd532`](https://stellar.expert/explorer/testnet/tx/4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532) |
| 8 | [`23`](https://www.initai.site/verify?hash=0c585b660e84e315f21f371927b2fbf9c6f9f6413e06b49474c592c42f3bbe05&network=testnet) | Urban Area Beta | 2026-12-19 13:26:08 | `GCYPYKQL...2RWD3P` | `0c585b66...` | `None` | 6332622 | [`9a4e4c25...07fbc7`](https://stellar.expert/explorer/testnet/tx/9a4e4c2583f58b250df75db90917b54db35f0734c2a183c732438be64907fbc7) |
| 9 | [`25`](https://www.initai.site/verify?hash=bd464183fba84259294f843fadacdfe32380737d9e92ab5517a9432b89ae4180&network=testnet) | TestReportOnINITAI | 2026-12-21 02:18:39 | `GC63S7CL...B4QQ2Y` | `bd464183...` | `None` | 6359172 | [`03ebf518...801046`](https://stellar.expert/explorer/testnet/tx/03ebf518f696838110bb415b5030abbf229295eb2135aaddcf2a38d494801046) |

> **Validation:** `total_attestations` read from the v3
> contract returns **13**. The production API exposes nine confirmed active-v3
> production attestations across eight distinct wallets (`source: web`,
> `verified_via: horizon`, `prev_hash: null`), plus documented v3 smoke tests
> and historical on-chain records. Reproduce with `npm run validate:week4`
> (16/16 checks; [`docs/week-4/validation-output.json`](docs/week-4/validation-output.json)).
> Full QA matrix: [`docs/qa-checklist.md`](docs/qa-checklist.md).

### Active v3 contract smoke test and historical receipts

**Active v3 contract smoke test (2026-12-04):** `aa…aa` → tx [`19c519c0…18ec7d13`](https://stellar.expert/explorer/testnet/tx/19c519c08ee3140e465f05619f0b92facf6db05dbbe19764d8dfd3a618ec7d13); `bb…bb` → tx [`e2a0aa09…1f74a`](https://stellar.expert/explorer/testnet/tx/e2a0aa090774ddc34d7a01e6cad86ad35f3d1703f1e2c86f79707fcf04f1f74a); revision `cc…cc` (`prev_hash: bb…bb`) → tx [`a1ce5afb…a0edc`](https://stellar.expert/explorer/testnet/tx/a1ce5afbd019829fcc611569bcc50d4c767b66721a4f315fdf8401ce932a0edc); `total_attestations` (smoke-test total) → `3`.

| # | Report ref | Type | Date (UTC) | Source wallet | Digest prefix | `prev_hash` | Transaction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `smoke-test` | first version (None) | 2026-08-31  | `GBBU32EB...FAHY` (ops) | `aaaa...` (synthetic `0xaa×32`) | `None` | [`66a6900a...318f6`](https://stellar.expert/explorer/testnet/tx/66a6900a24fa4851a5730352af35e1bf5ca8e963ee2fb6d712e7202fd75318f6) |
| 2 | `smoke-test` | revision (Some prev) | 2026-08-31  | `GBBU32EB...FAHY` (ops) | `bbbb...` (synthetic `0xbb×32`) | `aaaa...` | [`48f4128e...6985`](https://stellar.expert/explorer/testnet/tx/48f4128e7973a15104de3560aade97d6994a0ff0e15b3459dd1915cb1d1c6985) |
| 3 | `7` | real report, first version | 2026-09-14 08:42:12 | `GBBU32EB...FAHY` (ops) | `923ab672...` | `None` | [`14850f04...9f046d1d`](https://stellar.expert/explorer/testnet/tx/14850f043c5b50dd4a121db6ac878ad169622c5205df8b372b18ea9e9f046d1d) |
| 4 | `2` | real report, first version | 2026-09-14 08:42:27 | `GBBU32EB...FAHY` (ops) | `972a6b68...` | `None` | [`534c1030...ce72aa2`](https://stellar.expert/explorer/testnet/tx/534c10304caf47229256f5f99909cb4b1aaa7daedc70421fa20fa523fce72aa2) |
| 5 | `12` | real report, first version (2nd wallet) | 2026-09-14 08:42:37 | `GAORWFLY...ZWHUZ5J` (qa-second) | `802d191e...` | `None` | [`21ff47a5...025a0e17`](https://stellar.expert/explorer/testnet/tx/21ff47a577bde1ef9d503fe7836ebf6148ec34bdf628c7bac22df57b025a0e17) |

> **Historical revision demo:** earlier-contract receipts demonstrate v1
> `aaaa...` (`prev_hash: null`) and v2 `bbbb...` (`prev_hash: aaaa...`) for
> `report_id: smoke-test`. Duplicate and mismatched `prev_hash` attempts are
> rejected by the contract (see Failure-Handling below). The production table
> above is the current v3 receipt set. Full QA matrix:
> [`docs/qa-checklist.md`](docs/qa-checklist.md).

### Wallets

Eight distinct production wallets submitted the nine active v3 attestations
(reports `#16`–`#23` and `#25`; full addresses are in the production receipts
table above). The deployer wallet is used only for contract deployment and
Testnet smoke checks.

| Wallet | Role | Address |
| --- | --- | --- |
| **Production user 1** | Reports #16, #17 | `GDJ24SBS6QRLRHU2ILDTBM3YHXMW6E6QSTHX6OHPFWAHQHPJOTWGQL22` |
| **Production user 2** | Report #18 | `GACAKAKFB7PKIG2I5EXSF3XKBPERW34DMXB6J4VCZYQWPVZV56I35TW5` |
| **Production user 3** | Report #19 | `GDXGB62XADQBUEM5NAF7W6R4WKFX44F24R5FTKLL3PBMO5NBAJTIUQ3J` |
| **Production user 4** | Report #20 | `GAIQ4GYJQVXTCFQYGPATRRBQORUFUH7LUV5C3PYVWO5JOTDCMKKTQIJK` |
| **Production user 5** | Report #21 | `GDPYC34KMSUNTG6SA4PFFTN6X2DIM6S4IKUHBJ5IQZVGXFKBOC77E4HZ` |
| **Production user 6** | Report #22 | `GC4L7RVGONPWCAE7SUT2M4RPUDFZ7TAOUTJ62A26U4KIVUG4IQ4KZ4XR` |
| **Production user 7** | Report #23 | `GCYPYKQL62SGAXSOSFYJKPYJRQWTBTY7K3DAQ2JG3Q37XJKSF22RWD3P` |
| **Production user 8** | Report #25 | `GC63S7CLUHGQE24FFH6E6AGWZWN2STAVZTGNBA4VESW5B5SNXVB4QQ2Y` |
| **Ops / deployer** | Contract deployment + CLI smoke checks | `GBBU32EB3VNOIGDS6GUJ6JWWONQ6NP73BRG6IVE5D4BV3LCTYEJJFAHY` |
| **Legacy QA second** | Earlier multi-wallet Testnet E2E | `GAORWFLY5DLFOW7GGGBVH6357XDJA2I3T67CXBCLP3PGML2HKZWHUZ5J` |

Secrets for all wallets live only in local `~/.config/stellar/identity/` (ops/qa)
or the user's own wallet extension (production users) — private keys for any
wallet do not exist in this repository.

## Failure-Handling Demonstrations

The implementation visibly handles expected failures, not just the happy path:

**1. Duplicate-attestation rejection (on-chain):**

```bash
stellar contract invoke --id CCAVDEWZ4K46... --network testnet --source initai-deployer \
  -- attest --submitter <wallet> --hash <already-attested-hash> --report_id "7"
# -> error: "attestation already exists for this report hash"
```

**1b. Revision `prev_hash` rejection (on-chain):**

```bash
# Unknown prev -> panic "prev_hash references unknown attestation"
stellar contract invoke --id CCAVDEWZ4K46... --network testnet --source initai-deployer \
  -- attest --submitter <wallet> --hash <new-hash> --report_id "7" --prev_hash '"ffffffff...ffff"'

# Mismatched report_id -> panic "prev_hash must reference same report_id"
stellar contract invoke --id CCAVDEWZ4K46... --network testnet --source initai-deployer \
  -- attest --submitter <wallet> --hash <new-hash2> --report_id "8" --prev_hash '"aaaaaaaa...aaaa"'
# aaaa... belongs to report 7, not 8
```

**2. Fabricated transaction rejection (server-side, HTTP 422):** submitting an
invented transaction hash to `POST /api/reports/{id}/attestation` is rejected -
the backend checks Horizon and confirms the transaction exists, succeeded, and
invokes `attest` with the claimed wallet/hash/report-ref before storing anything.

**3. User signature rejection (client-side, `USER_DECLINED`):** declining the
wallet prompt shows a friendly failure state - *"The signature request was
declined in your wallet."* - with the report left unattested, the pending
recovery record cleared, and the report fully editable. Unit-tested in
`tests/stellarErrors.test.ts` and `tests/attestationFlow.test.ts`.

**4. Post-signing edit detection:** editing a report after attestation changes
its canonical digest; the verification line then reports the proof no longer
matches the current content (tamper-evidence working as intended), and the
revision timeline shows the stored versions.

**5. Expired time bounds (`TX_EXPIRED`):** if a signed transaction's time bounds
elapse before the network accepts it, `submitSignedAttestation` detects both
thrown RPC time-bound errors and `errorResult.result.type === "txTooLate"` and
maps them to `TX_EXPIRED` with "nothing recorded; retry fresh" guidance. This is
deliberately distinct from `CONFIRMATION_TIMEOUT`, which preserves the tx hash
and the "Re-check confirmation" recovery path. See
[`docs/rpc-errors.md`](docs/rpc-errors.md) and
[`docs/qa-checklist.md`](docs/qa-checklist.md).

## Product

> **Product Link**
> [INIT.AI Vercel Deployment](https://www.initai.site)

---

## Product Screenshots

Current captures from the live workspace and public verifier, showing the real NCR pilot snapshots and the Week 3 verification flow.

### Dashboard

![INIT.AI Dashboard showing city overview, real snapshot metrics, hotspot summary, and canopy-versus-heat chart](/public/assets/images/Dashboard.png)

### Heat Map

![INIT.AI Heat Map with NASA GIBS land-surface-temperature overlay, hotspot mode, and barangay inspector](/public/assets/images/Heatmap.png)

### Hotspots

![INIT.AI Hotspots ranked list with filters and selected barangay detail rail](/public/assets/images/Hotspots.png)

### Canopy Analysis

![INIT.AI Canopy Analysis with tree cover, impervious surface, land-cover composition, and low-canopy context](/public/assets/images/CanopyAnalysis.png)

### Mitigation

![INIT.AI Mitigation recommendations ranked from measured heat and canopy data](/public/assets/images/Mitigation.png)

### Transactions & Wallet History

![INIT.AI Transactions page with linked wallet summary, search and filters, and wallet-submitted attestation history](/public/assets/images/Transactions.png)

### Stellar Verification

![INIT.AI public proof verification showing a verified Stellar Testnet attestation for report #22, ledger 6288665, transaction hash, wallet, contract, and current-content match](/public/assets/images/StellarReport.png)

---

# 7. Project Architecture

![INIT.AI project architecture: satellite data pipeline, React workspace, FastAPI services, PostgreSQL/PostGIS, and Stellar Testnet verification layer](/public/assets/images/ProjectArchitecture.png)

The architecture keeps environmental data and report content off-chain. Satellite inputs feed the Quezon City quality-control snapshot job; the React workspace talks to the FastAPI API; PostgreSQL/PostGIS stores reports, snapshots, attestation attempts, wallets, and proof metadata; and Stellar Testnet provides the write-once Soroban registry plus Horizon/RPC verification. The public docs site is built separately under `docs-site/`.

Diagram source: [`ProjectArchitecture.svg`](/public/assets/images/ProjectArchitecture.svg).

---

# Canonicalization Specification (`initai-canonical-v1`)

This specification is a **first-class deliverable**: the same report must
always produce the same SHA-256 digest, on any machine, in any language.

**Version:** `initai-canonical-v1` (any future breaking change bumps the version)

### Input

The report **as stored in the PostgreSQL database** - never client-supplied
content. The backend (`backend/app/services/report_hash.py`) is the single
authoritative implementation.

### Field set (exactly the frontend `ReportPayload`)

`title, type, status, area, city, coverage, periodStart, periodEnd,
preparedBy, autoPriorityAreas, datasets, areas, sections, recommendations,
avgSurfaceTemp, peakTemp, peakArea, criticalCount, highCount, moderateCount,
avgCanopy, mitigationProjects, generatedAt`

Excluded on purpose: database ids, `created_at`, and any DB-side metadata -
the proof covers **report content only**.

### Serialization rules (plain language)

1. Object keys are sorted alphabetically, recursively (arrays keep order).
2. JSON is written compactly - no spaces between keys and values.
3. Text is raw UTF-8; non-ASCII characters are **not** escaped (`Munoz`, not `Mu\u00f1oz`).
4. Whole-number floats are written as integers (`36`, never `36.0`).
5. Timestamps are ISO-8601 in UTC.
6. The digest is `SHA-256` over the exact UTF-8 bytes of that JSON string,
   rendered as 64 lowercase hex characters.

### Test vectors

`backend/tests/test_report_hash.py` contains ten report tests covering:
determinism (same input -> same digest), content-change -> different digest,
database-id independence, integral-float normalization (`36.0` == `36`),
a known-digest vector, Unicode/NFC normalization (including nested fields),
naive timestamps, and empty/null fields. `backend/tests/test_geojson_hash.py`
adds thirteen GeoJSON vectors, and the shared manifest is cross-checked by the
browser parity test.

Run them: `python -m pytest tests/test_report_hash.py tests/test_geojson_hash.py -q` (from `backend/`).

## Test and Validate

```bash
# frontend
npm run build        # tsc + vite build
# backend (from backend/)
python -m pytest tests -q
# contract (requires Rust + stellar-cli)
cargo test --manifest-path contracts/soroban/Cargo.toml
stellar contract build --manifest-path contracts/soroban/Cargo.toml
```

## Performance and Benchmarking

Measured locally on this Windows 11 development machine (Node `v26.14.0`, npm `12.2.3`, Vite `7.3.6`, Python `3.15.2`, Rust/Cargo `1.100.1`) and against the deployed Vercel API. No mocked timings - all numbers are from real runs on this checkout.

**A. Local build and unit tests (deterministic, offline)**

| Target | Command | Result (this machine) |
| --- | --- | --- |
| Frontend build | `npm run build` (`tsc -b` + Vite) | passed; Vite report `19.91s` (`38.11s` wall including `tsc -b`) |
| Backend tests | `cd backend && py -m pytest tests -q` (118 tests, SQLite) | **118 passed** in `17.15s` (`21.19s` wall) |
| Contract tests | `cargo test --release --manifest-path contracts/soroban/Cargo.toml` | **15 passed**; test execution `0.12s` (`2.63s` wall warm-cache) |
| Canonical JSON | `canonical_json` on representative report fixture | `~20,200 ops/s`, `49.4 µs`/op (median of 5 runs) |
| Canonical SHA-256 | `attestation_hash` on the same fixture | `~18,400 hashes/s`, `54.2 µs`/hash (median of 5 runs) |

Fixture digest: `3c4f65ba6f5f906a461877379c75bac37e4a56497bdb43eb664e390381d2d59c` (592-byte canonical JSON from `backend/tests/test_report_hash.py::make_report`). See `backend/app/services/report_hash.py` for the `initai-canonical-v1` implementation.

**B. Deployed API - `GET /api/health` (Vercel, 50 sequential requests + burst)**

Method: Python `urllib` with a fresh TLS connection per request, 10s timeout, from this development network to `https://api.initai.site/api/health`. Vercel is serverless, so results include network path and cold-start effects; this is not provisioned-infrastructure benchmarking.

| Observed metric | Sequential (50 requests) | Burst (100 requests, concurrency 10) |
| --- | --- | --- |
| Successful | 50 / 50 (100%) | 100 / 100 (100%) |
| Errors / dropped | 0 / 0 | 0 / 0 |
| min latency | `668.9 ms` | `658.9 ms` |
| mean latency | `725.7 ms` | `724.5 ms` |
| max latency | `945.9 ms` | `897.8 ms` |
| p50 latency | `717.7 ms` | `719.9 ms` |
| p95 latency | `803.3 ms` | `794.6 ms` |
| p99 latency | `879.5 ms` | `869.6 ms` |
| Throughput | - | `13.4 req/s` over `7.45s` |

No `benchmarks/reports/*.json` is committed - the tables above are the verifiable record for this commit. Re-run with `npm run build`, `cd backend && py -m pytest tests -q`, `cargo test --release --manifest-path contracts/soroban/Cargo.toml`, or the same `urllib` loop.

## Repository Map

```text
.
|-- src/                          # React 19 + TypeScript + Vite + Tailwind 4 frontend
|   |-- pages/                    # Dashboard, Heat Map, Hotspots, Canopy, Mitigation, Reports, Transactions, Settings, PublicVerify
|   |-- components/               # Shared UI, report panels, verification modal/timeline, wallet cards
|   |-- hooks/                    # Auth, wallet, attestation preparation + state-machine bindings
|   |-- services/stellar/         # Canonical hashing, wallet kit, flow, errors, pending recovery, receipts
|   `-- services/                 # API client and shared frontend services
|-- backend/                      # FastAPI + SQLAlchemy + Pydantic API
|   |-- app/
|   |   |-- api/                  # Auth, reports, stellar, wallets, transactions, account routes
|   |   |-- services/             # report_hash, geojson_hash, stellar_verify/simulate, wallet indexing
|   |   |-- jobs/                 # hotspots_ncr, wallet_tx_sync, ownership transfer
|   |   `-- models/ + schemas/    # SQLAlchemy models + request/response schemas
|   |-- alembic/versions/         # Database migrations
|   `-- tests/                    # 188 tracked backend tests
|-- contracts/soroban/            # Rust + soroban-sdk SpatialAttestationRegistry
|   |-- src/                      # lib.rs + test.rs (15 tests)
|   |-- artifacts/                # Deployed WASM + SHA-256 checksum
|   `-- deployments/              # Testnet deployment manifest
|-- docs/                         # Weekly evidence, canonical spec, RPC errors, QA checklist, LGU guide
|-- docs-site/                    # Astro Starlight user guide (embedded at www.initai.site/docs)
|-- shared/                       # Shared canonical-v1 test vectors
|-- scripts/                      # Week 2 production smoke script
|-- tests/                        # Vitest frontend suites (137 tests, 20 files)
|-- public/assets/images/         # README screenshots + architecture diagram sources (SVG + PNG)
|-- README.md                     # This file; evidence index
`-- package.json / vite.config.ts # Frontend scripts and build configuration
```

---

# 8. Team

INIT.AI is developed by a three-person team.

| Member   | Role                 | Responsibilities                                                                                  |
| -------- | -------------------- | ------------------------------------------------------------------------------------------------- |
| **Rain** | Project Manager      | Project direction, coordination, planning, and overall product management                         |
| **Sean** | Full-stack Developer | Frontend, backend, database, system architecture, Stellar/Soroban integration, and implementation |
| **Marc** | Quality Assurance    | Testing, validation, bug identification, usability checks, and quality assurance                  |

### Links

**Angelo Rain Regencia**
Project Manager

> [GitHub](https://github.com/angelorainregencia-code) [LinkedIn](https://www.linkedin.com/in/angelo-rain-regencia-142ab0241/)

**Sean Astin Navarro**
Full-stack Developer

> [GitHub](https://github.com/cseanx) [LinkedIn](https://www.linkedin.com/in/cseanxdev)

**Marc Joshua Valenzuela**
Quality Assurance

> [LinkedIn](https://www.linkedin.com/in/marc-joshua-valenzuela-449923427/)

---

# 9. Project Status

INIT.AI is live as a Stellar Testnet prototype. The production deployment at [www.initai.site](https://www.initai.site), the API at [api.initai.site](https://api.initai.site/docs), and the user guide at [www.initai.site/docs](https://www.initai.site/docs) run the current workspace, real NCR and Oriental Mindoro pilot snapshots, and wallet-submitted attestation workflow.

**Live now**

- Real 8-day pilot snapshots from NASA MODIS Aqua `MYD11A2`, ESA WorldCover 2021 reference land cover, a separate Sentinel-2 dry-season canopy proxy series (2019–2026), and WorldPop 2020, covering all 17 NCR LGUs (1,715 barangays) and all 15 Oriental Mindoro LGUs (426 barangays) with `QC_Day` clear-sky filtering, p90 land-surface temperature, per-LGU quantiles, population exposure, and a SHA-256 snapshot hash per LGU.
- React workspace covering Dashboard, Heat Map (NASA GIBS LST overlay + hotspot mode), Hotspots, Canopy Analysis, Mitigation, Climate Intelligence assistant, Reports, Transactions, and Settings.
- Report workflow with server-authoritative canonicalization (`initai-canonical-v1`), revision-safe wallet attestation on Stellar Testnet v3, field-level change detection, attempt tracking, pending recovery, and JSON proof receipts.
- Public verification at `/verify` by report digest, transaction hash, proof link, Stellar Expert URL, or receipt file, with direct Soroban `verify(hash)` readback, a searchable confirmed-proof directory/adoption snapshot, downloadable/printable proof receipts, and receipt-file mismatch comparison; no login required.
- Accounts, LGU roles, Argon2 authentication, email verification/reset, wallet linking, and transaction history.
- Grounded Climate Intelligence assistant for every NCR and Oriental Mindoro LGU: Gemini free-tier phrasing when configured, deterministic rule fallback, persisted per-user chat history, accessible `@` mention autocomplete for barangays (PSGC) and stored reports (IDs), conversation memory for follow-ups, citation/number validation, exposure and 2019–2026 canopy-proxy answers with caveats, explicit out-of-scope refusals, and per-user daily quotas.
- Mitigation tracking: planned, in-progress, and completed interventions per barangay with team-entered PHP budget, ownership, and optional links to saved reports; cooling impact and cost-effectiveness are not modeled.
- Active v3 Testnet contract with committed WASM, checksum, deployment manifest, and CI: 15 contract tests, 235 backend tests, and 185 passing frontend tests.
- Production usage: 13 on-chain attestations on v3 (3 smoke-test records + 9 production wallet-submitted attestations across 8 distinct wallets).

**In progress / not yet available**

- Expansion beyond the National Capital Region and Oriental Mindoro; unsupported LGUs show an explicit unavailable state.
- Hourly or air temperature, verified tree loss or canopy outside the 2019–2026 Sentinel-2 proxy series, and a verified cooling or cooling-per-peso model (tracked budgets are team-entered records, not modeled costs).
- Mainnet deployment and production audit; the code is Mainnet-capable behind an explicit two-key opt-in, but no Mainnet contract is deployed.

Features that are not connected yet show an explicit unavailable or preview state rather than estimating a value.

---

# 10. Vision

INIT.AI aims to make environmental intelligence more accessible to the cities and communities that need it.

By combining **earth observation, AI, geospatial analysis, and verifiable data infrastructure**, INIT.AI seeks to provide local governments with a practical way to understand urban heat and make better-informed climate decisions.

> **From satellite data to actionable climate intelligence.**
