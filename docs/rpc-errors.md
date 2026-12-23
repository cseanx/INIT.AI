# Simulation Results and RPC Error-State Handling (Weeks 2–3)

**Status:** complete.

**Network:** Stellar Testnet

**Contract:** `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`

**API:** `https://api.initai.site`

---

## 1. Purpose and implementation files

This document records how INIT.AI simulates `SpatialAttestationRegistry.attest`
before asking a wallet to sign, and how each expected failure is mapped to a
stable code and a user-facing message.

Implementations:

- Client: `src/services/stellar/attestation.ts`
  (`prepareSignedAttestation`, `submitSignedAttestation`,
  `waitForConfirmation`)
- Client failure classifier: `src/services/stellar/errors.ts`
  (`classifyAttestationError`, `isExpiredTimeBoundsError`)
- Client wallet errors: `src/services/stellar/wallet.ts`
  (`normalizeWalletError`)
- Backend simulation proxy: `backend/app/services/stellar_simulate.py`
  (`simulate_transaction`, `StellarRpcError`,
  `_classify_simulation_error`)
- Backend post-confirmation check: `backend/app/services/stellar_verify.py`
- Backend routes: `backend/app/api/stellar.py`, `backend/app/api/reports.py`
- Contract panics: `contracts/soroban/src/lib.rs`

---

## 2. Simulation flow

```text
Frontend
  1. GET /api/reports/{id}/xdr-prepare
     → { hash, prevHash, contractId, args } (server-authoritative)
  2. Build the unsigned XDR:
     contract.call("attest", submitter, hash, report_id, prev_hash)
  3. server.prepareTransaction(tx) — Soroban RPC simulation
     → fills footprint and resource limits
  4. User reviews the digest and metadata, then signs in the wallet.
  5. server.sendTransaction(signedXdr) → poll getTransaction until confirmation
  6. verify(hash) readback from the contract → success panel

Backend (optional pre-flight and post-confirmation)
  7. POST /api/stellar/simulate { xdr } → { ok, code, message }
  8. POST /api/reports/{id}/attestation
     → Horizon check: tx exists, succeeded, invokes this contract's attest
       with the claimed wallet, hash, report reference, and prev_hash
```

The backend never builds a full signed transaction and never holds a private
key. `xdr-prepare` returns authoritative parameters; the client assembles the
envelope and the user's wallet signs it.

---

## 3. Structured codes

`POST /api/stellar/simulate` returns:

```json
{ "ok": true, "code": "OK", "message": "...", "data": { "...": "..." } }
```

The `code` value is stable for UI mapping and tests.

| Code | Meaning | HTTP | User-facing message |
|---|---|---|---|
| `OK` | Simulation succeeded. | 200 | The transaction is ready to sign. |
| `DUPLICATE_HASH` | The contract already has this digest. | 200, `ok:false` | This report version is already verified. Edit the report to create a new version. |
| `UNKNOWN_PREV` | `prev_hash` references an unknown attestation. | 200, `ok:false` | Attest the previous version first, then retry this revision. |
| `REPORT_MISMATCH` | `prev_hash` belongs to a different report. | 200, `ok:false` | Revisions must link within the same report. |
| `CONTRACT_ERROR` | Any other contract or simulation failure. | 200, `ok:false` | The transaction could not be simulated; try again shortly. |
| `INVALID_XDR` | Missing or malformed transaction envelope. | 422 | The transaction XDR is missing or malformed. |
| `RPC_UNREACHABLE` | Connection error reaching Soroban RPC. | 502 | Could not reach Stellar Testnet; check the connection and retry. |
| `RPC_HTTP_ERROR` | Non-2xx response or invalid JSON from RPC. | 502 | Stellar RPC returned an HTTP or payload error. |
| `TIMEOUT` | The RPC connection timed out. | 502 | Stellar RPC timed out; retry shortly. |

`UNKNOWN` remains a reserved fallback name. Transport timeouts are emitted as
`TIMEOUT`; unclassified contract failures fall back to `CONTRACT_ERROR`.

Client-side attestation failure codes use the same user-facing vocabulary:

- `USER_DECLINED` — signature declined;
- `WALLET_UNAVAILABLE` — wallet not installed, locked, or unavailable;
- `WRONG_NETWORK` — wrong Stellar network;
- `INSUFFICIENT_BALANCE` — insufficient Testnet XLM / unfunded account;
- `CONFIRMATION_TIMEOUT` — submitted transaction not observed confirmed in time;
- `TX_EXPIRED` — signed transaction's time bounds elapsed before acceptance;
- `DUPLICATE_HASH`, `UNKNOWN_PREV`, `REPORT_MISMATCH` — contract linkage errors;
- `SIMULATION_FAILED`, `TX_REJECTED`, `RPC_UNREACHABLE`, `INVALID_INPUT`,
  `UNKNOWN` — remaining mapped states.

