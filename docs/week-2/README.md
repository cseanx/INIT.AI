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

## Reproduce

From the repository root:

```bash
cd backend
python -m pytest -q
# 75 passed

npm test
# 3 browser parity tests passed

npm run smoke:week2
# production xdr-prepare -> unsigned XDR -> simulation
```

Live contract:
https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3

## Key documents

- [Canonicalization specification](../canonical-v1.md)
- [Structured RPC error reference](../rpc-errors.md)
- [Shared vector manifest](../../shared/canonical-v1-vectors.json)
- [Simulation smoke script](../../scripts/week2-smoke.mjs)

X ship post:
https://x.com/initaiproject/status/2131372328013664415
