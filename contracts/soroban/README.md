# SpatialAttestationRegistry — INIT.AI × Stellar/Soroban

A minimal Soroban smart contract that gives INIT.AI reports **tamper-evident,
on-chain proof of existence**: anyone can later prove that a specific report,
in its exact form, existed at a specific point in time.

- **Network:** Stellar Testnet (deployed) · Mainnet-capable behind an explicit
  two-key opt-in (not deployed yet — see [`MAINNET-RUNBOOK.md`](MAINNET-RUNBOOK.md))
- **SDK:** `soroban-sdk` 27.x · Rust stable ≥ 1.85 · WASM target `wasm32v1-none`
- **Contract artifact:** `target/wasm32v1-none/release/initai_spatial_attestation.wasm`

---

## Why this exists

INIT.AI reports live in PostgreSQL and can be edited or deleted by design.
Stellar provides an independent, append-only witness: at generation time the
app hashes the *canonical report payload* and records that hash on-chain.
Later, recomputing the hash and comparing it against the chain proves whether
the report was modified after attestation.

### What goes on-chain (and what never does)

| On-chain (Soroban storage)          | Never on-chain                          |
| ----------------------------------- | --------------------------------------- |
| SHA-256 hash (`BytesN<32>`)         | Report body / recommendations           |
| Report reference id (`String`)      | Satellite imagery                       |
| Submitter address (`Address`)       | GeoJSON layers / LST grids              |
| Ledger sequence + unix timestamp    | Personal data                           |
| Previous hash (`Option<BytesN<32>>`) — revision link | Full history (reconstructed via chain)  |

Nothing larger than ~a few hundred bytes is ever submitted.

---

## Data flow

```
INIT.AI Report (PostgreSQL)
        │
        ▼
Canonical JSON payload            src/reports/reportService.ts (buildReportPayload)
        │
        ▼
SHA-256  →  BytesN<32>            WebCrypto (frontend)
        │
        ▼
"Verify on Stellar" button        ReportEditor.tsx
        │
        ▼
Freighter wallet signature        @creit-tech/stellar-wallets-kit
        │
        ▼
attest(submitter, hash, ref)      this contract (Soroban invoke)
        │
        ▼
Stellar Testnet                   https://soroban-testnet.stellar.org
        │
        ▼
"Verified on Stellar"             tx hash + contract id shown in the UI;
                                  verify(hash) readable while the persistent entry is live (verify extends its TTL)
```

---

## Contract interface

```rust
pub struct Attestation {
    pub hash:            BytesN<32>,              // SHA-256 of the canonical report payload
    pub report_id:       String,                  // INIT.AI numeric report id, as a short string
    pub submitter:       Address,                 // wallet account that signed
    pub ledger_sequence: u32,                     // ledger height at attestation
    pub recorded_at:     u64,                     // ledger unix timestamp
    pub prev_hash:       Option<BytesN<32>>,      // None = first version, Some(prev) = revision link
}

impl SpatialAttestationRegistry {
    /// Record an attestation. Requires `submitter`'s authorization
    /// (wallet signature). Panics if the exact hash was already attested —
    /// one proof per form keeps the registry unambiguous.
    /// When `prev_hash` is Some, validates that it exists and belongs to the
    /// same report_id, validating an on-chain revision link.
    pub fn attest(env, submitter: Address, hash: BytesN<32>, report_id: String, prev_hash: Option<BytesN<32>>) -> Attestation;

    /// Returns Some(Attestation) if this exact payload was attested, else None.
    pub fn verify(env, hash: BytesN<32>) -> Option<Attestation>;

    /// Number of attestations recorded.
    pub fn total_attestations(env) -> u32;
}
```

Design notes:

- **No admin / owner key.** The contract is trust-neutral: whoever signs owns
  their attestation; there is no upgrade path or privileged withdrawal.
- **Duplicate rejection** prevents silently overwriting a proof.
- **On-chain revision chain** via `prev_hash: Option<BytesN<32>>` — first version is `None`, every edit links `Some(prev)`. Validated: `prev` must exist and have same `report_id`; otherwise panic.
- **Persistent storage with TTL extension** (~1 year bumped on every write /
  verified read) so long-lived proofs stay retrievable without manual top-ups.