`TX_EXPIRED` is intentionally separate from `CONFIRMATION_TIMEOUT`: an expired
transaction was never accepted into a ledger, while a timeout carries the
transaction hash and must preserve the "may still confirm" recovery path.

---

## 4. Full failure matrix

| Failure | Where it is caught | Result | Evidence |
|---|---|---|---|
| Duplicate digest | UI pre-check, simulation error text, contract | `DUPLICATE_HASH` when the proof is already recorded or duplicate text is returned; contract rejects replay; UI blocks existing proofs before signing | Contract test `duplicate_hash_is_rejected`; `test_simulate_duplicate_maps_code`; `VerifyReportModal.tsx` `isAlreadyVerified`; **live v3 simulation of report #22** returns a wasm VM trap (`CONTRACT_ERROR` fallback) for an already-attested digest, nothing signed |
| Unknown `prev_hash` | Simulation or contract | `UNKNOWN_PREV`; contract panics `prev_hash references unknown attestation` | Contract test `attest_revision_fails_when_prev_unknown`; `test_simulate_unknown_prev_maps_code` |
| `prev_hash` from another report | Simulation or contract | `REPORT_MISMATCH`; contract panics `prev_hash must reference same report_id` | Contract test `attest_revision_fails_when_prev_report_mismatch`; `test_simulate_report_mismatch_maps_code` |
| Fabricated transaction hash | Backend Horizon verification | HTTP 422 before storage | `backend/tests/test_attestation_api.py`, `test_stellar_verify.py` |
| Report edited after signing | Backend hash comparison | HTTP 409 hash mismatch | `backend/tests/test_attestation_api.py` |
| Report edited after attestation | Digest recomputation + stored snapshot diff | Stale-proof banner, changed fields, `/verify` current-content mismatch; revisions link by `prev_hash` | `tests/proof.test.ts`, `tests/reportDiff.test.ts` |
| User declines signature | Client wallet normalization → classifier | `USER_DECLINED`; friendly declined state; nothing submitted; pending record cleared | `wallet.ts` `normalizeWalletError`; `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts` |
| Missing or locked wallet | Client wallet → classifier | `WALLET_UNAVAILABLE`; connect-wallet guidance | `wallet.ts`; `tests/stellarErrors.test.ts`; flow test |
| Wrong network | Client pre-sign check | `WRONG_NETWORK`; network-mismatch message | `wallet.ts` `assertNetworkSelected`; `tests/stellarErrors.test.ts` |
| Unfunded account | RPC `getAccount` 404 | Friendbot guidance (Testnet) | `attestation.ts` |
| Insufficient XLM | Client wallet / RPC fee path | `INSUFFICIENT_BALANCE` guidance (Testnet vs Mainnet) | `wallet.ts`; `tests/stellarErrors.test.ts` |
| Expired time bounds | Client submit (`sendTransaction` catch + `errorResult.result.type === 'txTooLate'`) → classifier | `TX_EXPIRED`; nothing recorded; retry with a fresh transaction; no pending timeout state | `isExpiredTimeBoundsError` / `submittedMayConfirm: false` in `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts` |
| RPC unreachable | Client submit or backend proxy | `RPC_UNREACHABLE`, HTTP 502 | `stellar_simulate.py`; `test_simulate_rpc_unreachable_502`; `tests/stellarErrors.test.ts` |
| RPC HTTP error | Backend proxy | `RPC_HTTP_ERROR`, HTTP 502 | `test_simulate_rpc_http_error_502` |
| RPC timeout | Backend proxy | `TIMEOUT`, HTTP 502 | `stellar_simulate.py`; `test_simulate_timeout_502` |
| Invalid or oversized XDR | Backend validation | `INVALID_XDR`, HTTP 422 | `test_simulate_invalid_base64_422`; `test_simulate_oversized_xdr_422`; `test_simulate_invalid_xdr_422` |
| Confirmation timeout | Client poll deadline | `CONFIRMATION_TIMEOUT`; carries tx hash; "may still confirm"; recovery pending record | `attestation.ts` `waitForConfirmation`; `tests/attestationFlow.test.ts`; `tests/pending.test.ts`; `tests/pendingRecovery.test.ts` |
| Transaction failed on-chain | Confirmation poll / submit | `TX_REJECTED`; no success claim | `attestation.ts`; `tests/stellarErrors.test.ts`; `tests/attestationFlow.test.ts` |
| Horizon lag after confirmation | Backend retry | Transient verification retry | `stellar_verify.py` |

