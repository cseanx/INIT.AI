# Week 2 — Canonicalization and Soroban RPC

Submission evidence index for the INIT.AI Stellar Instawards Week 2 review.

| Item | Value |
|---|---|
| Weekly branch | `week-2/canonicalization-rpc` (merged) |
| Pull request | [#5 — canonicalization and Soroban RPC evidence](https://github.com/cseanx/INIT.AI/pull/5) |
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet |
| Evidence cut-off | 12 December 2026 |
| Proof of Shipping | [PDF](INIT-AI-Week-2-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html) |

## Required weekly submission items

| Item | Where it is recorded |
|---|---|
| GitHub PR / weekly branch with commits | PR #5; commit log in the PDF |
| Screenshots | `docs/week-2/assets/` and embedded in the Proof of Shipping PDF |
| Documentation / demo evidence | `docs/week-2/INIT-AI-Week-2-Proof-of-Shipping.pdf`, `docs/canonical-v1.md`, `docs/rpc-errors.md` |
| X weekly ship post | Published 11 December 2026 - [post](https://x.com/initaiproject/status/2131372328013664415) |
| Canonicalization test vectors | `shared/canonical-v1-vectors.json`; 10 report + 13 GeoJSON tests |
| Unsigned-XDR preparation | `GET /api/reports/{id}/xdr-prepare` |
| Simulation / structured errors | `POST /api/stellar/simulate`; `docs/rpc-errors.md` |
| Production simulation | `docs/week-2/simulation-result.json` |

## On-chain and verification evidence

- Active v3 contract:
  `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`.
  A Soroban RPC read of `total_attestations` returned **9** (`3` v3
  smoke-test attestations + `6` production wallet-submitted attestations,
  reports `#17`–`#22`).
- Production `GET /api/reports/22/xdr-prepare?network=testnet` returned **200**
  with `contractId: CCAV…NRX3`, authoritative hash
  `1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b`, and
  `prevHash: null`.
- Production `POST /api/stellar/geojson-hash` returned **200** with deterministic
  canonical JSON and hash `ad37fe6278e0c7caf3b77c1c5068a56e18a6c87b78ed5a840ee22a0f961ea7a8`.
- `npm run smoke:week2` against report `13` succeeded end-to-end: direct
  Soroban RPC simulation plus backend simulation `{ok: true, code: "OK"}`.
- Repository suites: backend **118 passed**, frontend **79 passed** (13 files),
  production build passed, contract suite `15` tests unchanged.
- Structured failure reference includes explicit client **`TX_EXPIRED`**
  handling and current live checks in [`docs/rpc-errors.md`](../rpc-errors.md).
  The E2E checklist is [`docs/qa-checklist.md`](../qa-checklist.md); the
  plain-language LGU guide is [`docs/lgu-quickstart.md`](../lgu-quickstart.md).

## Reproduce

From the repository root:

```bash
cd backend
py -m pytest tests -q
# 118 passed

cd ..
npm test
# 79 passed (13 files), including canonical parity and 23 vector tests

npm run smoke:week2
# production xdr-prepare -> unsigned XDR -> direct RPC simulation + backend simulate
```

Live contract:
https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3

## Key documents

- [Canonicalization specification](../canonical-v1.md)
- [Structured RPC error reference](../rpc-errors.md)
- [E2E QA checklist](../qa-checklist.md)
- [LGU quickstart guide](../lgu-quickstart.md)
- [Shared vector manifest](../../shared/canonical-v1-vectors.json)
- [Simulation smoke script](../../scripts/week2-smoke.mjs)

X ship post:
https://x.com/initaiproject/status/2131372328013664415
