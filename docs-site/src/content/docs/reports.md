---
title: Reports
description: Create, edit, save, export, and track the attestation status of INIT.AI reports.
---

Reports is where analysis becomes a shareable, attributable document. A report pins the snapshot period and provenance that produced its metrics, and a saved report can be attested on Stellar Testnet.

## The Reports list

The Reports page shows generated reports in a paginated table (five per page) with a filter rail on the left.

- **Search** filters across title, type, preparer, city, coverage, area, date, status, and datasets.
- **Verification filters** group reports into **All**, **Verified** (the current version is attested), **Outdated** (edited since its last attestation), and **Unverified**.
- **Status filters** narrow by report status, such as ready or processing.
- **New Report** starts the report builder.
- Row actions open a report in edit or read-only view, or start **Verify on Stellar**.

Report counts in the filter rail update with the loaded list so you can see how many reports are verified, outdated, or unverified at a glance.

## Building a report

**New Report** opens a five-step builder. Report metrics require the real snapshot for the report's LGU; if that snapshot is unavailable, the builder says so instead of inventing figures.

1. **Basics:** report title, type, city, coverage area, reporting period, and who prepared it.
2. **Data:** choose the datasets and analyses to include.
3. **Areas:** pick the barangays or areas of interest.
4. **Sections:** choose which sections the report contains.
5. **Recommendations:** select mitigation recommendations to carry into the report.

The builder validates required fields and shows a progress stepper across all five steps. Submitting creates the report and opens it in the Report Editor.

## The Report Editor

The editor is the finished document plus its controls. Sections can include:

- Executive Summary
- Heat Analysis
- Hotspot Analysis
- Canopy Analysis
- Mitigation Recommendations
- Maps
- Charts
- Methodology
- Data Sources

For a saved report, the header shows its title, status, and revision context. Available actions depend on permission:

- **Save:** saves changes to the database.
- **Print / Export PDF:** opens the print view so you can save the report as a PDF.
- **Delete:** two-step confirmation before deleting.
- **Attestation panel:** verify or attest the saved report on Stellar (see below).

Only the report's **owner** or an **LGU Administrator** can edit, delete, or attest it. Other signed-in users can open the report in read-only mode. Reports opened from Transactions with `mode=view` hide save and delete controls.

## Provenance and revisions

A report records the snapshot period, method version, and provenance hash that produced its metrics. When a report is edited after being attested, INIT.AI marks it as **Edited since the last attestation** and shows the previous digest.

Attesting an edited report creates a new revision linked to the previous digest. The proof panel shows a revision chip (for example, "Revision 2 of 3") and keeps the digest, wallet, contract, and transaction hashes in full with copy controls.

## Attesting a report

The **Stellar attestation** panel appears on saved reports. In short:

1. Save the report so it has a stable database record and digest.
2. Open the attestation panel and choose **Verify on Stellar**.
3. Your wallet opens to sign one Soroban attestation. Nothing is sent until you sign.
4. After submission, INIT.AI shows the attestation as **pending**, then **confirmed** or **failed**.

Once confirmed, the panel shows the report digest, transaction hash, wallet address, contract ID, ledger time, and links to Stellar Expert. You can also **Download proof receipt** as a JSON file and open a public verification link at `/verify?hash=…`.

For the full step-by-step, trust boundary, and troubleshooting, see [Wallets & verification](/docs/wallets-and-verification/).

## Related pages

- [Wallets & verification](/docs/wallets-and-verification/): connecting a wallet and signing an attestation.
- [Verify a proof](/docs/verify-a-proof/): checking a report without an account.
- [Transactions](/docs/transactions/): the audit trail of attestation attempts.