---

## 5. Simulation results (verified)

### Unit tests

`backend/tests/test_stellar_simulate.py` contains fourteen tests, all passing:

- `test_rpc_post_sends_user_agent`
- `test_rpc_post_timeout_is_classified`
- `test_simulate_ok`
- `test_simulate_duplicate_maps_code`
- `test_simulate_unknown_prev_maps_code`
- `test_simulate_report_mismatch_maps_code`
- `test_simulate_contract_error_fallback`
- `test_simulate_rpc_http_error_502`
- `test_simulate_rpc_unreachable_502`
- `test_simulate_timeout_502`
- `test_simulate_invalid_xdr_422`
- `test_simulate_invalid_base64_422`
- `test_simulate_oversized_xdr_422`
- `test_geojson_hash_endpoint`

Frontend coverage in `tests/stellarErrors.test.ts` and
`tests/attestationFlow.test.ts` includes explicit `TX_EXPIRED` classification
and verifies that it does not keep a pending "may still confirm" record.

Run from `backend/`:

```bash
python -m pytest tests/test_stellar_simulate.py -q   # 14 passed
```

The complete tracked backend suite is **181 passed**. The
frontend suite is **108 passed** across 17 files.

### Live Testnet

A simulated read of `total_attestations` on the active v3 contract returns
**13**. The production API exposes **9 confirmed active-v3 production wallet
attestations** across **8 distinct wallets** (reports `#16`–`#23` and `#25`),
in addition to the documented v3 smoke-test and historical on-chain records.
The prior contract's historical receipts remain documented in the README; the
contract read is authoritative.

```bash
# Read total_attestations through Soroban RPC simulateTransaction (no keys)
# → 13

curl "https://api.initai.site/api/reports/22/xdr-prepare?network=testnet"
# → 200 {"reportId":"22","hash":"1779da39…ba142b","prevHash":null,
#        "contractId":"CCAV…NRX3","network":"testnet","function":"attest",…}

curl -X POST https://api.initai.site/api/stellar/geojson-hash \
  -H "Content-Type: application/json" \
  -d '{"geojson":{"type":"FeatureCollection","features":[]}}'
# → 200 {"canonicalJson":"{\"features\":[],\"type\":\"FeatureCollection\"}",
#        "hash":"ad37fe6278e0c7caf3b77c1c5068a56e18a6c87b78ed5a840ee22a0f961ea7a8"}

npm run smoke:week2            # report 13
# → direct Soroban RPC simulation succeeded; backend simulate returned
#   {"ok":true,"code":"OK","message":"Simulation succeeded — the transaction is ready to sign."}
```

The production smoke snapshot is preserved in
`docs/week-2/simulation-result.json`.

---

## 6. Reviewer checklist

1. Run `python -m pytest tests/test_stellar_simulate.py -q` and confirm 14 passes.
2. Run the full backend suite and confirm 177 passes.
3. Run `npm test` and confirm 108 passes across 17 files.
4. Confirm the current contract ID on Stellar Expert and that
   `total_attestations` returns `13`; run `npm run validate:week4` for the
   live validation snapshot.
5. Open the dApp and inspect the "Verify on Stellar" review/failure states;
   open `/verify` for independent public verification.
6. Compare the failure copy in the UI with the codes above and the matrices in
   [`docs/qa-checklist.md`](qa-checklist.md).

---

## 7. Related files

- `docs/canonical-v1.md` — hashing specification and deterministic vectors
- `docs/qa-checklist.md` — E2E live results and failure-path evidence
- `docs/lgu-quickstart.md` — plain-language guide for LGU users
- `backend/app/services/stellar_simulate.py` — simulation proxy
- `backend/app/services/stellar_verify.py` — Horizon verification
- `backend/app/api/stellar.py` — public simulation and GeoJSON routes
- `backend/app/api/reports.py` — XDR preparation and attestation persistence
- `backend/tests/test_stellar_simulate.py` — simulation tests
- `src/services/stellar/attestation.ts` — client transaction driver
- `src/services/stellar/errors.ts` — structured failure classifier
- `src/services/stellar/wallet.ts` — wallet error normalization
- `tests/stellarErrors.test.ts`, `tests/attestationFlow.test.ts` — client failure tests
