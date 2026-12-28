---
title: Transactions
description: Track linked wallets and Stellar attestation attempts, filter by status or network, and inspect transaction details.
---

Transactions is the audit trail for Stellar attestation activity associated with INIT.AI reports. Use it when you need to confirm what was attested, by which wallet, and whether the transaction succeeded.

![Transactions page with wallet summary, filters, and the transaction table](../../assets/screenshots/transactions.webp)

## Summary and wallet controls

At the top of the page, summary boxes count:

- **Linked wallets**
- **Confirmed** attestations
- **Pending** transactions
- **Failed attempts**
- **Accounts with a confirmed attestation**

The wallet link card lets you connect and link a wallet, or unlink one you no longer want associated with your account. A pending-attestations card appears when an earlier signing attempt still needs attention, so you can resume or discard it.

## Filtering the table

Controls above the table narrow the list:

- **Scope:** **All** or **Mine**, when your account can view all transactions
- **Status:** All, Pending signature, Confirmed, or Failed
- **Network:** All, Testnet, or Mainnet (this prototype records Testnet activity)
- **Search:** free text across the loaded rows

Each row shows when the transaction was created or confirmed, who owns it (in the All view), the wallet address and Stellar Expert account link, the report title and reference, the network, and the source (App or chain sync).

## Expanding a transaction

Select a row to expand its details:

- Transaction hash with copy control and Stellar Expert link
- Report digest and previous digest (or "none")
- Contract ID
- Ledger and fee
- Submitted and confirmed timestamps
- Source (App or chain sync)
- Error message for failed attempts

The report title links to the saved report in read-only view so you can move from the audit record back to the document.

## Status meanings

| Status | Meaning |
| --- | --- |
| **Pending signature** | A signing or submission attempt has not finished yet. It can be resumed or discarded. |
| **Confirmed** | The transaction exists, succeeded, and was verified on-chain. |
| **Failed** | The attempt did not produce a valid confirmed attestation. Expand the row to read the error. |

## Related pages

- [Wallets & verification](/docs/wallets-and-verification/): how attestation works.
- [Reports](/docs/reports/): report status and per-report proof panel.
