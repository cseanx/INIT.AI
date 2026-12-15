# Week 3 — Wallet verification, revision integrity, and public proof verification

Submission evidence index for the INIT.AI Stellar Instawards Week 3 review.

| Item | Value |
|---|---|
| Weekly branch | `week-3/wallet-verification-ui` |
| Pull request | [#7 — feat(week-3): wallet verification flow, revision integrity, and public proof verification](https://github.com/cseanx/INIT.AI/pull/7) |
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet (default) · Mainnet-capable behind explicit opt-in |
| Evidence cut-off | 15 December 2026 |
| Proof of Shipping | **Not generated yet** — the PDF proof is intentionally deferred |

## Required weekly submission items

| Item | Where it is recorded |
|---|---|
| GitHub PR / weekly branch with commits | PR #7; feature commits listed below |
| Screenshots | `docs/week-3/assets/public-verify.jpg` — live `/verify` run against the production mirror and Stellar Testnet contract. Wallet-flow captures will be added with the Proof of Shipping PDF. |
| Documentation / demo evidence | This README; `docs/rpc-errors.md`, `docs/canonical-v1.md`; Week 3 Proof of Shipping PDF pending |
| X weekly ship post | Not published yet (pending) |
| Unified wallet flow | `src/hooks/useAttestationPreparation.ts`, `src/hooks/useStellarAttestation.ts`, `src/components/reports/VerifyReportModal.tsx`, `src/components/reports/StellarVerifyPanel.tsx` |
| Structured failure states | `src/services/stellar/errors.ts`, `tests/stellarErrors.test.ts` |
| Revision timeline + integrity check | `src/components/reports/RevisionTimeline.tsx`, `src/services/stellar/proof.ts`, `tests/proof.test.ts` |
| Public proof verifier | `/verify?hash=<64-hex>&network=testnet` (`src/pages/PublicVerify.tsx`) |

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

- Accepts a 64-character SHA-256 digest and network (`testnet` default).
- Reads the contract recorded in the lookup (so legacy proofs on superseded
  deployments are still checked against the contract that actually holds them).
- Shows proof status, ledger/time, wallet, transaction, contract, previous
  digest (linkable), and whether the report's current content still matches.
- Clearly separates three outcomes: contract verified, stored record differs
  from chain, and contract readback unavailable / proof missing on-chain.
- Includes a copyable proof link (`/verify?hash=…&network=…`) and the
  trust-boundary disclosure (existence and time, not scientific accuracy or
  LGU authorization).
- Reached from the Login footer and from the verified report panel's
  **Open public verifier** link.

## Week 3 commits

| Commit | What it adds |
|---|---|
| `47aae62` `feat(stellar): unify wallet attestation flow and failure states` | Shared preparation + signing flow, revision-safe `prevHash`, structured failure mapping, truthful timeout handling + re-check, error tests |
| `eb3d0dc` `feat(reports): add revision timeline and proof integrity checks` | Proof summary/timeline/integrity helpers, timeline component, stale-content banner, DB-vs-chain cross-check, proof tests |
| `a6c730a` `feat(verify): add public proof verification page` | Public `/verify` page, login footer link, verified-panel public verifier link, public lookup API binding |
| Docs commit | This evidence index, `.gitignore` allowance for `docs/week-3/`, live public verifier capture |

## Evidence and checks

| Check | Result |
|---|---|
| Frontend tests | `npm test` → **34 passed** (6 files) |
| Frontend build | `npm run build` → passed (TypeScript + Vite) |
| Backend regression | `cd backend && py -m pytest -q` → **104 passed** |
| Live public verifier (local dev against production API + Stellar Testnet) | Attested report #7 digest `923ab672…507a4` → **Proof verified on Stellar Testnet**, ledger `4309716`, stored record matches on-chain fields, current content matches |
| Chain-only path | Digest `bbbb…bbbb` (v3 contract smoke attestation, not in the API mirror) → verified with contract-only fields and an explicit "no mirror record" notice |
| Capture | `docs/week-3/assets/public-verify.jpg` |

## Reproduce

From the repository root:

```bash
npm test
# Test Files  6 passed (6)
# Tests      34 passed (34)

npm run build
# tsc -b && vite build passes

cd backend
py -m pytest -q
# 104 passed
```

Manual check (with the frontend running against an API that has the public
lookup endpoint):

```text
http://localhost:5173/verify?hash=923ab672b27d2dbd805a233f25c2e3cc46e4ee9e3ad6ff46b23c294d133507a4&network=testnet
```

## Key files

- `src/hooks/useAttestationPreparation.ts` — authoritative hash/prevHash/history loader
- `src/hooks/useStellarAttestation.ts` — shared wallet signing state machine
- `src/services/stellar/errors.ts` — structured failure mapping and guidance
- `src/services/stellar/proof.ts` — timeline, stale-proof detection, DB-vs-chain cross-check
- `src/components/reports/VerifyReportModal.tsx` — Reports-page verification dialog
- `src/components/reports/StellarVerifyPanel.tsx` — report-detail verification panel
- `src/components/reports/RevisionTimeline.tsx` — revision history UI
- `src/pages/PublicVerify.tsx` — public `/verify` page
- `tests/stellarErrors.test.ts`, `tests/proof.test.ts` — new unit tests

## Notes

- The Week 3 Proof of Shipping PDF and X ship post are not created yet; this
  index will be updated when they are.
- All Stellar operations remain Testnet by default. Mainnet stays behind the
  existing explicit two-key opt-in and is not claimed as deployed.
- Wallet-submitted attestations remain exactly that: they prove a digest was
  submitted by a wallet at a ledger time, not that the heat data is accurate or
  that the signer is an authorized LGU official.
