---
title: I-verify ang proof
description: Suriin ang attestation ng report nang walang account gamit ang report digest o Stellar transaction hash.
---

Pinapayagan ng public verification page ang sinuman (auditor, partner, o publiko) na suriin ang attestation ng INIT.AI nang hindi naka-sign in o nagko-connect ng wallet.

Buksan ito sa [www.initai.site/verify](https://www.initai.site/verify), o sundan ang shared proof link tulad ng `/verify?hash=…&network=testnet`.

![Public Verify a proof page na may digest input at trust-boundary note](../../../assets/screenshots/verify-a-proof.webp)

## Kailangan mo

Maaari kang mag-verify sa alinman sa dalawang mode:

- **By report digest:** i-paste ang 64-character SHA-256 hex digest na nakikita sa attested report o proof receipt.
- **By transaction hash:** i-paste ang 64-character Stellar transaction hash ng attestation.

Maaaring kasama sa shared link ang network (`testnet` o `mainnet`) at opsyonal na contract override para sa lumang proof na naitala sa ibang contract. Piliin ang parehong network kung saan na-attest ang report.

## Ano ang ginagawa ng check

1. Hinahanap ng INIT.AI ang proof sa public proof index nito.
2. Binabasa nito nang direkta ang Soroban contract (`verify(hash)`) para sa independiyenteng on-chain check.
3. Pinaghahambing nito ang dalawang record at ipinapakita kung ano ang ibinalik ng bawat isa.

Tinutukoy ng resulta ang:

- Valid na proof na makikita sa index ng INIT.AI at sa contract
- Digest na naitala on-chain na hindi tumutugma sa stored record ng INIT.AI; ang value sa contract ang itinuturing na authoritative
- Walang tumutugmang proof, na may paalala na suriin ang network at kung kumpleto ang 64-character value na na-paste
- Error sa pag-abot sa lookup o sa Stellar network, na may retry option

## Pagbasa sa resulta

Ipinapakita ng verified proof ang report digest, transaction hash, wallet address, contract ID, ledger time, previous digest o revision link kapag mayroon, at mga link sa Stellar Expert. May mga aksyon para kopyahin ang proof link, buksan ang transaksyon o contract sa Stellar Expert, at i-download ang proof receipt na JSON file.

## Ano ang ipinapakita at hindi ipinapakita ng proof

> **Trust boundary.** Ipinapakita ng proof na may wallet na nagsumite ng SHA-256 digest na ito sa INIT.AI Soroban contract sa nakatalang ledger time. **Hindi** nito pinapatunayan ang kawastuhan ng siyensya ng heat data, pagkakakilanlan o LGU authorization ng signer, o pag-endorso ng gobyerno. Nananatiling off-chain sa INIT.AI ang content ng report, pangalan ng lugar, at coordinates.

## Mga kaugnay na pahina

- [Mga wallet at verification](/docs/fil/wallets-and-verification/): paano gumawa ng attestation.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): ano ang kayang suportahan ng underlying data.
- [Talasalitaan](/docs/fil/glossary/): digest, ledger, attestation, at iba pang termino.
