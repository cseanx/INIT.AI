# E2E QA Checklist

**Contract:** `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` (Stellar Testnet, active v3)
**dApp:** https://www.initai.site · **API:** https://api.initai.site/docs · **Public verifier:** https://www.initai.site/verify
**Scope:** Week 1–3 delivery, active v3 deployment, and production attestations.

How to re-run: unit suites (contract tests, `py -m pytest tests -q` from
`backend/`, `npm test`, `npm run build`), then the live rows below through the
dApp or the public API. Error-copy reference: [`docs/rpc-errors.md`](rpc-errors.md).
Canonical spec: [`docs/canonical-v1.md`](canonical-v1.md).

---

## A. Happy path and live production evidence

### A1. Active v3 production attestations (wallet-submitted, live dApp)

Six confirmed attestations were submitted from the production dApp across
**six distinct wallets**. Every record was verified on Horizon before
persistence, stores the exact canonical report payload off-chain
(`meta.canonical_payload`), and has `prev_hash: null` (first attested version
for each report).

| Report | Title | Attested (UTC) | Wallet | Digest prefix | Ledger | Transaction |
| --- | --- | --- | --- | --- | --- | --- |
| `17` | TestReport1 | 2026-12-15 12:02:56 | `GDJ24SBS...WGQL22` | `d7600006...` | 6262504 | [`3e302409...91801`](https://stellar.expert/explorer/testnet/tx/3e302409a4a5200ed49500b615559c1a9371912d1f59f5e9a9a4b1bdf7591801) |
| `18` | Baranggay Assessment | 2026-12-15 13:47:29 | `GACAKAKF...I35TW5` | `58852b13...` | 6263758 | [`575b271a...e01db7`](https://stellar.expert/explorer/testnet/tx/575b271a138a63360b11e7e23cf8647a6a5eb568bb9440a2e2a0b17521e01db7) |
| `19` | QC HEAT | 2026-12-15 23:31:36 | `GDXGB62X...TIUQ3J` | `957658ac...` | 6270768 | [`4937e342...6e4637`](https://stellar.expert/explorer/testnet/tx/4937e34205d75ebaab52d60b2143c2183dc1ea709e2fce4b4d0e96158a6e4637) |
| `20` | Assessment Test INIT.AI | 2026-12-16 05:16:41 | `GAIQ4GYJ...KTQIJK` | `4fafa0e7...` | 6274907 | [`f29708c3...ec2084d`](https://stellar.expert/explorer/testnet/tx/f29708c31753aada662f401a8af214046ce2549cf37c681ec29cddf47ec2084d) |
| `21` | System (Testing) | 2026-12-16 11:15:33 | `GDPYC34K...77E4HZ` | `00f3fa09...` | 6279215 | [`d314bbdb...aa2e93`](https://stellar.expert/explorer/testnet/tx/d314bbdb760725875936dc0dbc1479bef1c3bcd032c48ac27324240de8aa2e93) |
| `22` | Q3 Urban Heat Assessment | 2026-12-17 00:23:01 | `GC4L7RVG...4KZ4XR` | `1779da39...` | 6288665 | [`4fcb2957...2fd532`](https://stellar.expert/explorer/testnet/tx/4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532) |

**Observed result:**

- `GET https://api.initai.site/api/reports?network=testnet` → **200**, `15`
  reports; `6` confirmed active-v3 attestations across `6` distinct wallets
  (reports `#17`–`#22`), all `status: confirmed`, `source: web`,
  `verified_via: horizon`, `prev_hash: null`.
- `GET /api/reports/22/attestation?network=testnet` → **200**, contract
  `CCAV…NRX3`, digest `1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b`,
  transaction `4fcb2957…2fd532`, ledger `6288665`, canonical payload stored.
- Soroban RPC simulated read of `total_attestations` on the active v3
  contract → **9** (`3` smoke-test attestations + `6` production attestations
  from reports `#17`–`#22`).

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
| `total_attestations` read | **9** (`3` smoke + `6` production) | Soroban RPC read |

---

## B. Failure and recovery matrix

Rows marked **automated** have unit/contract/backend test coverage in the
repository. Rows marked **live** were reproduced against production/Testnet as
noted. A live wallet-prompt capture for rejected-signature and other
operator-driven states remains part of the manual walkthrough video.

| # | Failure | How it is surfaced | Expected UI / code | Evidence |
| --- | --- | --- | --- | --- |
| B1 | Duplicate digest (same report version) | UI pre-check blocks re-attestation of an existing proof; contract rejects a replay; simulation error text maps to duplicate when present | `DUPLICATE_HASH`; existing proof/tx link shown; no new transaction signed | Contract test `duplicate_hash_is_rejected`; `test_simulate_duplicate_maps_code`; `VerifyReportModal.tsx` `isAlreadyVerified`; **live:** simulating already-attested report #22 rejected on v3 (RPC `HostError: Error(WasmVm, InvalidAction)`, backend proxy `CONTRACT_ERROR` fallback, nothing signed) |
| B2 | Unknown `prev_hash` | Contract panic / simulation error classifier | `UNKNOWN_PREV`; "attest the previous version first" | Contract test `attest_revision_fails_when_prev_unknown`; backend `test_simulate_unknown_prev_maps_code`; `tests/stellarErrors.test.ts` |
| B3 | `prev_hash` from another report | Contract panic / simulation error classifier | `REPORT_MISMATCH`; revisions must stay within the same report | Contract test `attest_revision_fails_when_prev_report_mismatch`; backend `test_simulate_report_mismatch_maps_code`; `tests/stellarErrors.test.ts` |
| B4 | Report edited after signing, before backend persistence | Backend recomputes authoritative hash from stored row and compares with claim | HTTP 409 hash mismatch; nothing persisted | `backend/tests/test_attestation_api.py` |
| B5 | Report edited after attestation | New digest differs from proof; stale-proof banner and `/verify` current-content check | Proof recorded but "no longer matches current content"; changed-field diff when snapshot exists; revision flow offered | `tests/proof.test.ts`, `tests/reportDiff.test.ts`; `docs/week-3/README.md` |
| B6 | Signature declined in wallet | Client wallet error normalization → `USER_DECLINED` | "The signature request was declined in your wallet."; nothing submitted; editable report; pending record cleared | `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts`; **live prompt capture pending manual video** |
| B7 | Missing or locked wallet | Wallet connection error → `WALLET_UNAVAILABLE` | "Open or unlock your Stellar wallet in this browser, connect it…" | `normalizeWalletError`; `tests/stellarErrors.test.ts`; flow test for missing wallet |
| B8 | Wrong network | Client pre-sign network check / wallet mismatch message | `WRONG_NETWORK`; switch wallet to Stellar Testnet | `assertNetworkSelected`; `tests/stellarErrors.test.ts` |
| B9 | Unfunded account or insufficient XLM | RPC `getAccount` 404 or fee/balance error → `INSUFFICIENT_BALANCE` | Friendbot guidance on Testnet; top-up guidance on Mainnet | `prepareSignedAttestation`; `tests/stellarErrors.test.ts` (Testnet vs Mainnet copy) |
| B10 | Expired transaction time bounds | `submitSignedAttestation` catches thrown time-bound RPC errors and `errorResult.result.type === 'txTooLate'`; classifier maps to `TX_EXPIRED` | "time bounds expired… Nothing was recorded — try again to build and sign a fresh transaction."; no "may still confirm" pending record | `isExpiredTimeBoundsError` in `src/services/stellar/errors.ts`; `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts`; **live hold-past-expiry capture pending manual video** |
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
| Frontend tests | `npm test` | **79 passed** (13 files), including `tests/stellarErrors.test.ts` and `tests/attestationFlow.test.ts` with explicit `TX_EXPIRED` coverage |
| Frontend build | `npm run build` | passed (`tsc -b && vite build`) |
| Backend tests | `cd backend && py -m pytest tests -q` | **118 passed** (tracked suite) |
| Contract tests | `cargo test --manifest-path contracts/soroban/Cargo.toml` | **15 tests** in `contracts/soroban/src/test.rs`; last recorded local run 15/15 and contract verification CI green on the v3 deployment. The contract source is unchanged. |

Historical deploy troubleshooting from the 2026-09-14 rollout (Vercel
`services` vs `experimentalServices` routing) is retained in git history; the
production API currently serves the active v3 contract and the endpoints
verified above.

---

## D. Remaining manual evidence

1. **Wallet-flow demo video (not yet recorded).** Record a 3–5 minute
   walkthrough on the live dashboard showing:
   - wallet connect and network check;
   - review modal showing digest, report reference, contract, wallet, fee, and
     `prev_hash` (if any);
   - wallet signature approval;
   - submission, Testnet confirmation, and on-chain `verify(hash)` readback;
   - public `/verify` lookup of the confirmed proof;
   - at least one rejected signature (`USER_DECLINED`);
   - if time allows, one additional recovery state such as duplicate,
     expired-time-bounds, or confirmation timeout.
   Publish the recording and link it here, in the root README, and in the
   Week 3 evidence index.

All other Week 1–3 items are implemented and evidenced above; no additional
product-code work is known to be required for submission.