---

## Build

Requires Rust 1.98.0 (pinned in `rust-toolchain.toml`) and the `wasm32v1-none`
target:

```bash
rustup target add wasm32v1-none

# Byte-for-byte reproduction of the deployed artifact:
cargo build --target wasm32v1-none --release
#   → target/wasm32v1-none/release/initai_spatial_attestation.wasm
#   → 28,853 bytes, SHA-256 83f8ce7b35c32867d6fb697a3f891a105b6924dc3e23814ea4a5b5c584766bf5

# Optional: stellar contract build applies an additional optimizer and emits a
# smaller WASM. Use plain cargo when checking the deployed bytecode hash.
stellar contract build
```

The committed artifact under [`artifacts/`](artifacts/) is the exact deployed
bytecode. Rust embeds the workspace path in a plain-cargo build, so rebuilding
from a different directory can change the hash by a few bytes; use
`artifacts/SHA256SUMS` for the on-chain hash check.

## Test

Unit tests run against the in-process Soroban environment:

```bash
cargo test
```

Covered behavior: attest/verify roundtrip (incl. metadata + `prev_hash` correctness),
unknown-hash → `None`, duplicate-hash rejection (including across submitters and
report ids), independence across hashes/submitters, authorization enforcement
(fails without a signature), explicit single-signature mock, failed-revision
state rollback, unauthorized no-write, TTL extension on write and verify, and
**revision links** (`prev_hash` links, unknown-prev rejection, report_id mismatch
rejection, cross-wallet revision).

**Latest local run (2026-12-04): 15 passed, 0 failed.**
Command: `cargo test --manifest-path contracts/soroban/Cargo.toml`.

## Verify Week 1

