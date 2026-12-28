---
title: Verify a proof
description: Check a report attestation without an account using a report digest or Stellar transaction hash.
---

The public verification page lets anyone (an auditor, partner, or member of the public) check an INIT.AI attestation without signing in or connecting a wallet.

Open it at [www.initai.site/verify](https://www.initai.site/verify), or follow a shared proof link such as `/verify?hash=…&network=testnet`.

![Public Verify a proof page with the digest input and trust-boundary note](../../assets/screenshots/verify-a-proof.webp)

## What you need

You can verify in either mode:

- **By report digest:** paste the 64-character SHA-256 hex digest shown on an attested report or proof receipt.
- **By transaction hash:** paste the 64-character Stellar transaction hash for the attestation.

Shared links can include the network (`testnet` or `mainnet`) and an optional contract override for older proofs recorded on a different contract. Choose the same network the report was attested on.

## What the check does

1. INIT.AI looks up the proof in its public proof index.
2. It reads the Soroban contract directly (`verify(hash)`) for an independent on-chain check.
3. It cross-checks the two records and shows what each returned.

The result distinguishes:

- A valid proof found both in INIT.AI's index and on the contract
- A digest recorded on-chain that does not match INIT.AI's stored record; contract values are shown as authoritative
- No matching proof found, with a reminder to check the network and that the complete 64-character value was pasted
- An error reaching the lookup or the Stellar network, with a retry option

## Reading the result

A verified proof shows the report digest, transaction hash, wallet address, contract ID, ledger time, previous digest or revision link when present, and links to Stellar Expert. Actions let you copy the proof link, open the transaction or contract in Stellar Expert, and download a proof receipt JSON file.

## What a proof does and does not show

> **Trust boundary.** A proof shows that a wallet submitted this SHA-256 digest to the INIT.AI Soroban contract at the recorded ledger time. It does **not** certify the scientific accuracy of the heat data, the identity or LGU authorization of the signer, or government endorsement. Report content, place names, and coordinates remain off-chain with INIT.AI.

## Related pages

- [Wallets & verification](/docs/wallets-and-verification/): how to create an attestation.
- [Data sources & limits](/docs/data-and-limits/): what the underlying data can support.
- [Glossary](/docs/glossary/): digest, ledger, attestation, and other terms.
