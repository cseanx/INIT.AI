---
title: Transactions
description: Subaybayan ang mga naka-link na wallet at Stellar attestation attempt, i-filter ayon sa status o network, at tingnan ang detalye ng transaksyon.
---

Ang Transactions ang audit trail ng Stellar attestation activity na kaugnay ng mga report sa INIT.AI. Gamitin ito kapag kailangan mong kumpirmahin kung ano ang na-attest, aling wallet ang gumamit, at kung nagtagumpay ang transaksyon.

![Transactions page na may wallet summary, filters, at transaction table](../../../assets/screenshots/transactions.webp)

## Summary at wallet controls

Sa itaas ng pahina, binibilang ng mga summary box ang:

- **Linked wallets**
- **Confirmed** na attestation
- **Pending** na transaksyon
- **Failed attempts**
- **Accounts with a confirmed attestation**

Pinapayagan ka ng wallet link card na mag-connect at mag-link ng wallet, o mag-unlink ng wallet na ayaw mo nang iugnay sa account mo. Lumilitaw ang pending-attestations card kapag may naunang signing attempt na kailangan pa ng aksyon, para ma-resume o ma-discard ito.

## Pag-filter sa table

Pinaiikli ng mga control sa itaas ng table ang list:

- **Scope:** **All** o **Mine**, kapag makikita ng account mo ang lahat ng transaksyon
- **Status:** All, Pending signature, Confirmed, o Failed
- **Network:** All, Testnet, o Mainnet (Testnet activity ang itinatala ng prototype na ito)
- **Search:** free text sa mga naka-load na row

Ipinapakita ng bawat row kung kailan ginawa o kinumpirma ang transaksyon, kanino ito (sa All view), ang wallet address at Stellar Expert account link, ang title at reference ng report, ang network, at ang source (App o chain sync).

## Pag-expand ng transaksyon

Piliin ang row para i-expand ang detalye nito:

- Transaction hash na may copy control at Stellar Expert link
- Report digest at previous digest (o "none")
- Contract ID
- Ledger at fee
- Submitted at confirmed na timestamp
- Source (App o chain sync)
- Error message para sa failed attempt

Naka-link ang title ng report sa saved report sa read-only view para makabalik ka mula sa audit record patungo sa dokumento.

## Kahulugan ng status

| Status | Kahulugan |
| --- | --- |
| **Pending signature** | Hindi pa tapos ang signing o submission attempt. Maaari itong i-resume o i-discard. |
| **Confirmed** | Umiiral ang transaksyon, nagtagumpay, at na-verify on-chain. |
| **Failed** | Hindi gumawa ng valid confirmed attestation ang attempt. I-expand ang row para basahin ang error. |

## Mga kaugnay na pahina

- [Mga wallet at verification](/docs/fil/wallets-and-verification/): paano gumagana ang attestation.
- [Reports](/docs/fil/reports/): status ng report at proof panel ng bawat report.
