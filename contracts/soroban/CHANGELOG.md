# Changelog

## v3 — 2026-12-04

- Fixed persistent-storage TTL: entries are extended to the network maximum
  (~1 year) on write and verify instead of waiting until 100 ledgers remained.
- Added five hardening tests: duplicate across submitters/reports, duplicate
  revision, failed-revision rollback, unauthorized no-write, and TTL extension.
- Redeployed to Stellar Testnet:
  `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`.

## v2 — 2026-08-31

- Added optional `prev_hash` revision links with existence and `report_id`
  validation.
- Redeployed to Stellar Testnet:
  `CDYHVMVLSKZ4IMVO7DICAJYNVUZMMV6DD252IL2WPWKSX4NC2YII5GQ4`.

## v1 — 2026-08-24

- Initial `SpatialAttestationRegistry` contract with write-once attestations.
- Deployed to Stellar Testnet:
  `CBQSI2TXAXWNRBPFT457JVH5IUVWKR72XMNQFTSPHDUWRRV76SBDUBXF`.
