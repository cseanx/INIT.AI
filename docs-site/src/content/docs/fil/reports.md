---
title: Reports
description: Gumawa, mag-edit, mag-save, mag-export, at subaybayan ang attestation status ng mga report sa INIT.AI.
---

Dito nagiging shareable at may attribution na dokumento ang pagsusuri. Pinipin ng report ang snapshot period at provenance na pinagmulan ng mga metric nito, at maaaring i-attest sa Stellar Testnet ang isang saved report.

## Ang Reports list

Ipinapakita ng Reports page ang mga generated report sa isang naka-paginate na table (lima bawat pahina) na may filter rail sa kaliwa.

- **Search:** nag-filter sa title, type, preparer, city, coverage, area, date, status, at datasets.
- **Verification filters:** pinapangkat ang mga report sa **All**, **Verified** (na-attest ang kasalukuyang bersyon), **Outdated** (na-edit mula noong huling attestation), at **Unverified**.
- **Status filters:** pumipili ayon sa report status, tulad ng ready o processing.
- **New Report:** sinisimulan ang report builder.
- **Row actions:** binubuksan ang report sa edit o read-only view, o sinisimulan ang **Verify on Stellar**.

Nag-a-update ang bilang ng report sa filter rail kasabay ng naka-load na list para makita agad kung ilan ang verified, outdated, o unverified.

## Paggawa ng report

Binubuksan ng **New Report** ang five-step builder. Kailangan ng report metrics ang totoong Quezon City pilot snapshot; kapag hindi available ang snapshot, sinasabi ito ng builder sa halip na gumawa ng numero.

1. **Basics:** title ng report, type, city, coverage area, reporting period, at sino ang naghanda.
2. **Data:** piliin ang mga dataset at analysis na isasama.
3. **Areas:** piliin ang mga barangay o lugar na interesado.
4. **Sections:** piliin kung aling seksyon ang ilalagay sa report.
5. **Recommendations:** piliin ang mga mitigation recommendation na isasama sa report.

Bini-validate ng builder ang mga required field at may progress stepper sa lahat ng limang hakbang. Kapag na-submit, magagawa ang report at bubukas ito sa Report Editor.

## Ang Report Editor

Ang editor ay ang tapos na dokumento kasama ang mga control nito. Maaaring kabilang sa mga seksyon ang:

- Executive Summary
- Heat Analysis
- Hotspot Analysis
- Canopy Analysis
- Mitigation Recommendations
- Maps
- Charts
- Methodology
- Data Sources

Para sa saved report, ipinapakita ng header ang title, status, at revision context. Depende sa permission ang available na aksyon:

- **Save:** sine-save ang mga pagbabago sa database.
- **Print / Export PDF:** binubuksan ang print view para ma-save ang report bilang PDF.
- **Delete:** may two-step confirmation bago mag-delete.
- **Attestation panel:** i-verify o i-attest ang saved report sa Stellar (tingnan sa ibaba).

Ang **owner** ng report o isang **LGU Administrator** lang ang makakapag-edit, mag-delete, o mag-attest nito. Maaaring buksan ng ibang naka-sign in na user ang report sa read-only mode. Ang mga report na binuksan mula sa Transactions gamit ang `mode=view` ay walang save at delete controls.

## Provenance at revision

Itinatala ng report ang snapshot period, method version, at provenance hash na pinagmulan ng mga metric nito. Kapag na-edit ang report pagkatapos ma-attest, minimarkahan ito ng INIT.AI bilang **Edited since the last attestation** at ipinapakita ang nakaraang digest.

Ang pag-attest sa na-edit na report ay gumagawa ng bagong revision na naka-link sa nakaraang digest. Ipinapakita ng proof panel ang revision chip (halimbawa, "Revision 2 of 3") at buong digest, wallet, contract, at transaction hash kasama ang copy controls.

## Pag-attest sa report

Lumilitaw ang **Stellar attestation** panel sa mga saved report. Sa madaling salita:

1. I-save ang report para may stable na database record at digest.
2. Buksan ang attestation panel at piliin ang **Verify on Stellar**.
3. Magbubukas ang wallet mo para mag-sign ng isang Soroban attestation. Walang ipinapadala hanggang hindi ka nag-sign.
4. Pagkatapos ng submission, ipinapakita ng INIT.AI ang attestation bilang **pending**, pagkatapos **confirmed** o **failed**.

Kapag confirmed na, ipinapakita ng panel ang report digest, transaction hash, wallet address, contract ID, ledger time, at mga link sa Stellar Expert. Maaari mo ring **i-download ang proof receipt** bilang JSON file at buksan ang public verification link sa `/verify?hash=…`.

Para sa buong step-by-step, trust boundary, at pag-troubleshoot, tingnan ang [Mga wallet at verification](/docs/fil/wallets-and-verification/).

## Mga kaugnay na pahina

- [Mga wallet at verification](/docs/fil/wallets-and-verification/): pag-connect ng wallet at pag-sign ng attestation.
- [I-verify ang proof](/docs/fil/verify-a-proof/): pagsuri sa report nang walang account.
- [Transactions](/docs/fil/transactions/): audit trail ng mga attestation attempt.