[![Contract verification](https://github.com/cseanx/INIT.AI/actions/workflows/contract-verification.yml/badge.svg)](https://github.com/cseanx/INIT.AI/actions/workflows/contract-verification.yml)

The deployed bytecode, checksum, and deployment record are committed under
[`artifacts/`](artifacts/) and [`deployments/testnet.json`](deployments/testnet.json).
Run the reviewer check from the repository root:

```bash
python contracts/soroban/scripts/verify_week1.py
```

The script runs the tests, rebuilds with the pinned toolchain, and verifies the
committed and rebuilt WASM against the deployment manifest (size and SHA-256).

## Deployment (Stellar Testnet) — DONE (v3 with corrected TTL)

| | |
|---|---|
| **Network** | Stellar Testnet (`--network testnet`, Soroban RPC `https://soroban-testnet.stellar.org`) |
| **Contract ID** | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| **Deployed** | 2026-12-04 11:27:02 UTC · stellar-cli 28.0.0 · wasm32v1-none release 28,853 bytes (wasm hash `83f8ce7b35c32867d6fb697a3f891a105b6924dc3e23814ea4a5b5c584766bf5`) |
| **Explorer** | https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3 |
| **Deploy tx** | https://stellar.expert/explorer/testnet/tx/cd9cae569a9a2172df51b272e395686878ec082ab7feb52fa4d6228d2b0a8e15 |
| **WASM upload tx** | https://stellar.expert/explorer/testnet/tx/6a982b8a200f81bbe6f716208f621265612c1dd7a1f1978304ec2c6347632884 |
| **Previous contract** | `CDYHVMVLSKZ4IMVO7DICAJYNVUZMMV6DD252IL2WPWKSX4NC2YII5GQ4` (2026-08-31, superseded) · `CBQSI2TXAXWNRBPFT457JVH5IUVWKR72XMNQFTSPHDUWRRV76SBDUBXF` (2026-08-24, superseded) |

### Deploy command (as executed)

```bash
# Identity lives ONLY in ~/.config/stellar/identity/initai-deployer.toml.
# Secrets are never committed or shared; only the public key is documented:
#   GBBU32EB3VNOIGDS6GUJ6JWWONQ6NP73BRG6IVE5D4BV3LCTYEJJFAHY

stellar keys generate initai-deployer --network testnet
curl -s "https://friendbot.stellar.org?addr=$(stellar keys address initai-deployer)"

stellar contract deploy \
    --wasm contracts/soroban/target/wasm32v1-none/release/initai_spatial_attestation.wasm \
    --source initai-deployer \
    --network testnet
# → CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3
#   (2026-12-04, wasm 83f8ce..., 28,853 bytes)
# previous → CDYHVMVLSKZ4IMVO7DICAJYNVUZMMV6DD252IL2WPWKSX4NC2YII5GQ4 (2026-08-31)
#         → CBQSI2TXAXWNRBPFT457JVH5IUVWKR72XMNQFTSPHDUWRRV76SBDUBXF (2026-08-24)
```

To redeploy an updated WASM, rerun `stellar contract deploy …` — you get a
NEW contract id (Soroban deploys are immutable); update
`VITE_SOROBAN_CONTRACT_ID` accordingly.

### Mainnet (not deployed — runbook gated)

The code path is Mainnet-ready, but **no Mainnet contract exists yet**: the
deployer identity has no Mainnet account (checked 2026-09-22). Mainnet also
requires an explicit two-key opt-in on the backend and spends real XLM.

Do not run these by hand outside the runbook:

```powershell
# Guarded: refuses without -Confirm, a funded mainnet identity, the wasm,
# and ≥20 XLM. See MAINNET-RUNBOOK.md for the full checklist.
.\contracts\soroban\scripts\deploy-mainnet.ps1 -Source initai-mainnet -Confirm
```

```bash
stellar contract deploy \
  --wasm contracts/soroban/target/wasm32v1-none/release/initai_spatial_attestation.wasm \
  --source initai-mainnet --network mainnet
```

After a Mainnet deploy, set `STELLAR_NETWORK=mainnet`,
`STELLAR_MAINNET_ACK=true`, and `STELLAR_CONTRACT_ID=<new id>` in the backend,
and `VITE_STELLAR_NETWORK=mainnet` plus the new contract id in the frontend.

## Invoke / test on-chain

Reads are free and simulate without submitting:

```bash
CID=CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3

stellar contract invoke --id $CID --source-account $(stellar keys address initai-deployer) --network testnet -- total_attestations
stellar contract invoke --id $CID --source-account $(stellar keys address initai-deployer) --network testnet \
    -- verify --hash aa…aa        # 64 hex chars
```

Writes need a funded identity as signer (deployer shown here; the app will
instead use the user's Freighter wallet):

```bash
DEPLOYER=$(stellar keys address initai-deployer)

# First version (no previous):
stellar contract invoke --id $CID --network testnet \
    --source initai-deployer \
    -- attest --submitter $DEPLOYER --hash <64-hex> --report_id "<report-id>"

# Revision (links to previous version's hash):
stellar contract invoke --id $CID --network testnet \
    --source initai-deployer \
    -- attest --submitter $DEPLOYER --hash <new-64-hex> --report_id "<report-id>" --prev_hash <prev-64-hex>
# Or omit --prev_hash for first version (maps to Option::None)
```

Smoke test performed on the v3 deployment (`report_id="smoke-test"`):
attest `aa…aa` → tx
`19c519c08ee3140e465f05619f0b92facf6db05dbbe19764d8dfd3a618ec7d13` (`prev_hash: null`);
second record `bb…bb` → tx `e2a0aa090774ddc34d7a01e6cad86ad35f3d1703f1e2c86f79707fcf04f1f74a`;
revision `cc…cc` → tx `a1ce5afbd019829fcc611569bcc50d4c767b66721a4f315fdf8401ce932a0edc`
(`prev_hash: bb…bb`). `verify` returns the linked records and
`total_attestations` → 3 for the v3 smoke test. With nine production
attestations added (reports `#16`–`#23` and `#25` across eight distinct
wallets), the active v3 contract returned **13** on the latest simulated read
(`npm run validate:week4`).

---

## Repository layout

```
contracts/soroban/
├── Cargo.toml        # soroban-sdk 27.x, cdylib+rlib, release opt-level "z"
├── src/
│   ├── lib.rs        # SpatialAttestationRegistry + Attestation types
│   └── test.rs       # unit tests (in-process Soroban env)
└── tests/            # reserved for cross-crate/integration tests
```

## Database persistence (Phase 6)

Attestations are stored off-chain in PostgreSQL (`report_attestations`
table — migration 0008 + 0009; never duplicated report content):

| Column | Notes |
|---|---|
| `report_id` | FK → reports.id (CASCADE), indexed |
| `stellar_hash` | 64-hex SHA-256, **unique** per proof |
| `prev_hash` | 64-hex SHA-256 of previous version, **null** for first version — mirrors on-chain `prev_hash` |
| `tx_hash` | 64-char Stellar tx hash |
| `contract_id` | Soroban contract id (C…) |
| `network` | `testnet` (default) or `mainnet` — must match the deployment's `STELLAR_NETWORK` |
| `wallet` | submitting account (G…) |
| `status` | pending / confirmed / failed / verified |
| `meta`, `last_verified_at`, `created_at` | verification metadata |

APIs:

```
GET  /api/reports/{id}/attestation-message   → server hash + canonical payload
GET  /api/reports/{id}/attestation           → proof history for one report (public, includes prevHash)
POST /api/reports/{id}/attestation           → persist after confirmation
     body { reportHash, prevHash?, txHash, contractId, network, wallet, meta? }
     · auth required
     · 409 when reportHash ≠ server-computed hash (report edited after signing)
     · 422 when prevHash references unknown attestation or different report_id
     · idempotent: same hash updates pointers instead of duplicating
     · prevHash is validated on-chain (must exist + same report_id) and off-chain

GET  /api/stellar/attestation/{report_hash}  → public proof lookup by hash
     → { stellarHash, txHash, contractId, network, wallet, status,
         createdAt, reportId, reportTitle, matchesCurrentContent }
     · 404 when unknown; matchesCurrentContent=false ⇒ report edited since
```

Live record: report #7 is attested on Testnet — hash `923ab672…507a4`,
tx `431266e6…40b89`, ledger 4309716.

## Report hashing (Phase 5) — server-authoritative

The hash that goes on-chain is computed **by FastAPI from the stored
database row**, so it can't drift from what's actually persisted:

```
GET /api/reports/{id}/attestation-message
→ {
    "reportId": "7",
    "hash": "923ab672b27d2dbd805a…",          ← SHA-256, 64 hex chars
    "canonicalPayload": "{\"area\":\"…\"…}"   ← exact bytes that were hashed
  }
```

- **Canonical payload** = the frontend `ReportPayload` field set
  (title/type/status/area/city/coverage/periodStart/periodEnd/preparedBy/
  autoPriorityAreas/datasets/areas/sections/recommendations + the eight
  dataset summary numbers + generatedAt), rebuilt key-for-key from the DB row
  in `backend/app/services/report_hash.py`. Report `id` and DB timestamps are
  excluded — proofs cover content only.
- **Determinism rules** (matching browser `JSON.stringify`):
  sorted keys · compact separators · raw UTF-8 (`ensure_ascii=False`) ·
  integral floats normalized to ints so Python `36.0` ≡ JS `36`.
- Editing a report changes its content → next hash differs → old on-chain
  proof no longer matches (that is exactly the tamper-evidence working).
- Tests: `backend/tests/test_report_hash.py` — determinism, content-change,
  id-independence, float normalization, known-vector, unicode.
  Run: `python tests/test_report_hash.py` from `backend/`.

The frontend hook accepts this server hash directly
(`useStellarAttestation().attest({ reportHash, reportRef })`); local hashing
remains only as an offline fallback.

## Frontend integration layer (Phase 4)

Adapted to this repo's conventions — `src/services/` for plain logic,
`src/hooks/` for React state:

| File | Responsibility |
|---|---|
| `src/types/stellar.ts` | `ChainAttestation`, `AttestationPhase`, explorer helpers |
| `src/services/stellar/client.ts` | Feature flag (`VITE_STELLAR_ENABLED` + contract id), Testnet RPC URL/passphrase, lazy `getServer()` |
| `src/services/stellar/wallet.ts` | Freighter via StellarWalletsKit v2: connect / disconnect / address / network check / transaction signing |
| `src/services/stellar/attestation.ts` | Canonical JSON → SHA-256 → Soroban `attest` invoke → confirmation polling → on-chain `verify` reads |
| `src/hooks/useStellarWallet.ts` | Wallet session state (persisted address, connect/disconnect) |
| `src/hooks/useStellarAttestation.ts` | Full flow state machine: `idle → hashing → connecting → signing → submitting → confirming → verifying → verified` (`verifying` = contract-verification readback) |

Usage sketch (Phase 5 wires this into ReportEditor):

```ts
const att = useStellarAttestation();
await att.attest(buildReportPayload(report), String(report.id));
// att.phase, att.result.txHash, att.chainRecord
```

Implementation notes:

- Package is **`@creit.tech/stellar-wallets-kit`** (the kit moved off the old
  `@creit-tech` scope); current version 2.5.0. Freighter ships as a subpath
  export: `@creit.tech/stellar-wallets-kit/modules/freighter`.
- On Windows, install with `npm i --ignore-scripts …` once: a nested Trezor
  dependency runs a `yarn setup || true` postinstall that fails under cmd.exe.
- Both Stellar packages are **dynamically imported**, so they never enter the
  main bundle and can be dropped later without touching unrelated code.
- Signing requires Freighter set to **Testnet**; the wallet service checks the
  selected network before requesting signatures and surfaces an actionable
  message otherwise.
- Errors are humanized in one place (`normalizeWalletError`): declined
  signature, missing/locked extension, network mismatch, unfunded account.

## Verification (Phase 9)

`useStellarVerification(reportHash)` asks the Soroban contract directly
(free simulated read — no wallet needed) and reduces the answer to three
non-technical outcomes rendered inside the report panel:

| Outcome | User sees |
|---|---|
| `valid` | ✓ "Confirmed on the Stellar Testnet blockchain — this exact report form is recorded on-chain; verification extends its storage TTL." |
| `none` | "This report version has not been recorded on Stellar yet." |
| `error` | "We couldn't reach the Stellar network just now." + Try again |

Implementation notes:
- Read calls use a fixed throwaway G-account as simulation source — contract
  IDs (`C…`) are not valid `Account` ids.
- SDK v17 exposes simulation output as singular `result.retval`.
- An unknown hash parses to `null` → mapped to `none`, never an error.

## Security model (Phase 10)

| Rule | Enforcement |
|---|---|
| No private keys in source / env | Keys live only in Freighter (browser) or the local stellar-cli identity dir. Repo greps clean; frontend env carries only public values (`VITE_API_URL`, flag, contract ID). |
| Network pinning | One network per deployment (`STELLAR_NETWORK`, default `testnet`). The API rejects a client `network` that differs from it (422); Mainnet additionally needs `STELLAR_MAINNET_ACK=true` and refuses the Testnet contract id. Passphrase/RPC/Horizon derive from the selected network. |
| Authoritative hash from DB | `attestation_hash()` computes from the stored row — client content never influences it. Client-supplied hashes are *compared*, not trusted (409 on mismatch). |
| No fabricated transactions | `POST …/attestation` verifies via Horizon that the tx exists, succeeded, invokes **this contract's** `attest` with exactly the claimed wallet + hash + report ref (pure-stdlib XDR param matching — see `services/stellar_verify.py`). Failures → 422. |
| No stealing another report's proof | Hash uniqueness + per-report hash binding + wallet/ref/hash parameter match make cross-report reuse impossible. |
| Auth follows existing system | Writes require the existing cookie session (`get_current_user`); reads stay public like other report GETs. |

Verification metadata persisted per attestation:
`meta = { source, horizon_ledger, verified_via: "horizon", verified_at }`.

## Environment variables (Phase 11)

**Frontend (`VITE_*` — public values only, never secrets):**

| Variable | Purpose | Default |
| --- | --- | --- |
| `VITE_STELLAR_ENABLED` | Master switch for the integration | `false` |
| `VITE_STELLAR_NETWORK` | Initial toggle position: `testnet` (default) or `mainnet` | `testnet` |
| `VITE_SOROBAN_CONTRACT_ID` | Testnet contract id (SOW name) | Testnet id |
| `VITE_STELLAR_CONTRACT_ID` | Legacy alias for the Testnet value | — |
| `VITE_MAINNET_SOROBAN_CONTRACT_ID` | Mainnet contract id; unset = toggle's Mainnet side disabled | unset |
| `VITE_MAINNET_STELLAR_CONTRACT_ID` | Legacy alias for the Mainnet value | unset |
| `VITE_STELLAR_RPC_URL` / `VITE_STELLAR_HORIZON_URL` | Primary-network endpoint overrides | network default |
| `VITE_MAINNET_RPC_URL` / `VITE_MAINNET_HORIZON_URL` | Mainnet endpoint overrides | network default |

**Backend (FastAPI settings — verification is pinned server-side):**

| Variable | Purpose | Default |
| --- | --- | --- |
| `STELLAR_TESTNET_CONTRACT_ID` | Testnet contract this deployment trusts | deployed Testnet contract id |
| `STELLAR_MAINNET_CONTRACT_ID` | Mainnet contract; enables the toggle's Mainnet side | unset |
| `STELLAR_CONTRACT_ID` | Legacy override for the primary network's contract | unset |
| `STELLAR_NETWORK` | Default network when a request omits `network` | `testnet` |
| `STELLAR_MAINNET_ACK` | Second key for Mainnet: required with a Mainnet contract id | `false` |
| `STELLAR_HORIZON_BASE` / `STELLAR_RPC_URL` | Primary-network endpoint overrides | network default |
| `STELLAR_MAINNET_HORIZON_BASE` / `STELLAR_MAINNET_RPC_URL` | Mainnet endpoint overrides | network default |

The frontend selects a network per request (`?network=testnet|mainnet` on
`xdr-prepare`, `network` in the simulate/attestation bodies) and remembers the
header-toggle choice in `localStorage`.

No private keys, seed phrases, or signing material exist in any environment
variable — signing happens exclusively in the user's Freighter extension.
See `.env.example` (frontend) and `backend/.env.example` for annotated copies.

## Integration checklist (for Phases 3–4)

- [x] **Deployed to Testnet** — active v3 contract
      `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`
- [x] `.env` / `.env.example`: `VITE_STELLAR_ENABLED`, `VITE_STELLAR_CONTRACT_ID`
      (no secrets in env — wallet keys stay in `~/.config/stellar/`)
- [x] On-chain smoke test passed (attest → verify → total_attestations = 1)
- [x] Frontend deps: `@stellar/stellar-sdk@17`, `@creit.tech/stellar-wallets-kit@2`
- [x] Frontend layer: `services/stellar/*` + `hooks/useStellar*` (flag-gated, lazy-loaded)
- [x] Backend hashing service + `GET /api/reports/{id}/attestation-message`
      (server-authoritative hash, tested)
- [x] Backend columns/table: `report_attestations` (migration 0008, live on Neon)
- [x] Persistence APIs: `POST/GET /api/reports/{id}/attestation` (tested, live)
- [x] Public lookup: `GET /api/stellar/attestation/{hash}` with
      `matchesCurrentContent` integrity flag (tested, live)
- [x] Reports UI: "Verify on Stellar" button + "✓ Verified on Stellar"
      card in ReportEditor (`StellarVerifyPanel.tsx`) with all flow states,
      explorer links, and graceful failure handling (browser-tested)
- [x] Verification tri-state (valid / none / error) straight from the
      contract, with plain-language wording + manual retry
- [ ] Hash source: `buildReportPayload()` output serialized canonically
      (sorted keys, no volatile fields), hashed with WebCrypto SHA-256
- [ ] UI: Verify button states idle → connecting → signing → submitting →
      verified/failed; explorer link
      `https://stellar.expert/explorer/testnet/tx/<tx-hash>`
