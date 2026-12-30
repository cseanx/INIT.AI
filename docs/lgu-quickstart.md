# LGU Quickstart Guide

**Audience:** city or municipal environment, planning, or DRRM staff using
INIT.AI to monitor urban heat. No blockchain experience is assumed.

**What INIT.AI does for you:** combines satellite-derived heat data,
barangay-level analysis, and AI-assisted insights into reports you can share —
with an optional **wallet-submitted attestation** on Stellar Testnet proving a
report existed in an exact form at a specific ledger time.

> **Terminology (important):** an attestation proves that a *wallet submitted*
> a fingerprint (SHA-256 digest) of the report. It does **not** certify
> scientific accuracy, completeness, LGU authorization, or signer identity.
> See the trust boundary in the [root README](../README.md#what-the-chain-proves---and-what-it-does-not).

---

## 1. View heat in your city (5 minutes)

1. Open the dApp: **https://www.initai.site**
2. **Dashboard** — city-wide heat summary: average surface temperature,
   hotspot counts, canopy, and priority areas.
3. **Heat Map** — spatial heat patterns; zoom to barangay level and switch
   between the real NASA GIBS MODIS land-surface-temperature overlay and the
   hotspot choropleth.
4. **Hotspots** — ranked high-heat barangays from the current selected LGU
   satellite snapshot.
5. **Canopy Analysis** — WorldCover 2021 reference tree cover plus a separate
   2019–2026 Sentinel-2 dry-season canopy proxy explorer with year comparisons,
   barangay inspection, CSV export, and validation caveats.
6. **Mitigation** — tracked projects and rule-based recommendations from the
   measured snapshot.

**Data boundary:** the real snapshot-backed modules cover all 17 LGUs of Metro
Manila (NCR) and all 15 LGUs of Oriental Mindoro (32 LGUs, 2,141 barangays).
Unsupported LGUs show an explicit unavailable state. A 1 km satellite pixel is
not a barangay sensor; values are decision support, not an official scientific
certification.

## 2. Create a report (10 minutes)

1. Go to **Reports → New Report**.
2. Fill in the report title, type, city, coverage, period, prepared-by,
   datasets, areas, sections, and recommendations. Summary metrics are derived
   automatically from the current INIT.AI snapshot.
3. **Save.** The report is stored in the app database and appears in the
   Reports list. Only the report owner or an LGU Administrator can edit or
   attest it.

## 3. Verify a report on Stellar (optional, 5 minutes)

Use this when you need to prove that *this exact report version* existed at a
point in time — for example, to attach to a memo or share with a partner.

1. Install a Stellar wallet supported through StellarWalletsKit (for example
   **Freighter**, Albedo, xBull, Rabet, LOBSTR, or Hana) and switch it to
   **Stellar Testnet**.
2. Testnet XLM is free and has no monetary value. If your account is unfunded,
   the app links you to the friendbot faucet. Never send real funds to a
   Testnet-only workflow.
3. Connect your wallet from the wallet indicator in the header.
4. Open **Reports** and choose **Verify on Stellar** on a saved report (the
   report-detail panel uses the same flow).
5. Review the confirmation dialog:
   - server-authoritative **report digest**;
   - report reference, contract, network, and fee;
   - **previous digest** (`prev_hash`) for a revision, or none for a first
     version;
   - connected wallet address.
6. Choose **Continue** and follow the explicit phases:
   **Preparing → Awaiting signature → Submitting → Confirming → Verifying**.
   Approve the signature in your wallet when prompted.
7. On success the panel shows the confirmed transaction, ledger, revision
   status, and the result of the on-chain `verify(hash)` readback. If the
   readback cannot be reached, the app says so explicitly instead of claiming
   success without evidence.

**If the signature or network step fails:** the app shows a stable failure
state and recovery guidance instead of silently retrying.

- **Declined in wallet** — nothing was submitted; reopen and try again.
- **Already verified / duplicate digest** — this exact report version already
  has a proof. Edit the report to create a new version, or open the existing
  transaction.
- **Unknown or mismatched previous hash** — a revision must link to an earlier
  proof for the same report; attest the earlier version first.
- **Confirmation timeout** — the transaction may still confirm. The app keeps
  an **Attestation awaiting confirmation** notice with a Stellar Expert link
  and a **Re-check confirmation** button that reads the chain without asking
  for another signature.
- **Expired time bounds** — the signed transaction was not accepted because
  its time window elapsed; nothing was recorded. Retry to build and sign a
  fresh transaction.
- **Insufficient XLM / unfunded account** — fund the wallet with free Testnet
  XLM through friendbot, then retry.
- **Wrong network** — switch the wallet to Stellar Testnet.
- **Simulation or RPC error** — retry shortly; if it persists, check the
  connection and share the error code with the INIT.AI team.

## 4. After edits: revisions and change detection

Editing a report changes its canonical digest, so the previous proof still
exists but no longer matches the new content — that is tamper-evidence working
as intended.

- The verification panel shows an **Edited since the last attestation** banner
  with the changed fields (for snapshots recorded by the current app), the
  revision timeline, and any digest mismatch.
- Attesting the edited report creates a **new revision** linked to the earlier
  digest (`prev_hash`) within the same report reference. On-chain records are
  never modified or deleted.
- Older attestations recorded before canonical snapshots were stored still
  verify on-chain, with graceful "field-level changes unavailable" copy.

## 5. Share and interpret proofs

- Share the **report** together with the **proof link**. Either alone is
  incomplete: the report shows the content, the proof fixes its digest and
  time.
- Anyone can verify without signing in at
  **https://www.initai.site/verify**:
  - paste the 64-character digest, or
  - switch to **By transaction hash** and paste the transaction hash.
- The public verifier combines INIT.AI's lookup with a direct Soroban
  `verify(hash)` readback and shows the contract, ledger time, wallet,
  transaction, previous digest, and whether the report's stored content still
  matches.
- **Download proof receipt** saves a portable JSON file
  (`initai-proof-receipt/v1`) that can be attached to an audit or memo.

**What a green result means:** *this exact report digest was recorded by this
wallet on Stellar Testnet at this ledger time.* It does **not** prove that the
heat data is scientifically correct, that the signer is an authorized LGU
official, or that INIT.AI or an LGU endorsed the report.

## 6. Quick troubleshooting reference

| Code | What it means | What to do |
| --- | --- | --- |
| `USER_DECLINED` | Signature rejected in the wallet | Nothing was submitted; try again when ready |
| `WALLET_UNAVAILABLE` | Wallet missing, locked, or unreachable | Open/unlock the wallet in the browser, connect it, and retry |
| `WRONG_NETWORK` | Wallet is on a different Stellar network | Switch the wallet to Stellar Testnet |
| `INSUFFICIENT_BALANCE` | Account unfunded or insufficient XLM | Fund with Testnet XLM via friendbot |
| `DUPLICATE_HASH` | This report version is already recorded | Edit the report to create a new version, or view the existing proof |
| `UNKNOWN_PREV` | Previous version is not attested yet | Attest the previous version first, then retry the revision |
| `REPORT_MISMATCH` | Previous digest belongs to another report | Link revisions only within the same report |
| `CONFIRMATION_TIMEOUT` | Submitted, but confirmation was not observed in time | Check Stellar Expert; use **Re-check confirmation** without signing again |
| `TX_EXPIRED` | Signed transaction's time bounds elapsed before acceptance | Nothing was recorded; build and sign a fresh transaction |
| `SIMULATION_FAILED` | Pre-flight simulation failed before signing | Check the report digest/network and retry shortly |
| `TX_REJECTED` | Network or ledger rejected the transaction | Review the message and retry; a new attempt is a new transaction |
| `RPC_UNREACHABLE` | Soroban RPC could not be reached | Check the connection and retry shortly |
| `INVALID_INPUT` | Malformed digest or missing preparation data | Reload the report and try again |

Technical references for your IT staff: canonical hashing specification
[`docs/canonical-v1.md`](canonical-v1.md), failure/error reference
[`docs/rpc-errors.md`](rpc-errors.md), and the QA matrix
[`docs/qa-checklist.md`](qa-checklist.md). Active Testnet contract:
`CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3`.
