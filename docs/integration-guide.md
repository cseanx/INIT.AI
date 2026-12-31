# INIT.AI Stellar Integration Guide

Reviewer-facing technical guide for the INIT.AI Stellar Testnet integration: how a heat report becomes a deterministic SHA-256 digest, how a user's Stellar wallet signs the Soroban attestation, how the backend verifies it, and how anyone can independently check the proof.

**Network:** Stellar Testnet (default) · Mainnet-capable behind an explicit two-key opt-in, not deployed.

**Contract:** [`CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`](https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3)

**Live surfaces:** [dApp](https://www.initai.site) · [API docs](https://api.initai.site/docs) · [Public verifier](https://www.initai.site/verify) · [User guide](https://www.initai.site/docs)

---

## 1. What the integration does

INIT.AI uses Stellar as a **verification layer**, not as its database.

1. A report is saved in PostgreSQL with its period, city, datasets, areas, sections, recommendations, snapshot provenance, and computed metrics.
2. The backend canonicalizes the stored report with `initai-canonical-v1` and computes its SHA-256 digest.
3. For a revision, the backend also resolves the previous confirmed digest for the same report reference.
4. `GET /api/reports/{id}/xdr-prepare` returns authoritative transaction parameters: digest, previous digest, contract ID, network, fee, timeout, and ordered `attest` arguments.
5. The browser builds and simulates the Soroban transaction. The user reviews the exact digest and metadata and signs locally in a Stellar wallet.
6. The signed XDR is submitted to Soroban RPC. The client polls for confirmation and calls `verify(hash)` on the contract to read the proof back.
7. The backend independently verifies the claimed transaction on Horizon — success, contract, `attest` invocation, wallet, digest, report reference, and revision link — before storing the off-chain mirror record.
8. Anyone can verify the proof through the public `/verify` page, the public lookup API, or Stellar Expert without access to INIT.AI's database.

### Trust boundary

| The attestation proves | The attestation does not prove |
| --- | --- |
| A wallet submitted this exact report digest to the contract | Scientific accuracy or completeness of the heat/canopy data |
| The digest existed at a specific Stellar Testnet ledger time | Real-world identity or LGU authorization of the signer |
| Current report content still matches (digest unchanged) | LGU certification, endorsement, or a production audit |
| Revisions form an on-chain `prev_hash` chain | That off-chain report content is accurate or fit for a decision |

INIT.AI uses the term **wallet-submitted attestation** — never "official LGU-certified report."

---

## 2. Deployed contract

| Item | Value |
| --- | --- |
| Contract | `SpatialAttestationRegistry` |
| Network | Stellar Testnet (`https://soroban-testnet.stellar.org`) |
| Contract ID | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Deploy tx | [`cd9cae569a9a2172df51b272e395686878ec082ab7feb52fa4d6228d2b0a8e15`](https://stellar.expert/explorer/testnet/tx/cd9cae569a9a2172df51b272e395686878ec082ab7feb52fa4d6228d2b0a8e15) |
| WASM upload tx | [`6a982b8a200f81bbe6f716208f621265612c1dd7a1f1978304ec2c6347632884`](https://stellar.expert/explorer/testnet/tx/6a982b8a200f81bbe6f716208f621265612c1dd7a1f1978304ec2c6347632884) |
| Deployed WASM | 28,853 bytes · SHA-256 `83f8ce7b35c32867d6fb697a3f891a105b6924dc3e23814ea4a5b5c584766bf5` |
| Source | [`contracts/soroban/`](../contracts/soroban/) (Rust + `soroban-sdk` 27.x, MIT) |
| Manifest | [`contracts/soroban/deployments/testnet.json`](../contracts/soroban/deployments/testnet.json) |
| Explorer | [Stellar Expert contract page](https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3) |

### Entry points

```rust
attest(submitter: Address, hash: BytesN<32>, report_id: String, prev_hash: Option<BytesN<32>>) -> Attestation
verify(hash: BytesN<32>) -> Option<Attestation>
total_attestations() -> u32
```

### On-chain record

```rust
pub struct Attestation {
    pub hash: BytesN<32>,
    pub report_id: String,
    pub submitter: Address,
    pub ledger_sequence: u32,
    pub recorded_at: u64,
    pub prev_hash: Option<BytesN<32>>,
}
```

- **Authorization:** `attest` requires `submitter.require_auth()`; the backend never signs.
- **Write-once:** an existing digest is rejected globally, regardless of wallet or report reference.
- **Revisions:** `prev_hash = Some(prev)` must reference an existing attestation with the same `report_id`; otherwise the contract panics.
- **TTL:** persistent storage entries are extended on write and on verified reads.
- **No admin key:** there is no upgrade, withdrawal, or owner override.
- **Off-chain only:** titles, places, coordinates, GeoJSON, imagery, reporting periods, and LGU identifiers never go on-chain.

See [`contracts/soroban/README.md`](../contracts/soroban/README.md) for build, test, and deploy commands and [`contracts/soroban/MAINNET-RUNBOOK.md`](../contracts/soroban/MAINNET-RUNBOOK.md) for the guarded Mainnet path.

---

## 3. Canonicalization

The canonicalization contract is specified in [`docs/canonical-v1.md`](canonical-v1.md) and verified by deterministic vectors in [`shared/canonical-v1-vectors.json`](../shared/canonical-v1-vectors.json).

- Backend implementation: `backend/app/services/report_hash.py` (reports) and `backend/app/services/geojson_hash.py` (GeoJSON annex).
- Browser mirror: `src/services/stellar/canonical.ts`; the server hash is always authoritative when online.
- Rules: recursive sorted keys, compact JSON, raw UTF-8 after Unicode NFC normalization, integral floats as integers, UTC ISO-8601 timestamps, SHA-256 rendered as 64 lowercase hex characters.
- Tests: `backend/tests/test_report_hash.py` (10 report vectors) and `backend/tests/test_geojson_hash.py` (13 GeoJSON vectors), plus browser parity in `tests/canonical.test.ts`.

The signed-in endpoint `GET /api/reports/{id}/attestation-message` remains as a compatibility alias; the dashboard uses `GET /api/reports/{id}/xdr-prepare`.

---

## 4. Wallet signing flow

```
Report workspace (Reports modal or report-detail panel)
        │
        ▼
GET /api/reports/{id}/xdr-prepare
  → { hash, prevHash, contractId, network, fee, timeoutSeconds, args }
        │
        ▼
Client builds Soroban attest transaction + simulates via RPC
        │
        ▼
User reviews digest, previous digest, network, wallet, and fee
        │
        ▼
StellarWalletsKit prompts the user's wallet (Freighter, Albedo, xBull, Rabet, LOBSTR, Hana)
  → wallet signs locally; private keys never reach INIT.AI
        │
        ▼
Client submits signed XDR to Soroban RPC → polls confirmation
        │
        ▼
Client calls verify(hash) on the contract for on-chain readback
        │
        ▼
POST /api/reports/{id}/attestation
  → backend re-verifies tx + attest arguments on Horizon before storing the mirror
```

Implementations:

- `src/services/stellar/wallet.ts` — StellarWalletsKit connection, network check, local signing, wallet error normalization.
- `src/services/stellar/attestation.ts` — transaction build/simulation, submission, confirmation polling, `verify(hash)` readback.
- `src/services/stellar/flow.ts` — pure state machine and dependency-injected runners (`connecting → preparing → signing → submitting → confirming → verifying → verified | failed`).
- `src/hooks/useStellarAttestation.ts` — React binding over the flow.
- `src/components/reports/VerifyReportModal.tsx` and `StellarVerifyPanel.tsx` — review and status surfaces.
- `src/services/stellar/pending.ts` / `pendingRecovery.ts` — non-sensitive browser recovery record for pending or timed-out submissions.
- `src/pages/PublicVerify.tsx` — public no-login verification by digest or transaction hash.
- `src/components/stellar/PublicProofDirectory.tsx` — public confirmed-proof directory and Testnet adoption snapshot on `/verify`.

A pending attempt row is written before signing and closed with a stable error code on failure. A timeout after submission preserves the transaction hash and offers **Re-check confirmation** (`verify(hash)` readback) without requesting a second signature.

---

## 5. Backend and public APIs

All API routes are under `/api` (interactive OpenAPI docs at `https://api.initai.site/docs`).

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health check |
| `GET` | `/api/reports?network=testnet` | Session | Reports with attestation summary |
| `GET` | `/api/reports/{id}/xdr-prepare?network=testnet` | Session | Authoritative digest, `prevHash`, contract, fee, timeout, ordered args |
| `GET` | `/api/reports/{id}/attestation?network=testnet` | Session | Persisted proof/revision history for a report |
| `GET` | `/api/reports/{id}/attestation-message` | Public | Compatibility payload + hash endpoint |
| `POST` | `/api/reports/{id}/attestation` | Owner/admin | Persist a confirmed proof after Horizon validation |
| `POST` | `/api/reports/{id}/attestation-attempts` | Owner/admin | Record a pending signing attempt |
| `PATCH` | `/api/reports/{id}/attestation-attempts/{attemptId}` | Owner/admin | Close an attempt as failed with a stable error code |
| `POST` | `/api/stellar/simulate` | Public | Soroban RPC simulation proxy with structured error codes |
| `POST` | `/api/stellar/geojson-hash` | Public | Deterministic GeoJSON canonicalization + SHA-256 |
| `GET` | `/api/stellar/attestation/{hash}?network=testnet` | Public | Proof lookup by report digest |
| `GET` | `/api/stellar/attestation/tx/{tx_hash}?network=testnet` | Public | Resolve a transaction hash to its digest (mirror or Horizon-decoded `attest` call) |
| `GET` | `/api/stellar/attestations?network=testnet&contractId=…&q=…&matchesCurrentContent=true&limit=20&offset=0` | Public | Confirmed-proof directory + pagination/search/current-content filter + global adoption snapshot (no owner details) |
| `POST` | `/api/wallets/{id}/sync` | Owner/admin | Sync attestations from Horizon for a linked wallet |
| `GET` | `/api/transactions/overview` | Authenticated | Wallet/attestation history; developer accounts receive Testnet adoption metrics |

Backend services:

- `backend/app/services/report_hash.py` / `geojson_hash.py` — canonicalization.
- `backend/app/services/stellar_simulate.py` — simulation proxy and RPC error classification.
- `backend/app/services/stellar_verify.py` — Horizon transaction verification, attestation argument decoding, and tx-hash resolution.
- `backend/app/services/stellar_codec.py` — Soroban value encoding/decoding helpers.
- `backend/app/api/stellar.py` and `backend/app/api/reports.py` — public lookup/simulation routes and attestation persistence.

The public Stellar endpoints (`/attestations`, digest lookup, tx-hash lookup, and `/simulate`) include summaries and ready-to-copy response examples in the interactive OpenAPI docs at [https://api.initai.site/docs](https://api.initai.site/docs).

### Horizon validation before storage

`POST /api/reports/{id}/attestation` rejects fabricated transactions with HTTP 422 and rejects edited reports with HTTP 409. The backend checks that the transaction:

1. exists and succeeded on the selected Stellar network;
2. invokes `attest` on the configured active contract;
3. carries the claimed submitter wallet, report digest, report reference, and optional `prev_hash`;
4. matches the server-computed digest for the stored report row.

Only then is the mirror record stored and linked to the report history.

---

## 6. Error handling and recovery

Stable client codes live in `src/services/stellar/errors.ts`; the backend simulation codes live in `backend/app/services/stellar_simulate.py`. The full matrix is in [`docs/rpc-errors.md`](rpc-errors.md).

| Code | Meaning | Recovery |
| --- | --- | --- |
| `USER_DECLINED` | User declined the wallet signature prompt | Nothing submitted; retry when ready |
| `WALLET_UNAVAILABLE` | Wallet missing, locked, or unreachable | Open/unlock the wallet, connect it from the header, retry |
| `WRONG_NETWORK` | Wallet is on another Stellar network | Switch wallet to Stellar Testnet |
| `INSUFFICIENT_BALANCE` | Account unfunded or insufficient XLM | Fund with free Testnet XLM via friendbot; Mainnet requires real XLM |
| `DUPLICATE_HASH` | Report version is already attested | Edit the report to create a new version, or open the existing proof |
| `UNKNOWN_PREV` | `prev_hash` does not exist on-chain | Attest the previous version first, then retry |
| `REPORT_MISMATCH` | `prev_hash` belongs to another report | Link revisions only to the same report reference |
| `TX_EXPIRED` | Signed transaction time bounds elapsed before acceptance | Nothing recorded; build and sign a fresh transaction |
| `CONFIRMATION_TIMEOUT` | Submitted transaction was not observed confirmed in time | Keep tx hash; use **Re-check confirmation** (`verify(hash)`) without re-signing |
| `RPC_UNREACHABLE` | Soroban RPC could not be reached | Check connection and retry; backend returns HTTP 502 |
| `SIMULATION_FAILED` / `CONTRACT_ERROR` | Pre-flight contract simulation failed | Check digest/network and retry shortly |
| `TX_REJECTED` | Network or ledger rejected the transaction | Review the message and retry as a new attempt |
| `INVALID_INPUT` / `INVALID_XDR` | Malformed digest, params, or XDR | Reload/reprepare the report |

Backend simulation codes also include `TIMEOUT`, `RPC_HTTP_ERROR`, `OK`, and reserved `UNKNOWN`.

---

## 7. Independent verification

### Public verifier (`/verify`)

Open `https://www.initai.site/verify` and paste:

- a 64-character report SHA-256 digest or Stellar transaction hash (use the toggle to choose the raw-hash interpretation), or
- a share link: `/verify?hash=<digest>&network=testnet` or `/verify?tx=<tx_hash>&network=testnet`, or
- a Stellar Expert transaction URL (`https://stellar.expert/explorer/testnet/tx/<hash>`), or
- a public API lookup URL (`https://api.initai.site/api/stellar/attestation/<digest>` or `.../attestation/tx/<hash>`), or
- a downloaded `initai-proof-receipt/v1` JSON file (**Verify a receipt file**) — it is validated structurally, prefilled into the verifier, and compared field-by-field with the live mirror/contract proof.

Recognized links auto-detect digest vs transaction mode, network (`testnet` / `mainnet`), and optional contract id. If an uploaded receipt differs from the live proof, `/verify` shows a side-by-side **Receipt vs Live proof** table with per-field mismatch status and the live values marked authoritative.

The result view also offers **Download proof receipt** (JSON) and **Print proof** — the latter switches to a clean print-only certificate with the proof fields, explorer/verifier URLs, verification state, and trust-boundary disclosure for archival PDFs.

The page combines INIT.AI's public lookup with a direct Soroban `verify(hash)` readback and displays:

- a **Recently confirmed proofs** directory with search, current-content filter, pagination, and the global public adoption snapshot; each row opens a shareable `/verify?hash=…` link
- contract-verified status and ledger time;
- report title/reference, wallet, transaction, and contract;
- previous digest/revision chain when present;
- whether the report's current stored content still matches the digest;
- trust-boundary disclosure;
- **Download proof receipt** (`initai-proof-receipt/v1` JSON) and a copyable proof link.

The receipt format is published as JSON Schema [`shared/proof-receipt-v1.schema.json`](../shared/proof-receipt-v1.schema.json) and served at [https://www.initai.site/schemas/proof-receipt-v1.schema.json](https://www.initai.site/schemas/proof-receipt-v1.schema.json), with shared valid/tampered fixtures in [`shared/proof-receipt-v1.fixtures.json`](../shared/proof-receipt-v1.fixtures.json). Both the browser validator and CLI validator are tested against those same fixtures and the JSON Schema in `tests/receiptSchema.test.ts` (`ajv` + `ajv-formats`).

### Without INIT.AI database access

1. Compute the canonical report digest using [`docs/canonical-v1.md`](canonical-v1.md) and the published vectors.
2. Call `verify(hash)` on the contract via Soroban RPC or Stellar Expert.
3. Inspect the confirmed transaction and `attest` arguments on Stellar Expert.
4. Compare wallet, report reference, ledger time, and optional `prev_hash` with the public lookup response.

### API checks

```bash
curl "https://api.initai.site/api/stellar/attestation/1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b?network=testnet"

curl "https://api.initai.site/api/stellar/attestation/tx/4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532?network=testnet"

curl "https://api.initai.site/api/reports/22/xdr-prepare?network=testnet"
```

---

## 8. Local setup and reviewer commands

### Prerequisites

- Node.js 20+ (project tested on Node 26), npm
- Python 3.12+ (project tested on Python 3.15), pip
- Rust + `wasm32v1-none` target for the contract; pinned toolchain in `contracts/soroban/rust-toolchain.toml`
- A Stellar Testnet wallet (Freighter recommended) only for manual signing flows

### Install and configure

```bash
npm install
cp .env.example .env

# Local backend only:
cp backend/.env.example backend/.env
# Local default database: backend/local.db (SQLite)
```

Frontend reads `VITE_API_URL`, `VITE_STELLAR_ENABLED`, `VITE_STELLAR_NETWORK=testnet`, and `VITE_SOROBAN_CONTRACT_ID`. Backend reads `STELLAR_NETWORK`, `STELLAR_TESTNET_CONTRACT_ID`, `STELLAR_MAINNET_CONTRACT_ID`, and `STELLAR_MAINNET_ACK` (Mainnet disabled unless both Mainnet keys are set). Never point local development at the production Neon database.

### Run locally

```bash
npm run dev                              # Vite dev server
cd backend && python -m uvicorn app.main:app --reload   # optional local API
npm run docs:dev                         # user guide at localhost:4321
```

### Test suites

```bash
# Frontend
npm test
npm run build

# Backend (from backend/)
python -m pytest tests -q

# Contract (release binary avoids the Windows GNU debug-link limit)
cargo test --release --manifest-path contracts/soroban/Cargo.toml

# Committed WASM / manifest / deployment verification
python contracts/soroban/scripts/verify_week1.py
```

### Live validation commands

```bash
# Week 2 smoke: unsigned XDR preparation + RPC/backend simulation
npm run smoke:week2

# Week 4 validation: public APIs, tx-hash lookup, direct Soroban verify(hash),
# adoption target, and canonicalization determinism
npm run validate:week4

# Reviewer proof CLI: digest, transaction hash, or downloaded receipt
npm run verify:proof -- --hash <64-hex>
npm run verify:proof -- --tx <64-hex>
npm run verify:proof -- --receipt docs/week-4/sample-proof-receipt.json
npm run verify:proof -- --receipt docs/week-4/sample-proof-receipt.json --offline
npm run verify:proof -- --all
# Audit artifact + batch receipt folder:
npm run verify:proof -- --all --out docs/week-4/directory-audit.json
npm run verify:proof -- --receipt-dir ./receipts --out ./receipt-audit.json
npm run verify:proof -- --receipt-dir ./receipts --offline
```

The Week 4 script requires no keys and writes a machine-readable snapshot when `--out` is passed:

```bash
node scripts/week4-validate.mjs --out docs/week-4/validation-output.json
```

---

## 9. Deployment and configuration

| Layer | Platform | Notes |
| --- | --- | --- |
| Frontend | Vercel (`www.initai.site`) | React 19 + TypeScript + Vite + Tailwind 4; embeds the user guide under `/docs` |
| API | Vercel service (`api.initai.site`, region `sin1`) | FastAPI + SQLAlchemy + Pydantic; `experimentalServices` routing |
| Database | Neon PostgreSQL/PostGIS | Local dev/tests use SQLite; never use production DB locally |
| User guide | Static under `www.initai.site/docs` | Astro Starlight site under `docs-site/`, embedded at build time; legacy `docs.initai.site` redirects to `/docs` |
| Contract | Stellar Testnet | Active v3 at `CCAV…NRX3`; artifact + manifest under `contracts/soroban/` |

Environment variables and Mainnet runbook: [`backend/.env.example`](../backend/.env.example), [`.env.example`](../.env.example), and [`contracts/soroban/MAINNET-RUNBOOK.md`](../contracts/soroban/MAINNET-RUNBOOK.md).

---

## 10. Evidence and related documents

- [Root README Evidence Index](../README.md#evidence-index)
- [Week 4 validation package](week-4/README.md)
- [Canonicalization specification](canonical-v1.md)
- [Shared canonical vectors](../shared/canonical-v1-vectors.json)
- [RPC and failure-state reference](rpc-errors.md)
- [E2E QA checklist](qa-checklist.md)
- [LGU quickstart guide](lgu-quickstart.md)
- [Contract README](../contracts/soroban/README.md)
- [Architecture diagram source](../public/assets/images/ProjectArchitecture.svg) and [Stellar data-flow diagram source](../public/assets/images/DataFlow.svg)
- [Week 1](week-1/README.md), [Week 2](week-2/README.md), and [Week 3](week-3/README.md) evidence indexes
- License: [MIT](../LICENSE)
