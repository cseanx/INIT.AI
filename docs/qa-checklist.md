# E2E QA Checklist

**Contract:** `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` (Stellar Testnet, active v3)
**dApp:** https://www.initai.site · **API:** https://api.initai.site/docs · **Public verifier:** https://www.initai.site/verify
**Scope:** Week 1–4 validation package, active v3 deployment, production attestations, and failure-path QA.

How to re-run: unit suites (contract tests, `py -m pytest tests -q` from
`backend/`, `npm test`, `npm run build`), then the live rows below through the
dApp or the public API. Error-copy reference: [`docs/rpc-errors.md`](rpc-errors.md).
Canonical spec: [`docs/canonical-v1.md`](canonical-v1.md).

---

## A. Happy path and live production evidence

### A1. Active v3 production attestations (wallet-submitted, live dApp)

Nine confirmed attestations were submitted from the production dApp across
**eight distinct wallets**. Every record was verified on Horizon before
persistence, stores the exact canonical report payload off-chain
(`meta.canonical_payload`), and has `prev_hash: null` (first attested version
for each report).

| Report | Title | Attested (UTC) | Wallet | Digest prefix | Ledger | Transaction |
| --- | --- | --- | --- | --- | --- | --- |
| `16` | Baranggay Assessment | 2026-12-19 10:02:33 | `GDJ24SBS...WGQL22` | `38505f45...` | 6330179 | [`481bef14...e45dde`](https://stellar.expert/explorer/testnet/tx/481bef141eefbe8344e6b201dcbe6ee692c2d677518b2201baf85068dae45dde) |
| `17` | TestReport1 | 2026-12-15 12:02:56 | `GDJ24SBS...WGQL22` | `d7600006...` | 6262504 | [`3e302409...591801`](https://stellar.expert/explorer/testnet/tx/3e302409a4a5200ed49500b615559c1a9371912d1f59f5e9a9a4b1bdf7591801) |
| `18` | Baranggay Assessment | 2026-12-15 13:47:29 | `GACAKAKF...I35TW5` | `58852b13...` | 6263758 | [`575b271a...e01db7`](https://stellar.expert/explorer/testnet/tx/575b271a138a63360b11e7e23cf8647a6a5eb568bb9440a2e2a0b17521e01db7) |
| `19` | QC HEAT | 2026-12-15 23:31:36 | `GDXGB62X...TIUQ3J` | `957658ac...` | 6270768 | [`4937e342...6e4637`](https://stellar.expert/explorer/testnet/tx/4937e34205d75ebaab52d60b2143c2183dc1ea709e2fce4b4d0e96158a6e4637) |
| `20` | Assessment Test INIT.AI | 2026-12-16 05:16:41 | `GAIQ4GYJ...KTQIJK` | `4fafa0e7...` | 6274907 | [`f29708c3...c2084d`](https://stellar.expert/explorer/testnet/tx/f29708c31753aada662f401a8af214046ce2549cf37c681ec29cddf47ec2084d) |
| `21` | System (Testing) | 2026-12-16 11:15:33 | `GDPYC34K...77E4HZ` | `00f3fa09...` | 6279215 | [`d314bbdb...aa2e93`](https://stellar.expert/explorer/testnet/tx/d314bbdb760725875936dc0dbc1479bef1c3bcd032c48ac27324240de8aa2e93) |
| `22` | Q3 Urban Heat Assessment | 2026-12-17 00:23:01 | `GC4L7RVG...4KZ4XR` | `1779da39...` | 6288665 | [`4fcb2957...2fd532`](https://stellar.expert/explorer/testnet/tx/4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532) |
| `23` | Urban Area Beta | 2026-12-19 13:26:08 | `GCYPYKQL...2RWD3P` | `0c585b66...` | 6332622 | [`9a4e4c25...07fbc7`](https://stellar.expert/explorer/testnet/tx/9a4e4c2583f58b250df75db90917b54db35f0734c2a183c732438be64907fbc7) |
| `25` | TestReportOnINITAI | 2026-12-21 02:18:39 | `GC63S7CL...B4QQ2Y` | `bd464183...` | 6359172 | [`03ebf518...801046`](https://stellar.expert/explorer/testnet/tx/03ebf518f696838110bb415b5030abbf229295eb2135aaddcf2a38d494801046) |

**Observed result:**

- `GET https://api.initai.site/api/reports?network=testnet` → **200**, `18`
  reports; `9` confirmed active-v3 attestations across `8` distinct wallets
  (reports `#16`–`#23`, `#25`), all `status: confirmed`, `source: web`,
  `verified_via: horizon`, `prev_hash: null`.
- `GET /api/reports/22/attestation?network=testnet` → **200**, contract
  `CCAV…NRX3`, digest `1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b`,
  transaction `4fcb2957…2fd532`, ledger `6288665`, canonical payload stored.
- Soroban RPC simulated read of `total_attestations` on the active v3
  contract → **13** on-chain records; `npm run validate:week4` verifies the
  9 active-v3 production receipts and direct `verify(hash)` readback.

### A2. Contract smoke test and revision chain (active v3)

| Digest | Kind | `prev_hash` | Transaction | Result |
| --- | --- | --- | --- | --- |
| `aa…aa` | first version | `None` | [`19c519c0…18ec7d13`](https://stellar.expert/explorer/testnet/tx/19c519c08ee3140e465f05619f0b92facf6db05dbbe19764d8dfd3a618ec7d13) | verified record returned |
| `bb…bb` | second version | `None` | [`e2a0aa09…1f74a`](https://stellar.expert/explorer/testnet/tx/e2a0aa090774ddc34d7a01e6cad86ad35f3d1703f1e2c86f79707fcf04f1f74a) | verified record returned |
| `cc…cc` | revision of `bb…bb` | `bb…bb` | [`a1ce5afb…a0edc`](https://stellar.expert/explorer/testnet/tx/a1ce5afbd019829fcc611569bcc50d4c767b66721a4f315fdf8401ce932a0edc) | verified with linked previous digest |

### A3. Public verifier, receipts, and APIs

| Check | Observed result | Evidence |
| --- | --- | --- |
| Public verifier by digest | `/verify?hash=923ab672…507a4&network=testnet` showed **Proof verified on Stellar Testnet**, ledger `4309716`, stored record matched on-chain fields, current content matched | live production check; capture `docs/week-3/assets/public-verify.jpg` |
| Public verifier by transaction hash | `/verify?tx=431266e6…89&network=testnet` resolved the digest and displayed the contract-verified proof | live check; `backend/tests/test_stellar_tx_lookup.py` |
| Chain-only v3 proof | digest `bbbb…bbbb` absent from API mirror → verified from contract values with explicit "no mirror record" notice | live check |
| Mobile `/verify` (390×844) | loaded and verified the report #7 proof | capture `docs/week-3/assets/public-verify-mobile.jpg` |
| `GET /api/reports/22/xdr-prepare?network=testnet` | **200**, `contractId: CCAV…NRX3`, authoritative hash `1779da39…ba142b`, `prevHash: null` | live check |
| `POST /api/stellar/geojson-hash` with empty FeatureCollection | **200**, `canonicalJson` sorted deterministically; hash `ad37fe6278e0c7caf3b77c1c5068a56e18a6c87b78ed5a840ee22a0f961ea7a8` | live check |
| `npm run smoke:week2` on report `13` | direct Soroban RPC simulation succeeded; backend `POST /api/stellar/simulate` returned `ok: true`, `code: OK` | live check |
| `total_attestations` read | **13** on-chain records (9 active-v3 production receipts exposed by the API + documented smoke/historical records) | Soroban RPC read |

---

## B. Failure and recovery matrix

Rows marked **automated** have unit/contract/backend test coverage in the
repository. Rows marked **live** were reproduced against production/Testnet as
noted.

| # | Failure | How it is surfaced | Expected UI / code | Evidence |
| --- | --- | --- | --- | --- |
| B1 | Duplicate digest (same report version) | UI pre-check blocks re-attestation of an existing proof; contract rejects a replay; simulation error text maps to duplicate when present | `DUPLICATE_HASH`; existing proof/tx link shown; no new transaction signed | Contract test `duplicate_hash_is_rejected`; `test_simulate_duplicate_maps_code`; `VerifyReportModal.tsx` `isAlreadyVerified`; **live:** simulating already-attested report #22 rejected on v3 (RPC `HostError: Error(WasmVm, InvalidAction)`, backend proxy `CONTRACT_ERROR` fallback, nothing signed) |
| B2 | Unknown `prev_hash` | Contract panic / simulation error classifier | `UNKNOWN_PREV`; "attest the previous version first" | Contract test `attest_revision_fails_when_prev_unknown`; backend `test_simulate_unknown_prev_maps_code`; `tests/stellarErrors.test.ts` |
| B3 | `prev_hash` from another report | Contract panic / simulation error classifier | `REPORT_MISMATCH`; revisions must stay within the same report | Contract test `attest_revision_fails_when_prev_report_mismatch`; backend `test_simulate_report_mismatch_maps_code`; `tests/stellarErrors.test.ts` |
| B4 | Report edited after signing, before backend persistence | Backend recomputes authoritative hash from stored row and compares with claim | HTTP 409 hash mismatch; nothing persisted | `backend/tests/test_attestation_api.py` |
| B5 | Report edited after attestation | New digest differs from proof; stale-proof banner and `/verify` current-content check | Proof recorded but "no longer matches current content"; changed-field diff when snapshot exists; revision flow offered | `tests/proof.test.ts`, `tests/reportDiff.test.ts`; `docs/week-3/README.md` |
| B6 | Signature declined in wallet | Client wallet error normalization → `USER_DECLINED` | "The signature request was declined in your wallet."; nothing submitted; editable report; pending record cleared | `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts` |
| B7 | Missing or locked wallet | Wallet connection error → `WALLET_UNAVAILABLE` | "Open or unlock your Stellar wallet in this browser, connect it…" | `normalizeWalletError`; `tests/stellarErrors.test.ts`; flow test for missing wallet |
| B8 | Wrong network | Client pre-sign network check / wallet mismatch message | `WRONG_NETWORK`; switch wallet to Stellar Testnet | `assertNetworkSelected`; `tests/stellarErrors.test.ts` |
| B9 | Unfunded account or insufficient XLM | RPC `getAccount` 404 or fee/balance error → `INSUFFICIENT_BALANCE` | Friendbot guidance on Testnet; top-up guidance on Mainnet | `prepareSignedAttestation`; `tests/stellarErrors.test.ts` (Testnet vs Mainnet copy) |
| B10 | Expired transaction time bounds | `submitSignedAttestation` catches thrown time-bound RPC errors and `errorResult.result.type === 'txTooLate'`; classifier maps to `TX_EXPIRED` | "time bounds expired… Nothing was recorded — try again to build and sign a fresh transaction."; no "may still confirm" pending record | `isExpiredTimeBoundsError` in `src/services/stellar/errors.ts`; `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts` |
| B11 | Simulation / contract failure before signing | Client `prepareSignedAttestation` catch; backend simulate proxy classifier | `SIMULATION_FAILED` / backend `CONTRACT_ERROR`; nothing signed; retry guidance | `tests/stellarErrors.test.ts`; `backend/tests/test_stellar_simulate.py`; **live duplicate trap observed** (B1) |
| B12 | Soroban RPC unreachable / HTTP error / timeout | Client submit/getAccount catch; backend proxy classifier | Client `RPC_UNREACHABLE`; backend `RPC_UNREACHABLE`, `RPC_HTTP_ERROR`, `TIMEOUT` (HTTP 502) | `tests/stellarErrors.test.ts`; `backend/tests/test_stellar_simulate.py` |
| B13 | Confirmation timeout after submission | 90-second confirmation polling deadline → `TransactionPendingError` | `CONFIRMATION_TIMEOUT`; carries tx hash; "Confirmation pending"; Stellar Expert link; **Re-check confirmation** performs `verify(hash)` readback without a new signature | `tests/attestationFlow.test.ts`; `tests/pending.test.ts`; `tests/pendingRecovery.test.ts` |
| B14 | On-chain transaction failed | Confirmation poll observes `FAILED` or submit returns rejected status | `TX_REJECTED`; no success claim; tx hash preserved when available | `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts` |
| B15 | Browser refresh/closed tab during confirmation | Non-sensitive pending record in `localStorage` (`initai_pending_attestation_v1:*`) | Pending banner/card with Stellar Expert link and **Re-check confirmation**; expires after 24h; no keys or report content stored | `tests/pending.test.ts`, `tests/pendingRecovery.test.ts` |
| B16 | Off-chain mirror save fails after on-chain confirmation | Flow catches persistence error and returns warning while keeping on-chain result | Explicit warning, readback status still shown truthfully, pending record retained for retry | `tests/attestationFlow.test.ts` |
| B17 | On-chain `verify(hash)` readback unavailable | Flow records `readback: 'unavailable'` instead of claiming chain-verified | Explicit "readback unavailable" disclosure; tx hash still shown | `tests/attestationFlow.test.ts` |
| B18 | Fabricated transaction hash submitted to backend | Backend queries Horizon and validates tx, contract, `attest` invocation, wallet, digest, report ref, `prev_hash` | HTTP 422 before storage | `backend/tests/test_attestation_api.py`, `backend/tests/test_stellar_verify.py` |
| B19 | Missing/malformed/oversized XDR | Backend validation before RPC call | `INVALID_XDR` (HTTP 422) | `backend/tests/test_stellar_simulate.py` |
| B20 | Unauthorized or malformed caller input | Contract `require_auth` / input validation | Contract test traps; client `INVALID_INPUT` for malformed digest/preparation | `contracts/soroban/src/test.rs`; `tests/stellarErrors.test.ts` |

---

## C. Automated regression suites

| Suite | Command | Result |
| --- | --- | --- |
| Frontend tests | `npm test` | **137 passed** (20 files), including `tests/stellarErrors.test.ts`, `tests/attestationFlow.test.ts`, `tests/receipt.test.ts`, `tests/receiptSchema.test.ts`, `tests/certificate.test.ts`, `tests/verifyInput.test.ts`, and `tests/verifyProof.test.ts` |
| Frontend build | `npm run build` | passed (`tsc -b && vite build`) |
| Backend tests | `cd backend && py -m pytest tests -q` | **188 passed** (tracked suite) |
| Contract tests | `cargo test --release --manifest-path contracts/soroban/Cargo.toml` | **15 passed** in `contracts/soroban/src/test.rs`; contract verification CI green on the v3 deployment. |

Historical deploy troubleshooting from the 2026-09-14 rollout (Vercel
`services` vs `experimentalServices` routing) is retained in git history; the
production API currently serves the active v3 contract and the endpoints
verified above.

## D. Week 4 failure-path sign-off

| Required failure path | Where it is exercised | Expected result | Evidence |
| --- | --- | --- | --- |
| Insufficient Testnet XLM | Client wallet balance / unfunded-account handling | `INSUFFICIENT_BALANCE`; friendbot guidance on Testnet, top-up guidance on Mainnet; nothing signed | `tests/stellarErrors.test.ts`; `src/services/stellar/wallet.ts`; `prepareSignedAttestation` |
| Rejected signature | Wallet signature prompt / flow runner | `USER_DECLINED`; nothing submitted; pending record cleared; report remains editable | `tests/attestationFlow.test.ts`; `tests/stellarErrors.test.ts` |
| Expired time bounds | Submit error (`txTooLate` / time-bound RPC errors) | `TX_EXPIRED`; nothing recorded; fresh transaction required; no "may still confirm" state | `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts`; `src/services/stellar/attestation.ts` |
| RPC failures | Client submit/getAccount and backend simulation proxy | `RPC_UNREACHABLE`; backend `RPC_UNREACHABLE` / `RPC_HTTP_ERROR` / `TIMEOUT` (HTTP 502); explicit retry guidance | `backend/tests/test_stellar_simulate.py`; `tests/stellarErrors.test.ts` |
| Simulation failures | Client pre-sign simulation and backend proxy | `SIMULATION_FAILED` / `CONTRACT_ERROR`; nothing signed; retry guidance | `backend/tests/test_stellar_simulate.py`; `tests/stellarErrors.test.ts` |
| Contract errors | Contract tests for auth, duplicates, revision linkage, TTL | Contract traps invalid writes; backend rejects fabricated/mismatched proofs | `contracts/soroban/src/test.rs`; `backend/tests/test_stellar_verify.py` |
| Duplicate attestations | Contract duplicate guard + UI pre-check + backend simulation | Existing proof shown; `DUPLICATE_HASH` when detected; no new transaction signed; live v3 duplicate simulation rejected | Contract test `duplicate_hash_is_rejected`; `test_simulate_duplicate_maps_code`; `VerifyReportModal.tsx`; QA B1 |

Reproducible live validation for the happy path and receipt/readback checks:
`npm run validate:week4` → [`docs/week-4/validation-output.json`](week-4/validation-output.json) (16/16 checks, including live read-only failure probes).

All Week 1–4 items are implemented and evidenced above.
