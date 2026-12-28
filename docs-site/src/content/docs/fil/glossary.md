---
title: Talasalitaan
description: Simpleng paliwanag sa mga terminong pang-data, mapa, at Stellar na ginagamit sa INIT.AI.
---

## Mga termino sa data at klima

**Land Surface Temperature (LST)**
Ang temperatura ng lupa na nakikita mula sa satellite, hindi ang temperatura ng hangin. Ini-uulat ng INIT.AI ang daytime LST sa degrees Celsius.

**p90 (90th percentile) LST**
Ang reading ng barangay ay ang 90th-percentile ng mga valid na 1 km LST pixel na bumabagtas dito. Kinakatawan nito ang mas mainit na dulo ng mga pixel sa lugar, hindi simpleng average.

**8-day composite**
Satellite temperature product na binubuo mula sa mga observation sa loob ng 8-day window. Nababawasan nito ang gaps dahil sa ulap kumpara sa isang daily pass.

**MODIS Aqua / MODIS Terra**
Mga satellite instrument ng NASA na nagbibigay ng land-surface temperature. Magkaiba ang overpass time ng Aqua at Terra.

**VIIRS NOAA-20**
Mas bagong satellite instrument ng NASA/NOAA na inaalok bilang karagdagang LST source sa Heat Map.

**NASA GIBS**
Ang Global Imagery Browse Services ng NASA, na nagbibigay ng satellite imagery tile na ipinapakita sa Heat Map.

**ESA WorldCover 2021**
Ang land-cover dataset sa likod ng kasalukuyang tree-cover, built-up, at iba pang land-cover share. Ang 2021 lang ang tanging epoch sa pilot na ito.

**1 km pixel**
Ang lawak ng lupa na kinakatawan ng isang satellite LST grid cell (mga 1 km × 1 km). Ang barangay value ay buod ng mga pixel na bumabagtas sa hangganan nito, hindi barangay sensor.

**Clear-sky filter / `QC_Day`**
Mga quality check na nag-aalis sa maulap o hindi mapagkakatiwalaang pixel. Ire-report lang ang barangay kapag hindi bababa sa 30% ng pixel nito ang pumasa bilang valid.

**Canopy / tree cover**
Ang bahagi ng lawak ng barangay na may mga puno ayon sa WorldCover. Hindi ito katulad ng green space o lahat ng vegetation.

**Built-up / impervious surface**
Land cover na pinangungunahan ng mga gusali at sementadong ibabaw, na kadalasang nag-iimbak at naglalabas ng mas maraming heat.

**Hotspot**
Isang above-median na barangay sa ranking ng lungsod sa kasalukuyang snapshot. Relatibo ang "hotspot" sa distribution ng lungsod sa pilot na ito.

**Severity (critical, high, moderate)**
Mga city-relative quantile class ng p90 LST. Tumutulong ang mga ito sa pag-prioritize; hindi ang mga ito ang absolute health o regulatory threshold.

**Snapshot**
Isang kumpletong 8-day analysis ng Quezon City na may period, method version, barangay value, at provenance hash. Nakapin sa isang snapshot ang mga pahina at report.

**Snapshot hash**
SHA-256 fingerprint ng snapshot data na ginagamit para ipakita kung aling input ang pinagmulan ng isang metric o report.

## Mga termino sa Stellar at proof

**Stellar**
Isang public blockchain network. Ginagamit ng INIT.AI ang Soroban smart-contract layer nito para itala ang mga proof ng report.

**Soroban**
Ang smart-contract platform ng Stellar. Sa Soroban tumatakbo ang attestation contract ng INIT.AI.

**Testnet / Mainnet**
Ang Testnet ay public practice network na walang totoong halaga; ang Mainnet ay production Stellar network. Sa **Testnet lang** nagtatala ng attestation ang prototype na ito.

**Contract ID**
Ang address ng attestation contract ng INIT.AI sa Stellar. Lumilitaw ito sa proof details at Stellar Expert links kasama ng proof.

**Report digest / SHA-256 hash**
64-character hexadecimal fingerprint ng canonical na content ng report. Kapag nagbago ang report, nagbabago ang digest. Ito ang ina-attest.

**Attestation**
Ang on-chain record na nagagawa kapag nagsusumite ang wallet ng report digest sa contract. Pinapatunayan ng attestation na umiral ang digest sa isang ledger time.

**Wallet-submitted attestation**
Ang eksaktong terminong ginagamit ng INIT.AI para sa attestation: may wallet na nagsumite ng digest. Hindi ito nangangahulugang may LGU na nag-review, nag-certify, o nag-endorso sa report.

**Transaction hash**
Ang 64-character identifier ng Stellar transaction na may dala ng attestation. Maaari itong hanapin sa Stellar Expert o sa public verifier.

**Ledger / ledger time**
Ang naka-order na record ng mga transaksyon sa Stellar at ang timestamp kung kailan isinama ang isang transaksyon. Ipinapakita ng proof panel ang ledger time ng confirmed attestation.

**Revision / previous digest**
Kapag na-edit at na-attest muli ang isang attested report, itinatala ng bagong attestation ang link sa nakaraang digest. Pinapanatili ng chain ang bawat bersyon.

**XDR (External Data Representation)**
Ang binary encoding ng Stellar para sa mga transaksyon. Naghahanda ang INIT.AI ng unsigned na transaksyon para sa wallet mo; ang wallet mo ang mag-sign nito nang lokal.

**Horizon**
Ang API ng Stellar para sa pagbasa ng network at transaction data. Sinusuri ng backend ng INIT.AI ang Horizon para i-verify ang sinasabing attestation transaction.

**Stellar Expert**
Block explorer para sa Stellar. Nagli-link ang proof panel sa transaksyon, wallet account, at contract sa Stellar Expert.

**Public proof index**
Sariling lookup ng INIT.AI sa mga naitalang attestation, na ginagamit kasama ng independiyenteng contract readback sa [I-verify ang proof](/docs/fil/verify-a-proof/) page.

**Proof receipt**
Naida-download na JSON file na nagbubuod sa confirmed proof: digest, transaction hash, wallet, contract, ledger time, at revision link.

## Mga termino sa produkto

**Prototype module**
Screen na ipinapakita para sa direksyon pero hindi pa konektado sa live processing, tulad ng [Climate Intelligence](/docs/fil/climate-intelligence/). Malinaw itong nila-label ng UI.

**Wallet-submitted vs LGU-certified**
Ang wallet-submitted proof ay cryptographic evidence ng isang submission. Ang LGU certification ay mangangailangan ng awtorisadong tao o institutional review process na hindi sinasabi ng prototype na ito.
