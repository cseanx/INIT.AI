# Week 4 — Stellar validation package

Reviewer-facing validation and evidence index for the INIT.AI Stellar Instawards Week 4 review.

| Item | Value |
|---|---|
| Weekly branch | `week-4/stellar-validation-package` |
| Pull request | [#8 — docs(week-4): Stellar validation package and integration guide](https://github.com/cseanx/INIT.AI/pull/8) — merged 24 December 2026 |
| PR final state | Merge commit `1096111` · final head `b8b8797` · 19 commits · 40 files · +7,279 / −90 · CI green |
| X weekly ship post | Published 24 December 2026 — [post](https://x.com/initaiproject/status/2135994912134803886) |
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet (deployed, default) · Mainnet-capable behind a two-key opt-in (not deployed) |
| License | [MIT](../../LICENSE) |
| Live dApp | [https://www.initai.site](https://www.initai.site) |
| Public verifier | [https://www.initai.site/verify](https://www.initai.site/verify) |
| API documentation | [https://api.initai.site/docs](https://api.initai.site/docs) |
| User guide | [https://www.initai.site/docs](https://www.initai.site/docs) |
| Evidence cut-off | 24 December 2026 |
| Proof of Shipping | [PDF](INIT-AI-Week-4-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html) |
| Live validation output | [`validation-output.json`](validation-output.json) (16/16 checks passing) |
| Stellar integration guide | [`docs/integration-guide.md`](../integration-guide.md) |
| Canonicalization specification | [`docs/canonical-v1.md`](../canonical-v1.md) + [`shared/canonical-v1-vectors.json`](../../shared/canonical-v1-vectors.json) |

---

## 1. Deliverable 4 checklist

| SOW requirement | Where it is evidenced |
|---|---|
| Public digest lookup + dashboard verification via simulated Soroban `verify(hash)` | [`/verify`](https://www.initai.site/verify) accepts digests, tx hashes, share links, Stellar Expert tx URLs, and API lookup URLs; `GET /api/stellar/attestation/{hash}`, `src/components/reports/StellarVerifyPanel.tsx`, `src/pages/PublicVerify.tsx` |
| Public confirmed-proof directory + adoption snapshot | `/verify` **Recently confirmed proofs** (search, current-content filter, pagination), `GET /api/stellar/attestations`, `src/components/stellar/PublicProofDirectory.tsx` |
| Shows wallet, ledger/time, optional `prev_hash`, content-match status, Stellar Expert link | `/verify`, verified report panel, public lookup API, screenshots below |
| Public MIT-licensed source | [Repository](https://github.com/cseanx/INIT.AI), [`LICENSE`](../../LICENSE), [`contracts/soroban/`](../../contracts/soroban/) |
| Stellar integration guide | [`docs/integration-guide.md`](../integration-guide.md) |
| Canonicalization specification + deterministic test vectors | [`docs/canonical-v1.md`](../canonical-v1.md), `shared/canonical-v1-vectors.json`, `backend/tests/test_report_hash.py`, `backend/tests/test_geojson_hash.py`, `tests/canonical.test.ts` |
| Trust-boundary disclosure | Root [README](../../README.md#what-the-chain-proves---and-what-it-does-not), `/verify`, [`docs/lgu-quickstart.md`](../lgu-quickstart.md), [`docs/integration-guide.md`](../integration-guide.md) |
| Evidence index with Contract ID, live dApp, tx hashes, wallets, Stellar Expert receipts | This file + [root README Evidence Index](../../README.md#evidence-index) |
| At least 3 confirmed Testnet attestations across at least 2 wallets | 9 confirmed active-v3 production attestations across 8 distinct wallets (below) |
| Failure-path QA evidence | [`docs/qa-checklist.md`](../qa-checklist.md) §D and [`docs/rpc-errors.md`](../rpc-errors.md) |
| Proof receipt download + file re-verification | Download `initai-proof-receipt/v1` from `/verify` or a verified report; **Verify a receipt file** validates schema/links/trust boundary, compares it with the live mirror + contract proof, and shows a side-by-side **Receipt vs Live proof** table on mismatch (`src/services/stellar/receipt.ts`, `src/pages/PublicVerify.tsx`, `tests/receipt.test.ts`) |
| Receipt interoperability schema + fixtures | [`shared/proof-receipt-v1.schema.json`](../../shared/proof-receipt-v1.schema.json) + [`shared/proof-receipt-v1.fixtures.json`](../../shared/proof-receipt-v1.fixtures.json); browser/CLI parity against the schema and shared valid/tampered fixtures in `tests/receiptSchema.test.ts` |
| Printable proof certificate | **Print proof** on `/verify` renders a clean print-only certificate with proof fields, links, truthful verification state, and trust boundary (`src/components/stellar/PrintableProofCertificate.tsx`, `src/services/stellar/certificate.ts`, `tests/certificate.test.ts`) |
| Reproducible validation | `npm run validate:week4` → `validation-output.json` (16/16 checks, including all-receipt on-chain readback + failure probes) |
| Proof of Shipping | [PDF](INIT-AI-Week-4-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html) — 7-page weekly proof aligned with the Week 1–3 format |

---

## 2. Active v3 production receipts (live)

Nine confirmed wallet-submitted attestations from the production dApp across **eight distinct wallets**. Each record was verified through Horizon before persistence and stores the canonical report payload off-chain in `meta.canonical_payload`.

| Report | Title | Confirmed (UTC) | Wallet address | Proof digest / public verify | Ledger | Transaction (Stellar Expert) |
| --- | --- | --- | --- | --- | --- | --- |
| `16` | Baranggay Assessment | 2026-12-19 10:02:33 | `GDJ24SBS6QRLRHU2ILDTBM3YHXMW6E6QSTHX6OHPFWAHQHPJOTWGQL22` | [`38505f45…fc5a21`](https://www.initai.site/verify?hash=38505f45a8a3af1240f1910749121acf07d44c350c2a1d6e06dcade873fc5a21&network=testnet) | 6330179 | [`481bef14…e45dde`](https://stellar.expert/explorer/testnet/tx/481bef141eefbe8344e6b201dcbe6ee692c2d677518b2201baf85068dae45dde) |
| `17` | TestReport1 | 2026-12-15 12:02:56 | `GDJ24SBS6QRLRHU2ILDTBM3YHXMW6E6QSTHX6OHPFWAHQHPJOTWGQL22` | [`d7600006…03ff3b`](https://www.initai.site/verify?hash=d76000068965c6917c244459a2440288619d1de6340500421119d1b18103ff3b&network=testnet) | 6262504 | [`3e302409…591801`](https://stellar.expert/explorer/testnet/tx/3e302409a4a5200ed49500b615559c1a9371912d1f59f5e9a9a4b1bdf7591801) |
| `18` | Baranggay Assessment | 2026-12-15 13:47:29 | `GACAKAKFB7PKIG2I5EXSF3XKBPERW34DMXB6J4VCZYQWPVZV56I35TW5` | [`58852b13…ca1e9e`](https://www.initai.site/verify?hash=58852b13be3cf916e72e2e4ba55c8e8d81ee67a6baaa410231dd0e1371ca1e9e&network=testnet) | 6263758 | [`575b271a…e01db7`](https://stellar.expert/explorer/testnet/tx/575b271a138a63360b11e7e23cf8647a6a5eb568bb9440a2e2a0b17521e01db7) |
| `19` | QC HEAT | 2026-12-15 23:31:36 | `GDXGB62XADQBUEM5NAF7W6R4WKFX44F24R5FTKLL3PBMO5NBAJTIUQ3J` | [`957658ac…681697`](https://www.initai.site/verify?hash=957658ac652abd44b0a4046ace5d77465e4ab3d13e335f334670c61708681697&network=testnet) | 6270768 | [`4937e342…6e4637`](https://stellar.expert/explorer/testnet/tx/4937e34205d75ebaab52d60b2143c2183dc1ea709e2fce4b4d0e96158a6e4637) |
| `20` | Assessment Test INIT.AI | 2026-12-16 05:16:41 | `GAIQ4GYJQVXTCFQYGPATRRBQORUFUH7LUV5C3PYVWO5JOTDCMKKTQIJK` | [`4fafa0e7…091211`](https://www.initai.site/verify?hash=4fafa0e7ce3bcae34def8c30a4ef48143a8d4bdc501a48127a013a1d13091211&network=testnet) | 6274907 | [`f29708c3…c2084d`](https://stellar.expert/explorer/testnet/tx/f29708c31753aada662f401a8af214046ce2549cf37c681ec29cddf47ec2084d) |
| `21` | System (Testing) | 2026-12-16 11:15:33 | `GDPYC34KMSUNTG6SA4PFFTN6X2DIM6S4IKUHBJ5IQZVGXFKBOC77E4HZ` | [`00f3fa09…4b7184`](https://www.initai.site/verify?hash=00f3fa09f795f92fdf469470e5fbea6e0bbaa319dc127ceed58a6cdea54b7184&network=testnet) | 6279215 | [`d314bbdb…aa2e93`](https://stellar.expert/explorer/testnet/tx/d314bbdb760725875936dc0dbc1479bef1c3bcd032c48ac27324240de8aa2e93) |
| `22` | Q3 Urban Heat Assessment | 2026-12-17 00:23:01 | `GC4L7RVGONPWCAE7SUT2M4RPUDFZ7TAOUTJ62A26U4KIVUG4IQ4KZ4XR` | [`1779da39…ba142b`](https://www.initai.site/verify?hash=1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b&network=testnet) | 6288665 | [`4fcb2957…2fd532`](https://stellar.expert/explorer/testnet/tx/4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532) |
| `23` | Urban Area Beta | 2026-12-19 13:26:08 | `GCYPYKQL62SGAXSOSFYJKPYJRQWTBTY7K3DAQ2JG3Q37XJKSF22RWD3P` | [`0c585b66…3bbe05`](https://www.initai.site/verify?hash=0c585b660e84e315f21f371927b2fbf9c6f9f6413e06b49474c592c42f3bbe05&network=testnet) | 6332622 | [`9a4e4c25…07fbc7`](https://stellar.expert/explorer/testnet/tx/9a4e4c2583f58b250df75db90917b54db35f0734c2a183c732438be64907fbc7) |
| `25` | TestReportOnINITAI | 2026-12-21 02:18:39 | `GC63S7CLUHGQE24FFH6E6AGWZWN2STAVZTGNBA4VESW5B5SNXVB4QQ2Y` | [`bd464183…ae4180`](https://www.initai.site/verify?hash=bd464183fba84259294f843fadacdfe32380737d9e92ab5517a9432b89ae4180&network=testnet) | 6359172 | [`03ebf518…801046`](https://stellar.expert/explorer/testnet/tx/03ebf518f696838110bb415b5030abbf229295eb2135aaddcf2a38d494801046) |

**Adoption target met:** 9 production attestations across 8 distinct wallets (target: ≥3 across ≥2). Every receipt is `status: confirmed`, `network: testnet`, `source: web`, `verified_via: horizon`, and `prev_hash: null` (first attested version).

**Active v3 contract smoke tests:** `aa…aa` → [`19c519c0…18ec7d13`](https://stellar.expert/explorer/testnet/tx/19c519c08ee3140e465f05619f0b92facf6db05dbbe19764d8dfd3a618ec7d13); `bb…bb` → [`e2a0aa09…1f74a`](https://stellar.expert/explorer/testnet/tx/e2a0aa090774ddc34d7a01e6cad86ad35f3d1703f1e2c86f79707fcf04f1f74a); revision `cc…cc` (`prev_hash: bb…bb`) → [`a1ce5afb…a0edc`](https://stellar.expert/explorer/testnet/tx/a1ce5afbd019829fcc611569bcc50d4c767b66721a4f315fdf8401ce932a0edc).

**On-chain count:** a direct Soroban RPC read of `total_attestations` returns **13** on the active v3 contract.

Full machine-readable receipt details (digest, previous hash, wallet, transaction, ledger, explorer URL): [`validation-output.json`](validation-output.json).

---

## 3. Live validation (`npm run validate:week4`)

Run from the repository root (no keys required):

```bash
npm run validate:week4
# or write the committed snapshot:
node scripts/week4-validate.mjs --out docs/week-4/validation-output.json
```

Latest run: **16/16 checks passing** — see [`validation-output.json`](validation-output.json).

| Check | Result |
| --- | --- |
| Public API health (`GET /api/health`) | `status: ok` |
| Adoption target (confirmed active-v3 production receipts / distinct wallets) | **9 attestations / 8 wallets** — target met |
| Receipt fields (digest, tx hash, wallet, confirmed) | 9/9 valid |
| Public lookup by digest (`GET /api/stellar/attestation/{hash}`) | report #22 resolved, `matchesCurrentContent: true` |
| Public lookup by transaction hash (`GET /api/stellar/attestation/tx/{tx}`) | resolved digest matches report #22 proof |
| Authoritative XDR preparation (`GET /api/reports/22/xdr-prepare`) | active v3 contract, 64-hex digest, `prevHash: null` |
| GeoJSON canonicalization (`POST /api/stellar/geojson-hash` twice) | identical canonical JSON and hash both calls |
| Direct Soroban `verify(hash)` readback (sample report #22) | on-chain submitter, report id, ledger, and `prev_hash: null` match |
| Direct Soroban `verify(hash)` readback (all 9 production receipts) | **9/9** on-chain records match digest, wallet, report reference, and `prev_hash` |
| Direct Soroban `total_attestations` read | 13 |
| Live failure probe: unknown digest | HTTP `404` |
| Live failure probe: invalid digest | HTTP `422` |
| Live failure probe: malformed XDR | HTTP `422` · code `INVALID_XDR` |
| Live failure probe: duplicate attestation simulation | `ok: false` · code `CONTRACT_ERROR` (structured rejection; nothing signed/submitted) |
| Public verifier page (`/verify?hash=…&network=testnet`) | HTTP 200 |
| Committed contract artifact + deployment manifest | 28,853 bytes; SHA-256 `83f8ce…766bf5` matches manifest |

### Reviewer proof CLI

`npm run verify:proof` is a keyless standalone verifier for a digest, a transaction hash, a downloaded receipt, or the whole confirmed registry:

```bash
npm run verify:proof -- --hash 1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b
npm run verify:proof -- --tx 4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532
npm run verify:proof -- --receipt docs/week-4/sample-proof-receipt.json
npm run verify:proof -- --receipt docs/week-4/sample-proof-receipt.json --offline
npm run verify:proof -- --all
npm run verify:proof -- --all --out docs/week-4/directory-audit.json
npm run verify:proof -- --receipt-dir ./receipts --out ./receipt-audit.json
npm run verify:proof -- --receipt-dir ./receipts --offline
```

It combines the public mirror lookup with a direct Soroban `verify(hash)` readback, cross-checks the mirror against the contract, and (for receipts) validates schema/fixed links/trust boundary and compares every receipt field with the live proof. `--all` paginates the public confirmed-proof directory and verifies every entry's digest, wallet, report reference, previous digest, and ledger directly against Soroban RPC. `--receipt-dir` validates or live-verifies every `.json` receipt in a folder in one pass, and `--out <path>` writes a machine-readable result artifact for audit evidence. `--json` returns a machine-readable report. A real receipt for report #22 is committed at [`sample-proof-receipt.json`](sample-proof-receipt.json); argument parsing, receipt validation, audit comparison, batch offline mode, and live comparison are covered by `tests/verifyProof.test.ts`.

---

## 4. Failure-path validation sign-off

The Week 4 SOW calls out specific failure states. Every required path has automated coverage and a stable user-facing result; the detailed matrix is in [`docs/qa-checklist.md`](../qa-checklist.md) §D and [`docs/rpc-errors.md`](../rpc-errors.md).

| Required failure path | Evidence | Result |
| --- | --- | --- |
| Insufficient Testnet XLM | `tests/stellarErrors.test.ts` (`INSUFFICIENT_BALANCE`, Testnet friendbot vs Mainnet guidance); `src/services/stellar/wallet.ts`; `prepareSignedAttestation` unfunded-account guidance | Nothing signed; actionable funding guidance |
| Rejected signature | `tests/attestationFlow.test.ts` (declined signature path); `tests/stellarErrors.test.ts` (`USER_DECLINED`) | Nothing submitted; pending record cleared; report remains editable |
| Expired time bounds | `tests/stellarErrors.test.ts` + `tests/attestationFlow.test.ts` (`TX_EXPIRED`); `src/services/stellar/attestation.ts` catches time-bound RPC errors and `txTooLate` | Explicit expired-transaction state; nothing recorded; fresh transaction required |
| RPC failures | `backend/tests/test_stellar_simulate.py` (`RPC_UNREACHABLE`, `RPC_HTTP_ERROR`, `TIMEOUT`); `tests/stellarErrors.test.ts` (`RPC_UNREACHABLE`, confirmation timeout) | Stable code and retry/re-check guidance; backend HTTP 502 mapping |
| Simulation failures | `backend/tests/test_stellar_simulate.py` (`CONTRACT_ERROR`, invalid/malformed XDR); `tests/stellarErrors.test.ts` (`SIMULATION_FAILED`) | Nothing signed; explicit retry guidance |
| Contract errors | `contracts/soroban/src/test.rs` (duplicate, auth, unknown/mismatched `prev_hash`, TTL); `backend/tests/test_stellar_verify.py` | Contract traps invalid writes; backend rejects mismatched proofs |
| Duplicate attestations | Contract `duplicate_hash_is_rejected` (+ cross-submitter/report test); `test_simulate_duplicate_maps_code`; UI `isAlreadyVerified` pre-check; live v3 duplicate simulation rejection in QA B1 | Existing proof shown; no new transaction signed |

`npm run validate:week4` adds four live read-only failure probes against production: unknown digest → `404`, invalid digest → `422`, malformed XDR → `422 INVALID_XDR`, and duplicate-attestation simulation rejected (`ok: false`, structured non-OK code) with no signature or submission. Results are stored under `failureProbes` in [`validation-output.json`](validation-output.json).

---

## 5. Test and build results

| Suite | Command | Result |
| --- | --- | --- |
| Contract tests | `cargo test --release --manifest-path contracts/soroban/Cargo.toml` | **15 passed** |
| Backend tests | `cd backend && py -m pytest tests -q` | **188 passed** (tracked suite + public directory + OpenAPI example tests) |
| Frontend tests | `npm test` | **137 passed** (20 files) |
| Frontend build | `npm run build` | passed (`tsc -b && vite build`) |
| Live validation | `npm run validate:week4` | **16/16 checks passed** |

---

## 6. Public verification evidence

- **By digest:** `/verify?hash=1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b&network=testnet` → **Proof verified on Stellar Testnet**, ledger `6288665`, report #22, current content matches.
- **By transaction hash:** `/verify?tx=4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532&network=testnet` → resolves to the same digest and contract-verified proof.
- **API lookup:** `GET https://api.initai.site/api/stellar/attestation/tx/4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532?network=testnet`.
- **Independent contract read:** simulated `verify(hash)` on `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` returns submitter `GC4L7RVGONPWCAE7SUT2M4RPUDFZ7TAOUTJ62A26U4KIVUG4IQ4KZ4XR`, report id `22`, ledger `6288665`, `prev_hash: null` (matches `validation-output.json`).
- **Printable certificate:** `/verify` → **Print proof** hides the interactive verifier and renders a clean certificate with verified status, proof fields, explorer/verifier links, and trust boundary.

### Screenshots

#### Public proof verification

![INIT.AI public proof verification showing report #22 verified on Stellar Testnet](assets/public-verify.png)

#### Transactions and wallet history

![INIT.AI Transactions page with linked wallet summary, filters, and attestation history](assets/transactions.png)

#### Architecture

![INIT.AI project architecture diagram](assets/project-architecture.png)

#### Stellar data flow

![INIT.AI Stellar report attestation data flow diagram](assets/data-flow.png)

#### Pull request #8

![GitHub PR #8 header showing open status, 18 feature/docs commits, and 37 files changed at capture time](assets/pr-checks.png)

---

## 7. Evidence links

- [Root README Evidence Index](../../README.md#evidence-index)
- [Stellar integration guide](../integration-guide.md)
- [Canonicalization specification](../canonical-v1.md)
- [Shared canonical vectors](../../shared/canonical-v1-vectors.json)
- [RPC and failure-state reference](../rpc-errors.md)
- [E2E QA checklist](../qa-checklist.md)
- [LGU quickstart guide](../lgu-quickstart.md)
- [Live validation output](validation-output.json)
- [Proof of Shipping PDF](INIT-AI-Week-4-Proof-of-Shipping.pdf) · [HTML source](proof-of-shipping.html)
- [X weekly ship post](https://x.com/initaiproject/status/2135994912134803886) — published 24 December 2026
- [Sample proof receipt](sample-proof-receipt.json) · `npm run verify:proof`
- [Proof receipt JSON Schema](../../shared/proof-receipt-v1.schema.json) · [published schema URL](https://www.initai.site/schemas/proof-receipt-v1.schema.json) · [shared valid/tampered fixtures](../../shared/proof-receipt-v1.fixtures.json)
- [Contract source + README](../../contracts/soroban/README.md) · [Testnet deployment manifest](../../contracts/soroban/deployments/testnet.json)
- [Week 1](../week-1/README.md) · [Week 2](../week-2/README.md) · [Week 3](../week-3/README.md) evidence indexes
- [MIT License](../../LICENSE)
