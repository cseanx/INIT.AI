---
title: Mga source ng data at limitasyon
description: Ano ang sinusukat ng INIT.AI, aling dataset ang bumubuo sa bawat pahina, at aling value ang sadyang hindi available.
---

Dinisenyo ang INIT.AI para maging malinaw tungkol sa kahulugan ng mga numero nito. Kinokolekta ng pahinang ito ang mga source ng data, depinisyon, at limitasyong umiiral sa buong workspace.

## Ang Quezon City pilot snapshot

Nagmumula sa isang 8-day Quezon City snapshot ang totoong hotspot at canopy metric:

- **Satellite land-surface temperature:** NASA MODIS Aqua `MYD11A2` daytime LST, 8-day composite, mula sa raw Kelvin product.
- **Clear-sky filtering:** kailangang pumasa ang mga pixel sa `QC_Day` mandatory-quality at LST-error checks. Kailangan ng barangay ng hindi bababa sa **30% valid pixels** para makakuha ng reading; kung hindi, ire-report ito bilang missing data sa halip na i-estimate.
- **Barangay boundaries:** 142 PSA/NAMRIA barangay mula sa `faeldon/philippines-json-maps`, itinuturing na indicative boundaries.
- **Canopy at land cover:** ESA WorldCover 2021 tree, built-up, at iba pang land-cover fraction.
- **Barangay reading:** ang 90th-percentile (p90) daytime LST sa mga valid na 1 km pixel na bumabagtas sa barangay.
- **Resolution:** 1 km satellite pixel. Ang barangay value ay zonal summary ng mga pixel na iyon, hindi barangay-level sensor.
- **Severity:** city quantile ng p90 LST para sa kasalukuyang snapshot. Inilalarawan ng "critical", "high", at "moderate" ang snapshot na ito kaugnay ng Quezon City. Hindi ang mga ito ang absolute health o regulatory standard.
- **Provenance:** may SHA-256 `snapshot_hash` ang bawat snapshot. Pinipin ng mga report ang period, method version, at hash na pinagmulan ng kanilang metric.

Nire-refresh ang snapshot ng backend job; ine-serve ng API ang pinakabagong persisted snapshot, at bumabalik ang frontend sa bundled copy kapag kailangan. Kapag luma na ang snapshot, may amber banner na nagsasabi nito.

## Mga layer ng Heat Map

Totoong NASA GIBS imagery ang LST overlay ng Heat Map:

- Platform: **MODIS Aqua**, **MODIS Terra**, at **VIIRS NOAA-20**
- Cadence: **Daily** at **8-day** composite
- Mode: **Day** at **Night** pass
- Resolution: **1 km**
- Kulay: mga published LST bin ng NASA, naka-render sa INIT.AI **10–40 °C** scale
- Latency: karaniwang tatlo hanggang apat na araw ang luma ng daily product kumpara sa totoong oras; mga dalawang linggo naman ang 8-day composite

Ang temperatura sa popup ay binabasa mula sa nakikitang 1 km color bin. Ang cloud o ocean gap ay **No retrieval** ang nakalagay sa halip na estimate. Nagbubukas ang mapa sa pinakabagong petsa na may malinaw na city retrieval para sa napiling platform, mode, at cadence.

## Mga lungsod

Saklaw ng city selector ang Quezon City, Manila, Pasig, at Caloocan. **Quezon City lang** ang may totoong hotspot, canopy, at mitigation snapshot sa pilot na ito. Ang ibang lungsod ay may malinaw na unavailable state; hindi kinokopya ng INIT.AI ang reading ng Quezon City sa kanila.

## Ano ang sadyang hindi available

Sinasabi ng interface ang mga gap na ito sa halip na punuan ng gawa-gawang numero:

- **Five-year canopy change:** isang kasalukuyang land-cover epoch (ESA WorldCover 2021) lang ang naka-load
- **Population exposure**
- **Hourly temperature**
- **Verified cooling estimates** para sa mga interbensyon
- **Barangay sensor networks:** satellite pixel lang ang ginagamit ng pilot
- **Nationwide live hotspots** sa labas ng Quezon City
- **Hotspot at canopy snapshot ng ibang lungsod**

## Logic ng Mitigation

**Rule-based** ang mga mitigation recommendation mula sa nasusukat na p90 heat, tree cover, at built-up share. Mga rekomendasyon ang mga ito, hindi tracked project, at wala pang verified cooling model na nakakabit.

## Stellar proof layer

- Ginagamit ang Stellar para sa verification, hindi bilang pangunahing database.
- Nasa **Stellar Testnet** ang live contract; walang Mainnet contract na naka-deploy para sa build na ito.
- SHA-256 report digest, opaque report reference, submitter address, ledger time, at opsyonal na previous hash lang ang itinatala ng attestation.
- Nananatiling off-chain ang content ng report, pangalan ng lugar, coordinates, GeoJSON, imagery, period, at LGU identifier.
- Ang mga attestation ay **wallet-submitted** at hindi nagpapahiwatig ng LGU certification o audit.

## Tapat na label

- Ang **TESTNET DEMO** ay nangangahulugang gumagamit ng Stellar Testnet ang prototype.
- Ang **Prototype module** ay nangangahulugang preview lang ang screen, tulad ng [Climate Intelligence](/docs/fil/climate-intelligence/).
- Ang gitling o malinaw na "unavailable" message ay nangangahulugang walang nasusukat na value. Hindi ito estimate na zero.
