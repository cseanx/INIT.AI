---
title: Wallets & verification
description: Connect a Stellar Testnet wallet, attest a saved report, understand revisions, and know what a proof does and does not show.
---

INIT.AI uses Stellar as a verification layer, not as its database. Environmental data and report content stay off-chain; only a SHA-256 report digest and minimal proof metadata are recorded by the Soroban contract.

## Connect a wallet

1. Select **Connect Wallet** in the top bar (or link a wallet from [Settings](/docs/settings/)).
2. Choose a supported Stellar wallet.
3. Keep the network on **Testnet** for this prototype. Mainnet is not deployed for this build.
4. Approve the wallet connection in the wallet extension or app.

The top bar wallet indicator shows the connected address and network. If the wallet is on the wrong network, switch it to Testnet before continuing.

### Linking a wallet to your account

In Settings (or Transactions), **Link this wallet** asks you to sign a one-time message. This proves you control the wallet address.

- It is **not a transaction**.
- It moves no funds and costs no network fee.
- A wallet is also linked automatically the first time you attest a report with it.
- You can unlink a wallet later; linking it again requires a fresh signature.

## Attest a saved report

1. Open a saved report from [Reports](/docs/reports/).
2. Confirm you are its owner or an LGU Administrator. Only those accounts can attest it.
3. Go to the **Stellar attestation** panel and select **Verify on Stellar**.
4. INIT.AI prepares the attestation data, including the digest to attest and the previous digest when this is a revision.
5. Your wallet opens and asks you to sign one Soroban attestation. **Nothing is sent until you sign.**
6. After you sign, INIT.AI submits the transaction and verifies it on-chain. The panel reports **pending**, then **confirmed** or **failed**.

Before storing a confirmed attestation, the backend independently verifies the claimed transaction on Horizon: it must exist, succeed, and invoke `attest` with the claimed wallet, hash, and report reference. Duplicate digests are rejected globally.

## After confirmation

The proof panel displays:

- Report digest (SHA-256)
- Transaction hash and link to Stellar Expert
- Wallet address
- Contract ID
- Ledger time
- Previous digest and revision position when the report has a revision chain
- Status distinguishing INIT.AI's stored record from the contract readback

From here you can:

- **Download proof receipt:** a JSON file capturing the proof details.
- **Open public verification:** `/verify?hash=…&network=…`, which works without an account.

## Editing after attestation

If you edit a report that was already attested, INIT.AI marks it **Edited since the last attestation**. The report is now **Outdated** in the Reports list until you attest the new version.

Attesting the updated report records a new version linked to the previous digest. Nothing is overwritten on-chain; the chain keeps the revision trail. A **Pending signature** state can appear if a wallet signing attempt has not finished; the app offers a notice so you can resume or discard it.

## What the proof proves, and does not prove

| The attestation proves | The attestation does not prove |
| --- | --- |
| The transaction was executed on Stellar Testnet at a specific ledger time | Scientific accuracy of the heat or canopy data |
| A specific wallet submitted the digest | The real-world identity of the signer |
| The report content is unchanged since attestation (digest still matches) | That the wallet or signer was authorized by an LGU |
| Any later edit produces a different digest (tamper-evidence) | Government endorsement or official certification |

> **Terminology:** INIT.AI uses the term **wallet-submitted attestation**. Never read a confirmed proof as an "official LGU-certified report."

## What stays off-chain

Report content, report titles, barangay names, coordinates, GeoJSON, imagery, reporting periods, and LGU identifiers never go on-chain. Only the digest, an opaque report reference, submitter address, ledger time, and optional previous hash are recorded.

## Related pages

- [Reports](/docs/reports/): creating and editing the report being attested.
- [Transactions](/docs/transactions/): history of linked wallets and attestation attempts.
- [Verify a proof](/docs/verify-a-proof/): public verification without signing in.
