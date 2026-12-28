---
title: Mga wallet at verification
description: Mag-connect ng Stellar Testnet wallet, mag-attest ng saved report, unawain ang revision, at alamin kung ano ang pinapatunayan at hindi ng proof.
---

Ginagamit ng INIT.AI ang Stellar bilang verification layer, hindi bilang database nito. Nananatiling off-chain ang environmental data at content ng report; ang SHA-256 report digest at minimal na proof metadata lang ang itinatala ng Soroban contract.

## Mag-connect ng wallet

1. Piliin ang **Connect Wallet** sa top bar (o mag-link ng wallet mula sa [Settings](/docs/fil/settings/)).
2. Pumili ng sinusuportahang Stellar wallet.
3. Panatilihin ang network sa **Testnet** para sa prototype na ito. Hindi naka-deploy ang Mainnet para sa build na ito.
4. I-approve ang wallet connection sa wallet extension o app.

Ipinapakita ng wallet indicator sa top bar ang naka-connect na address at network. Kapag nasa maling network ang wallet, ilipat ito sa Testnet bago magpatuloy.

### Pag-link ng wallet sa account mo

Sa Settings (o Transactions), hihilingin ng **Link this wallet** na mag-sign ka ng one-time message. Pinapatunayan nito na kontrolado mo ang wallet address.

- **Hindi ito transaksyon.**
- Wala itong inililipat na pondo at walang network fee.
- Awtomatiko ring naka-link ang wallet sa unang pagkakataong mag-attest ka ng report gamit ito.
- Maaari mong i-unlink ang wallet mamaya; kailangan ng bagong signature para muling i-link.

## Pag-attest sa saved report

1. Buksan ang saved report mula sa [Reports](/docs/fil/reports/).
2. Tiyaking owner ka nito o isang LGU Administrator. Sila lang ang makakapag-attest nito.
3. Pumunta sa **Stellar attestation** panel at piliin ang **Verify on Stellar**.
4. Inihahanda ng INIT.AI ang attestation data, kasama ang digest na i-attest at ang nakaraang digest kapag revision ito.
5. Magbubukas ang wallet mo at hihilinging mag-sign ng isang Soroban attestation. **Walang ipinapadala hanggang hindi ka nag-sign.**
6. Pagkatapos mong mag-sign, isinusumite ng INIT.AI ang transaksyon at vine-verify ito on-chain. Ini-uulat ng panel ang **pending**, pagkatapos **confirmed** o **failed**.

Bago iimbak ang confirmed attestation, independiyenteng vine-verify ng backend ang sinasabing transaksyon sa Horizon: kailangan itong umiiral, nagtagumpay, at tumawag sa `attest` gamit ang sinasabing wallet, hash, at report reference. Global na tinatanggihan ang mga duplicate digest.

## Pagkatapos ng confirmation

Ipinapakita ng proof panel ang:

- Report digest (SHA-256)
- Transaction hash at link sa Stellar Expert
- Wallet address
- Contract ID
- Ledger time
- Nakaraang digest at posisyon sa revision kapag may revision chain ang report
- Status na naghihiwalay sa stored record ng INIT.AI mula sa contract readback

Mula rito, maaari mong:

- **I-download ang proof receipt:** JSON file na may detalye ng proof.
- **Buksan ang public verification:** `/verify?hash=…&network=…`, na gumagana nang walang account.

## Pag-edit pagkatapos ng attestation

Kapag na-edit mo ang report na na-attest na, minimarkahan ito ng INIT.AI bilang **Edited since the last attestation**. **Outdated** na ang report sa Reports list hanggang i-attest mo ang bagong bersyon.

Ang pag-attest sa updated na report ay nagtatala ng bagong bersyon na naka-link sa nakaraang digest. Walang naka-overwrite on-chain; pinapanatili ng chain ang revision trail. Maaaring lumitaw ang **Pending signature** state kapag hindi pa tapos ang pag-sign sa wallet; may notice ang app para ma-resume o ma-discard ito.

## Ano ang pinapatunayan ng proof, at ano ang hindi

| Pinapatunayan ng attestation | Hindi pinapatunayan ng attestation |
| --- | --- |
| Na-execute ang transaksyon sa Stellar Testnet sa partikular na ledger time | Kawastuhan ng siyensya ng heat o canopy data |
| May partikular na wallet na nagsumite ng digest | Totoong pagkakakilanlan ng signer |
| Hindi nagbago ang content ng report mula noong attestation (tumutugma pa rin ang digest) | Na awtorisado ng LGU ang wallet o signer |
| Nagbubunga ng ibang digest ang anumang pag-edit mamaya (tamper-evidence) | Pag-endorso o official certification ng gobyerno |

> **Terminolohiya:** Ginagamit ng INIT.AI ang terminong **wallet-submitted attestation**. Huwag kailanman basahin ang confirmed proof bilang "official LGU-certified report."

## Ano ang nananatiling off-chain

Hindi kailanman napupunta on-chain ang content ng report, title ng report, pangalan ng barangay, coordinates, GeoJSON, imagery, reporting period, at LGU identifier. Ang digest, opaque report reference, submitter address, ledger time, at opsyonal na previous hash lang ang itinatala.

## Mga kaugnay na pahina

- [Reports](/docs/fil/reports/): paggawa at pag-edit sa report na i-attest.
- [Transactions](/docs/fil/transactions/): kasaysayan ng naka-link na wallet at attestation attempt.
- [I-verify ang proof](/docs/fil/verify-a-proof/): public verification nang hindi naka-sign in.
