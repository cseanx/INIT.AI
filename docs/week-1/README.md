# Week 1 — Contract foundation and Testnet deployment

Submission evidence index for the INIT.AI Stellar Instawards Week 1 review.

| Item | Value |
|---|---|
| Weekly branch | `week-1/contract-foundation` |
| Pull request | [#4 — docs(week-1): contract foundation and Testnet evidence](https://github.com/cseanx/INIT.AI/pull/4) |
| Base snapshot | `main` @ `49e8ce28eb8eef33fd5e926b8923d75f1aa912d8` |
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet |
| Evidence cut-off | 5 December 2026 |
| Proof of Shipping | [PDF](INIT-AI-Week-1-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html) |

## Required weekly submission items

| Item | Where it is recorded |
|---|---|
| GitHub PR / weekly branch with commits | This branch; commit list below; PR link above |
| Screenshots | `docs/week-1/assets/` and embedded in the Proof of Shipping PDF |
| Documentation / demo evidence | `docs/week-1/INIT-AI-Week-1-Proof-of-Shipping.pdf`, repository README, contract README |
| X weekly ship post | Published 5 December 2026 - [post](https://x.com/initaiproject/status/2129149671520313796); Proof of Shipping PDF, page 5 |
| Other proof of progress | Stellar Expert contract page, deploy transaction, WASM hash, 15-test contract suite, and active-v3 production attestations (see [root README](../../README.md#evidence-index)) |

## On-chain and verification evidence

- The active v3 contract is
  `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`.
- A Soroban RPC read of `total_attestations` returned **9**: `3` v3
  smoke-test attestations plus `6` production wallet-submitted attestations
  (reports `#17`–`#22`) across six distinct wallets.
- Repository checks: contract suite `15` tests (source unchanged; last
  recorded local run 15/15 and contract CI green on the v3 deployment), backend
  `118 passed`, frontend `79 passed` across 13 files, production build passed.
- Reviewer documents: [`docs/qa-checklist.md`](../qa-checklist.md),
  [`docs/lgu-quickstart.md`](../lgu-quickstart.md),
  [`docs/rpc-errors.md`](../rpc-errors.md), and [`docs/canonical-v1.md`](../canonical-v1.md).
- Explicit `TX_EXPIRED` client failure handling is documented in
  [`docs/rpc-errors.md`](../rpc-errors.md) and coverage is recorded in
  [`docs/qa-checklist.md`](../qa-checklist.md).

## Week 1 commits on `main`

| Commit | Date | What it records |
|---|---|---|
| [`841f2d3`](https://github.com/cseanx/INIT.AI/commit/841f2d34bbaf8449bbb6595ef0a511ecffe4cbe6) | 2026-08-24 | Initial Soroban contract. |
| [`b42e029`](https://github.com/cseanx/INIT.AI/commit/b42e0296ddbbe0f8dcc40856f916a85a24a1748b) | 2026-08-24 | Contract README and usage/deployment record. |
| [`0ba3e36`](https://github.com/cseanx/INIT.AI/commit/0ba3e36fb058073d9757f216165d82b11041cdc0) | 2026-08-31 | Revision chain with on-chain `prev_hash`. |
| [`16f8e23`](https://github.com/cseanx/INIT.AI/commit/16f8e23125a4c4dbdf4f2dfef67dae63e0315d23) | 2026-08-31 | Redeploy of `CDYH…GQ4` with `prev_hash`. |

## Week 1 verification commits (this branch)

| Commit | What it records |
|---|---|
| [`8bdb9d9`](https://github.com/cseanx/INIT.AI/commit/8bdb9d9) | Refreshed Stellar Expert contract and deploy captures. |
| [`2c8adec`](https://github.com/cseanx/INIT.AI/commit/2c8adec) | TTL fix: extend persistent entries on write and verify. |
| [`d2a8d23`](https://github.com/cseanx/INIT.AI/commit/d2a8d23) | Five hardening tests; suite now 15/15. |
| [`ea036db`](https://github.com/cseanx/INIT.AI/commit/ea036db) | Exact deployed WASM and SHA-256 checksum committed. |
| [`ddd03f0`](https://github.com/cseanx/INIT.AI/commit/ddd03f0) | Rust 1.98.0 pinned for the contract build. |
| [`e40b744`](https://github.com/cseanx/INIT.AI/commit/e40b744) | Machine-readable Testnet deployment manifest. |
| [`99c1f7a`](https://github.com/cseanx/INIT.AI/commit/99c1f7a) | Reviewer verification script. |
| [`9577086`](https://github.com/cseanx/INIT.AI/commit/9577086) | Contract CI: tests + deployed-artifact verification. |
| [`6e49eea`](https://github.com/cseanx/INIT.AI/commit/6e49eea) | v3 deployment record and refreshed captures. |
| [`397be01`](https://github.com/cseanx/INIT.AI/commit/397be01) | Backend Testnet default pointed at v3. |
| [`59904f9`](https://github.com/cseanx/INIT.AI/commit/59904f9) | Root and Week 1 active-contract references refreshed. |
| [`a5d94fa`](https://github.com/cseanx/INIT.AI/commit/a5d94fa) | Example environment files updated to v3. |
| [`e6b71ec`](https://github.com/cseanx/INIT.AI/commit/e6b71ec) | CI verifies the committed artifact without a path-sensitive rebuild. |

## Reproduce

```bash
cargo test --manifest-path contracts/soroban/Cargo.toml
# 15 passed, 0 failed

Get-FileHash contracts/soroban/target/wasm32v1-none/release/initai_spatial_attestation.wasm -Algorithm SHA256
# 83F8CE7B35C32867D6FB697A3F891A105B6924DC3E23814EA4A5B5C584766BF5

cd backend
py -m pytest tests -q
# 118 passed

cd ..
npm test
# 79 passed (13 files)
npm run build
# passed
```

Live contract:
https://stellar.expert/explorer/testnet/contract/CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3

Deploy transaction:
https://stellar.expert/explorer/testnet/tx/cd9cae569a9a2172df51b272e395686878ec082ab7feb52fa4d6228d2b0a8e15

WASM upload transaction:
https://stellar.expert/explorer/testnet/tx/6a982b8a200f81bbe6f716208f621265612c1dd7a1f1978304ec2c6347632884

X ship post:
https://x.com/initaiproject/status/2129149671520313796
