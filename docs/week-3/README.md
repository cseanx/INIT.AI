# Week 3 — Wallet verification, revision integrity, and public proof verification

Submission evidence index for the INIT.AI Stellar Instawards Week 3 review.

| Item | Value |
|---|---|
| Weekly branch | `week-3/wallet-verification-ui` |
| Pull request | [#7 — feat(week-3): wallet verification flow, revision integrity, and public proof verification](https://github.com/cseanx/INIT.AI/pull/7) — merged 15 December 2026 |
| PR final state | Merge commit `d8da063` · final head `f17c786` · 18 commits · 49 files · +7,311 / −885 |
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet (default) · Mainnet-capable behind explicit opt-in |
| Evidence cut-off | 15 December 2026 |
| Proof of Shipping | [PDF](INIT-AI-Week-3-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html) |

## Required weekly submission items

| Item | Where it is recorded |
|---|---|
| GitHub PR / weekly branch with commits | PR #7 — merged 15 December 2026 as merge commit `d8da063` (final head `f17c786`); feature commits listed below |
| Screenshots | `docs/week-3/assets/public-verify.jpg` (desktop `/verify` against the live Testnet contract), `public-verify-mobile.jpg` (390×844 mobile view), `pr-checks.png` (PR #7 header) — embedded in the Proof of Shipping PDF |
| Documentation / demo evidence | [Week 3 Proof of Shipping PDF](INIT-AI-Week-3-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html) · this README · `docs/rpc-errors.md`, `docs/canonical-v1.md`, `docs/qa-checklist.md`, `docs/lgu-quickstart.md` |
| X weekly ship post | Published 16 December 2026, 3:14 PM PHT — [post](https://x.com/initaiproject/status/2133098390527385614) |
| Unified wallet flow | `src/hooks/useAttestationPreparation.ts`, `src/hooks/useStellarAttestation.ts`, `src/components/reports/VerifyReportModal.tsx`, `src/components/reports/StellarVerifyPanel.tsx` |
| Structured failure states | `src/services/stellar/errors.ts`, `tests/stellarErrors.test.ts` |
| Revision timeline + integrity check | `src/components/reports/RevisionTimeline.tsx`, `src/services/stellar/proof.ts`, `tests/proof.test.ts` |
| Public proof verifier | `/verify?hash=<64-hex>&network=testnet` or `/verify?tx=<tx-hash>&network=testnet` (`src/pages/PublicVerify.tsx`) |
| Pending attestation recovery | `src/services/stellar/pending.ts`, `pendingRecovery.ts`, `src/hooks/usePendingAttestation.ts`, `PendingAttestationNotice.tsx`, `PendingAttestationsCard.tsx` |
| Transactions filters + live refresh | `src/pages/Transactions.tsx`, `src/services/stellar/events.ts` |
| Proof receipts + tx lookup | `src/services/stellar/receipt.ts`, `GET /api/stellar/attestation/tx/{tx_hash}` |
| Flow state-machine tests | `src/services/stellar/flow.ts`, `tests/attestationFlow.test.ts` |
| Field-level change diff | `backend/app/api/reports.py` (off-chain snapshot), `src/services/stellar/proof.ts`, `StellarVerifyPanel.tsx` |
| Accessibility + mobile pass | Live phase status, alert/status roles, focus/touch targets, mobile capture `docs/week-3/assets/public-verify-mobile.jpg` |
| Developer adoption snapshot | `GET /api/transactions/overview` `adoption` field, `DeveloperAdoptionCard.tsx`, `src/utils/adoption.ts` |

## Week 3 features

### 1. One wallet attestation flow for every surface

The Reports modal and the report-detail panel now share one preparation hook
(`useAttestationPreparation`) and one signing state machine
(`useStellarAttestation`).

- `GET /api/reports/{id}/xdr-prepare` is the single source for the
  server-authoritative `hash`, `prevHash`, and `contractId`.
- Revisions started from the report-detail panel now send and persist
  `prevHash`; both surfaces create the same on-chain revision link.
- Phases are explicit and consistent: `connecting → preparing → signing →
  submitting → confirming → verifying → verified | failed`.
- A pending attempt row is created before signing and closed with a stable
  error code on failure.
- Success is shown only after confirmation plus `verify(hash)` readback, or
  with an explicit "readback unavailable" disclosure. Off-chain mirror failures
  surface as a warning, never as an unverified transaction.
- Copy is wallet-agnostic for the StellarWalletsKit wallet set (Freighter,
  Albedo, xBull, Rabet, LOBSTR, Hana).

### 2. Truthful, actionable failure states

`src/services/stellar/errors.ts` maps wallet, simulation, RPC, and on-chain
failures to stable codes plus recovery guidance:

| Code | Meaning |
|---|---|
| `USER_DECLINED` | Signature rejected in the wallet; nothing submitted |
| `WALLET_UNAVAILABLE` | Wallet missing, locked, or unreachable |
| `WRONG_NETWORK` | Wallet is on a different Stellar network |
| `INSUFFICIENT_BALANCE` | Account unfunded / insufficient XLM (Testnet vs Mainnet guidance) |
| `DUPLICATE_HASH` | Contract already holds this report digest |
| `UNKNOWN_PREV` | Revision points to a version not yet attested |
| `REPORT_MISMATCH` | Revision points to a different report's proof |
| `CONFIRMATION_TIMEOUT` | Transaction submitted but confirmation not observed in time |
| `TX_EXPIRED` | Signed transaction's time bounds elapsed before network acceptance; nothing recorded — retry fresh |
| `RPC_UNREACHABLE` | Could not reach Soroban RPC |
| `SIMULATION_FAILED` | Unsigned invocation failed simulation before signing |
| `TX_REJECTED` | Network/ledger rejected the transaction |
| `INVALID_INPUT` | Malformed digest or missing preparation data |
| `UNKNOWN` | Fallback with safe guidance |

A confirmation timeout carries the transaction hash. The modal switches to
**Confirmation pending** (never "nothing was written"), links to Stellar
Expert, and offers **Re-check confirmation** — a `verify(hash)` readback with
no new signature. Only failures where no transaction reached the network say
nothing was written.

### 3. Revision timeline and proof integrity

- `RevisionTimeline` lists every confirmed version oldest → newest with
  revision number, active/previous content badge, link status
  (`First version`, `Linked to previous`, `No prev_hash`, `Unknown prev_hash`),
  digest, wallet, timestamp, and Stellar Expert links.
- Editing an attested report triggers a fresh digest fetch and an
  **Edited since the last attestation** banner that names the previous proof
  and explains that the next attestation becomes the next revision.
- The verified view cross-checks INIT.AI's stored record against the contract
  readback (`digest`, `submitter`, `report_ref`, `prev_hash`). Mismatches are
  shown explicitly instead of claiming the stored record matches.

### 4. Public proof verifier (`/verify`)

A public, no-login page that combines INIT.AI's public lookup
(`GET /api/stellar/attestation/{hash}`) with an independent Soroban
`verify(hash)` read.

- Accepts a 64-character SHA-256 digest **or** a Stellar transaction hash
  (`/verify?tx=…`) and network (`testnet` default).
- Reads the contract recorded in the lookup (so legacy proofs on superseded
  deployments are still checked against the contract that actually holds them).
- Shows proof status, ledger/time, wallet, transaction, contract, previous
  digest (linkable), and whether the report's current content still matches.
- Clearly separates three outcomes: contract verified, stored record differs
  from chain, and contract readback unavailable / proof missing on-chain.
- Includes a copyable proof link (`/verify?hash=…&network=…`), a downloadable
  JSON proof receipt, and the trust-boundary disclosure (existence and time,
  not scientific accuracy or LGU authorization).
- Reached from the Login footer and from the verified report panel's
  **Open public verifier** link.

### 5. Pending attestation recovery

A small, non-sensitive browser record (`initai_pending_attestation_v1:*`) is
saved before signing and updated with the transaction hash as soon as the
network accepts it. It never contains keys or report content.

- A refresh, closed tab, or confirmation timeout no longer loses the recovery
  path: the report panel, Reports modal, and Transactions page show an
  **Attestation awaiting confirmation** banner/card with a Stellar Expert link.
- **Re-check confirmation** runs `verify(hash)` and, when the proof exists,
  saves the off-chain mirror record and clears the pending entry — no new
  wallet signature.
- Records expire after 24 hours and can be dismissed manually.
- If confirmation succeeded but the off-chain mirror save failed, the pending
  record is deliberately kept so the user can retry saving it.

### 6. Transactions filters, details, and live refresh

- Search across wallet, report title/id, transaction hash, report digest,
  error code/message, and account owner.
- Server-backed status filter (`Confirmed`, `Pending`, `Failed`) and network
  filter (`Testnet`, `Mainnet`), plus Clear filters.
- Expandable **Details** row with report digest, previous digest, contract,
  ledger/fee, submitted/confirmed timestamps, source, and error details.
- Automatic refresh when an attestation attempt, failure, recovery, or wallet
  sync changes activity, and when the mounted page becomes visible again.

### 7. Proof receipts and transaction-hash lookup

- **Download proof receipt** produces a portable `initai-proof-receipt/v1`
  JSON file from both the verified report panel and `/verify`: digest, previous
  digest, transaction hash, wallet, contract, ledger/time, content-match status,
  integrity result, Stellar Expert links, public verify paths, and the
  trust-boundary statement.
- `GET /api/stellar/attestation/tx/{tx_hash}?network=testnet` resolves a
  transaction hash to its digest. It uses INIT.AI's mirror record first and
  falls back to Horizon, decoding the confirmed `attest` invocation parameters
  (contract, wallet, digest, report reference, optional `prev_hash`) so an
  auditor with only a tx hash can verify a chain-only proof.
- Public `/verify` has a **By report digest / By transaction hash** toggle;
  `?tx=` links resolve to the digest and continue through the normal contract
  readback.

### 8. Flow state-machine test coverage

- `src/services/stellar/flow.ts` contains the pure reducer
  (`attestationFlowReducer`, in-flight phase helper, recovery-worthy failure
  helper) and dependency-injected flow runners (`runAttestationFlow`,
  `runRecheckFlow`).
- `useStellarAttestation` is now a thin React binding over that module.
- `tests/attestationFlow.test.ts` mocks API/wallet/chain/storage dependencies
  and covers happy revision flow, wallet connect, missing wallet, declined
  signature, duplicate digest, confirmation timeout + pending record,
  mirror-save warning, unavailable readback, and recheck recovery.

### 9. Field-level “what changed since attestation”

- `POST /api/reports/{id}/attestation` now stores the exact attested canonical
  report payload snapshot off-chain in `ReportAttestation.meta["canonical_payload"]`
  (no new migration; raw report content still never goes on-chain).
- `diffCanonicalPayloads` compares the latest attested snapshot against the
  current `xdr-prepare` canonical payload and reports changed fields with
  human-readable labels plus **Attested → Now** previews.
- The stale-proof banner lists changed fields (e.g. `Recommendations`,
  `Average surface temperature`, `Areas`) and keeps the digest mismatch as the
  source of truth. Older attestations without a stored snapshot degrade
  gracefully with “Field-level changes are unavailable for this earlier proof”.
- Legacy/current snapshots are read defensively (`canonical_payload` /
  `canonicalPayload`); malformed snapshots never break the panel.

### 10. Accessibility and mobile pass

- Verification modal: live `role="status"` phase announcements, `aria-busy`,
  `aria-current="step"` progress, `role="alert"` failures, 44px minimum action
  buttons with visible `focus-visible` outlines, wrapping action rows, and
  animated icons hidden from assistive tech.
- `/verify`: helper/error copy connected with `aria-describedby`, error
  `role="alert"`, `aria-busy` on the live results region, larger network/mode
  toggle and action touch targets, and a mobile 390×844 capture
  (`docs/week-3/assets/public-verify-mobile.jpg`).
- Transactions + recovery cards: labelled search/filters, keyboard-scrollable
  table region, `aria-expanded` details toggles with descriptive labels,
  status/alert roles, and larger touch targets across toolbar, recovery, and
  filter controls.
- Report panel: live in-flight phase chip (`role="status"`), `aria-busy` on
  the attestation section, and announcement-ready recovery banners.

### 11. Developer adoption snapshot

- `GET /api/transactions/overview` returns an `adoption` snapshot **only** for
  developer accounts (`canViewAll: true`); regular users receive `null`.
- Counts global confirmed `report_attestation` transactions on Stellar Testnet
  (independent of scope/filters) against the sprint targets: **≥ 3 confirmed
  Testnet attestations across ≥ 2 unique signing wallets**.
- Developer-only `DeveloperAdoptionCard` on Transactions shows both progress
  bars, target-met badges, overall target status, and latest confirmed time;
  Mainnet confirmations are explicitly excluded.
- New backend tests cover developer-only visibility, scope/filter independence,
  Testnet-only counting, unique wallets, and target-met flags.

## Week 3 commits

| Commit | What it adds |
|---|---|
| `47aae62` `feat(stellar): unify wallet attestation flow and failure states` | Shared preparation + signing flow, revision-safe `prevHash`, structured failure mapping, truthful timeout handling + re-check, error tests |
| `eb3d0dc` `feat(reports): add revision timeline and proof integrity checks` | Proof summary/timeline/integrity helpers, timeline component, stale-content banner, DB-vs-chain cross-check, proof tests |
| `a6c730a` `feat(verify): add public proof verification page` | Public `/verify` page, login footer link, verified-panel public verifier link, public lookup API binding |
| `f1d5831` + `0d1d647` `docs(week-3)` | Evidence index, `.gitignore` allowance for `docs/week-3/`, live public verifier capture, PR link |
| `4648f0d` `Merge branch 'main'` | Syncs the SEP-53 signed-message wallet-link fix from `main` into this branch |
| `a791dcb` `feat(stellar): persist and recover pending attestations` | Browser-local pending record, recovery service + hooks, report/modal banners, Transactions recovery card, pending tests |
| `40d257c` `feat(transactions): add filters, row details, and live refresh` | Search, status/network filters, expandable details, activity/page-visible refresh events |
| `8d11e4e` `feat(verify): add proof receipts and transaction-hash lookup` | JSON proof receipts, public tx-hash lookup endpoint + Horizon resolver, `/verify?tx=` flow, receipt/lookup tests |
| `37b96c7` `test(stellar): extract attestation flow state machine and cover paths` | Pure flow reducer + dependency-injected runners, hook refactor, mocked flow tests |
| `8d73640` `test(stellar): cover pending attestation recovery paths` | Recovery-service tests for saved, still-pending, missing tx hash, RPC failure, and persist failure cases |
| `b46c61a` `docs(week-3): record recovery, transaction, receipt, and flow-test features` | Evidence index, capture refresh, recovery/transaction/receipt/flow-test notes, updated counts |
| `39520e1` `Merge remote-tracking branch 'origin/main'` | Syncs current `main` (including direct-to-main wallet-link polish) into the PR branch |
| `14de280` `feat(reports): show field-level changes since the last attestation` | Off-chain canonical snapshot in attestation meta, snapshot diff helper + labels, stale-banner changed-field list, backend + frontend diff tests |
| `7b6cf98` `feat(ui): improve accessibility and mobile behavior of verification surfaces` | Live phase status, alert/status roles, focus-visible outlines, touch targets, keyboard-scroll table region, mobile `/verify` capture |
| `d846bdd` `feat(transactions): add developer Testnet adoption snapshot` | Developer-only adoption API field + card with target progress bars, backend tests, frontend helper tests |
| `4e2f588` `docs(week-3): record field-level diff, a11y pass, and adoption snapshot` | Feature docs snapshot: field-level diff, a11y/mobile, adoption snapshot, counts, mobile capture |
| `f17c786` `docs(week-3): add Proof of Shipping PDF and HTML source` | 7-page PDF proof, HTML source, PR header capture, README evidence links; final PR #7 head |
| `d8da063` `Merge pull request #7` | PR #7 merged into `main` on 15 December 2026 (18 commits, 49 files, +7,311 / −885) |
| `2303421` `docs(week-3): link published X ship post in evidence and PDF` | Post-merge evidence refresh with live X post link and timestamp |
| Final evidence refresh | Merge-status corrections across README and Proof of Shipping HTML/PDF; regenerated on `main` |

## Evidence and checks

| Check | Result |
|---|---|
| Frontend tests | `npm test` → **79 passed** (13 files) |
| Frontend build | `npm run build` → passed (TypeScript + Vite) |
| Backend regression | `cd backend && py -m pytest tests -q` → **118 passed** (tracked branch suite) |
| Production wallet attestations (live) | **6 confirmed** active-v3 attestations across **6 distinct wallets** (reports `#17`–`#22`, ledgers `6262504`–`6288665`; all `source: web`, Horizon-verified, canonical snapshot stored). Exceeds the adoption target (`>= 3` attestations across `>= 2` wallets). Receipts are in the [root README](../../README.md#transaction-receipts). |
| On-chain total (active v3) | `total_attestations` → **9** (`3` v3 smoke-test attestations + `6` production wallet attestations) |
| Expired time bounds | Explicit `TX_EXPIRED` mapping in `src/services/stellar/errors.ts` + `attestation.ts` (`txTooLate` / expired time-bounds RPC errors); `tests/stellarErrors.test.ts` and `tests/attestationFlow.test.ts` verify no pending "may still confirm" record |
| Live public verifier (production [www.initai.site/verify](https://www.initai.site/verify?hash=923ab672b27d2dbd805a233f25c2e3cc46e4ee9e3ad6ff46b23c294d133507a4&network=testnet) + Stellar Testnet) | Attested report #7 digest `923ab672…507a4` → **Proof verified on Stellar Testnet**, ledger `4309716`, stored record matches on-chain fields, current content matches |
| Chain-only path | Digest `bbbb…bbbb` (v3 contract smoke attestation, not in the API mirror) → verified with contract-only fields and an explicit "no mirror record" notice |
| Tx-hash lookup (production + local resolver test) | Production `api.initai.site/api/stellar/attestation/tx/431266e6…89?network=testnet` → **200**, `source: mirror`. Local Horizon resolver test → `source: horizon`, resolved digest `923ab672…507a4`, contract `CBQSI2…BUBXF`, wallet `GBBU32EB…FAHY`, ledger `4309716`; `/verify?tx=431266…` resolved and displayed the contract-verified proof |
| Mobile `/verify` check | 390×844 viewport loaded and verified the report #7 proof; capture at `docs/week-3/assets/public-verify-mobile.jpg` |
| Proof of Shipping | `docs/week-3/INIT-AI-Week-3-Proof-of-Shipping.pdf` (7 pages) + `docs/week-3/proof-of-shipping.html` source |
| X ship post | [Published 16 December 2026, 3:14 PM PHT](https://x.com/initaiproject/status/2133098390527385614) · @initaiproject · `@riseinweb3 @StellarOrg @PHI_Stellar` + `initai.site` |
| Captures | `docs/week-3/assets/public-verify.jpg`, `docs/week-3/assets/public-verify-mobile.jpg`, `docs/week-3/assets/pr-checks.png` |

## Reproduce

From the repository root:

```bash
npm test
# Test Files  13 passed (13)
# Tests       79 passed (79)

npm run build
# tsc -b && vite build passes

cd backend
py -m pytest tests -q
# 118 passed on this branch (tracked tests)
```

Manual checks (with the frontend running against an API that has the public
lookup endpoints):

```text
http://localhost:5173/verify?hash=923ab672b27d2dbd805a233f25c2e3cc46e4ee9e3ad6ff46b23c294d133507a4&network=testnet
http://localhost:5173/verify?tx=431266e6e39da647c15873385568952cd1dd8881346452bdec407cf1fbe40b89&network=testnet
```

## Key files

- `src/hooks/useAttestationPreparation.ts` — authoritative hash/prevHash/history loader
- `src/hooks/useStellarAttestation.ts` — thin React binding for the flow runner
- `src/services/stellar/flow.ts` — pure attestation state machine + dependency-injected runners
- `src/services/stellar/errors.ts` — structured failure mapping and guidance
- `src/services/stellar/proof.ts` — timeline, stale-proof detection, DB-vs-chain cross-check
- `src/services/stellar/pending.ts` / `pendingRecovery.ts` — browser-local pending record + recovery
- `src/services/stellar/receipt.ts` — `initai-proof-receipt/v1` builder and download helper
- `src/services/stellar/events.ts` — in-tab activity refresh event
- `src/utils/adoption.ts` / `src/components/wallets/DeveloperAdoptionCard.tsx` — developer adoption targets progress
- `src/services/stellar/proof.ts` (diff helpers) — field-level snapshot comparison + labels
- `backend/app/schemas/wallet.py` / `backend/app/api/wallets.py` — developer-only `adoption` snapshot
- `src/components/reports/VerifyReportModal.tsx` — Reports-page verification dialog
- `src/components/reports/StellarVerifyPanel.tsx` — report-detail verification panel
- `src/components/reports/RevisionTimeline.tsx` — revision history UI
- `src/components/reports/PendingAttestationNotice.tsx` — report/modal pending recovery banner
- `src/components/wallets/PendingAttestationsCard.tsx` — Transactions-page recovery card
- `src/pages/Transactions.tsx` — filters, search, expandable row details
- `src/pages/PublicVerify.tsx` — public `/verify` page (digest or tx hash, receipt, share)
- `backend/app/api/stellar.py` — public lookup endpoints incl. tx hash
- `backend/app/services/stellar_verify.py` — Horizon attest verification + tx resolution
- `tests/stellarErrors.test.ts`, `tests/proof.test.ts`, `tests/reportDiff.test.ts`, `tests/pending.test.ts`, `tests/pendingRecovery.test.ts`, `tests/receipt.test.ts`, `tests/attestationFlow.test.ts`, `tests/adoption.test.ts` — new unit tests
- `backend/tests/test_stellar_tx_lookup.py` — tx lookup/resolver tests; `backend/tests/test_attestation_api.py` + `backend/tests/test_wallet_tracking.py` — snapshot + adoption coverage
- `docs/week-3/proof-of-shipping.html` / `docs/week-3/INIT-AI-Week-3-Proof-of-Shipping.pdf` — Week 3 Proof of Shipping (7 pages) and its HTML source
- `docs/qa-checklist.md` — E2E QA matrix with live production attestations, failure paths, and remaining manual video step
- `docs/lgu-quickstart.md` — plain-language LGU guide for reviewing reports, attesting, and verifying proofs
- `docs/rpc-errors.md` — structured simulation, RPC, and client failure reference (including `TX_EXPIRED`)

## Notes

- Production holds **6 confirmed active-v3 attestations** from reports `#17`–`#22`
  across six distinct wallets, exceeding the developer adoption target; total
  on-chain attestations on v3 is **9** (including the 3 smoke tests). Frontend
  tests are **79 passed** with explicit `TX_EXPIRED` coverage; backend remains
  **118 passed** and the production build passes. The remaining manual evidence
  is the wallet-flow walkthrough video (see `docs/qa-checklist.md` §D).
- PR #7 was merged into `main` on 15 December 2026 as merge commit `d8da063`
  (final PR head `f17c786`; 18 commits, 49 files, +7,311 / −885). CI checks
  are green on the final PR head and post-merge `main`; production `/verify`
  and the transaction-hash lookup endpoint were verified after merge.
- The Week 3 Proof of Shipping PDF and HTML source are included under
  `docs/week-3/`. The Week 3 X ship post is published:
  [16 December 2026, 3:14 PM PHT](https://x.com/initaiproject/status/2133098390527385614).
- All Stellar operations remain Testnet by default. Mainnet stays behind the
  existing explicit two-key opt-in and is not claimed as deployed.
- Wallet-submitted attestations remain exactly that: they prove a digest was
  submitted by a wallet at a ledger time, not that the heat data is accurate or
  that the signer is an authorized LGU official.
