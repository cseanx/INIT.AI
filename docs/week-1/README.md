# Week 1 — Contract foundation and Testnet deployment

Submission evidence index for the INIT.AI Stellar Instawards Week 1 review.

| Item | Value |
|---|---|
| Weekly branch | `week-1/contract-foundation` |
| Pull request | [#4 — docs(week-1): contract foundation and Testnet evidence](https://github.com/cseanx/INIT.AI/pull/4) |
| Base snapshot | `main` @ `49e8ce28eb8eef33fd5e926b8923d75f1aa912d8` |
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet |
| Evidence cut-off | 4 December 2026 |

## Required weekly submission items

| Item | Where it is recorded |
|---|---|
| GitHub PR / weekly branch with commits | This branch; commit list below; PR link above |
| Screenshots | `docs/week-1/assets/` and embedded in the Week 1 DOCX |
| Documentation / demo evidence | `docs/INIT-AI-SOW-Proof-of-Work-Week-1.docx`, repository README, contract README |
| X weekly ship post | Published 4 December 2026 — [post](https://x.com/initaiproject/status/2128783372432601511); Section 5.2 of the Week 1 DOCX |
| Other proof of progress | Stellar Expert contract page, deploy transaction, WASM hash, 15/15 contract test run |

## Week 1 commits on `main`

| Commit | Date | What it records |
|---|---|---|
| [`841f2d3`](https://github.com/cseanx/INIT.AI/commit/841f2d34bbaf8449bbb6595ef0a511ecffe4cbe6) | 2026-08-24 | Initial Soroban contract. |
| [`b42e029`](https://github.com/cseanx/INIT.AI/commit/b42e0296ddbbe0f8dcc40856f916a85a24a1748b) | 2026-08-24 | Contract README and usage/deployment record. |
| [`0ba3e36`](https://github.com/cseanx/INIT.AI/commit/0ba3e36fb058073d9757f216165d82b11041cdc0) | 2026-08-31 | Revision chain with on-chain `prev_hash`. |
| [`16f8e23`](https://github.com/cseanx/INIT.AI/commit/16f8e23125a4c4dbdf4f2dfef67dae63e0315d23) | 2026-08-31 | Redeploy of `CDYH…GQ4` with `prev_hash`. |

## Reproduce

```bash
cargo test --manifest-path contracts/soroban/Cargo.toml
# 15 passed, 0 failed

Get-FileHash contracts/soroban/target/wasm32v1-none/release/initai_spatial_attestation.wasm -Algorithm SHA256
# 83F8CE7B35C32867D6FB697A3F891A105B6924DC3E23814EA4A5B5C584766BF5
```

Live contract:
https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3

Deploy transaction:
https://stellar.expert/explorer/testnet/tx/cd9cae569a9a2172df51b272e395686878ec082ab7feb52fa4d6228d2b0a8e15

WASM upload transaction:
https://stellar.expert/explorer/testnet/tx/6a982b8a200f81bbe6f716208f621265612c1dd7a1f1978304ec2c6347632884

X ship post:
https://x.com/initaiproject/status/2128783372432601511
