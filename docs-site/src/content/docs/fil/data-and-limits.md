---
title: Mga source ng data at limitasyon
description: Ano ang sinusukat ng INIT.AI, aling dataset ang gumagana sa bawat pahina, at aling value ang sadyang hindi available.
---

Idinisenyo ang INIT.AI para maging malinaw tungkol sa kahulugan ng mga numero nito. Kinokolekta ng pahinang ito ang mga source ng data at depinisyon na tumatakbo sa buong workspace.

## Ang NCR at Oriental Mindoro pilot snapshots

Ang totoong hotspot at canopy metric ay mula sa isang 8-day snapshot kada LGU sa lahat ng 17 LGU ng Metro Manila (NCR) at lahat ng 15 LGU ng Oriental Mindoro — 32 LGU at 2,141 barangay sa kabuuan:

- **Satellite land-surface temperature:** NASA MODIS Aqua `MYD11A2` daytime LST, 8-day composite, mula sa raw Kelvin product.
- **Clear-sky filtering:** kailangang pumasa ang pixels sa `QC_Day` mandatory-quality at LST-error checks. Kailangan ng barangay ng hindi bababa sa **30% valid pixels** para makakuha ng reading; kung hindi, ire-report ito bilang missing data sa halip na i-estimate.
- **Barangay boundaries:** 2,141 PSA/NAMRIA barangay (1,715 sa NCR at 426 sa Oriental Mindoro) mula sa `faeldon/philippines-json-maps`, itinuturing na indicative boundaries.
- **Canopy reference at proxy:** Ang ESA WorldCover 2021 v200 ang reference map para sa tree at built-up fractions. May hiwalay na Sentinel-2 L2A dry-season (January–May) canopy proxy para sa 2019–2026 sa 40 m, na may isang threshold na naka-calibrate sa WorldCover 2021 at nava-validate sa loob ng bawat pilot region. Ang proxy values ay screening estimates, hindi verified tree loss o gain.
- **Population exposure:** WorldPop 2020 UN-adjusted constrained 100 m estimates, area-weighted sa barangay polygons at pinangkat ayon sa p90 severity class ng bawat barangay. Area-based estimate ito, hindi census o health-risk estimate.
- **Barangay reading:** ang 90th-percentile (p90) daytime LST sa mga valid na 1 km pixel na bumabagsak sa barangay.
- **Resolution:** 1 km satellite pixels. Ang barangay value ay zonal summary ng mga pixel na iyon, hindi barangay-level sensor.
- **Severity:** LGU quantiles ng p90 LST para sa kasalukuyang snapshot. Inilalarawan ng "critical", "high", at "moderate" ang snapshot na ito kaugnay ng napiling lungsod o munisipalidad. Hindi ang mga ito ang absolute health o regulatory standards.
- **Provenance:** may SHA-256 `snapshot_hash` ang bawat snapshot. Nakapin sa period, method version, at hash na gumawa ng metrics ang mga report.

Nire-refresh ang snapshots ng backend jobs; ang API ang nagse-serve ng pinakabagong persisted snapshot kada LGU, at ang frontend ay may bundled copy bilang fallback. Kapag stale ang snapshot, may amber banner na nagsasabi nito.

## Heat Map layers

Ang Heat Map LST overlay ay totoong NASA GIBS imagery:

- Platforms: **MODIS Aqua**, **MODIS Terra**, at **VIIRS NOAA-20**
- Cadence: **Daily** at **8-day** composites
- Modes: **Day** at **Night** passes
- Resolution: **1 km**
- Colors: NASA's published LST bins na naka-render sa INIT.AI **10–40 °C** scale
- Latency: ang daily product ay karaniwang tatlo hanggang apat na araw ang lag; ang 8-day composite ay mga dalawang linggo

Ang popup temperature ay mula sa nakikitang 1 km color bin. Ang cloud o ocean gaps ay nagpapakita ng **No retrieval** sa halip na estimate. Nagbubukas ang mapa sa pinakabagong petsa na may malinaw na retrieval para sa napiling platform, mode, at cadence.

## Coverage

Saklaw ng selector ang lahat ng 17 LGU ng Metro Manila (NCR) at lahat ng 15 LGU ng Oriental Mindoro. Ang Quezon City ang default demo dataset. May sariling totoong snapshot ang bawat supported na LGU; hindi nanghihiram ang INIT.AI ng reading mula sa ibang lungsod o munisipalidad. Ang mga hindi supported na LGU ay may malinaw na unavailable state.

## Sadyang hindi available

Sinasabi ng interface ang mga gap na ito sa halip na lagyan ng gawa-gawang numero:

- **Hourly o air temperature, humidity, at forecast:** satellite land-surface temperature lang ang ipinapakita
- **Verified cooling estimates o cooling-per-peso** para sa interbensyon
- **Verified tree loss o canopy sa labas ng 2019–2026 Sentinel-2 proxy**, at tree species, height, o health
- **Barangay sensor networks:** satellite pixels at modeled population estimates lang ang gamit ng pilot
- **Nationwide coverage:** limitado sa NCR at Oriental Mindoro ang live hotspots
- **Official LGU certification o endorsement**

## Mitigation logic

Ang mitigation recommendations ay **rule-based** mula sa measured p90 heat, tree cover, built-up share, at residents exposed. Puwede ring i-track ng teams ang interventions na may status, budget, owner, at dates. Hindi naka-modelo ang cooling impact at cost-effectiveness.

## Stellar proof layer

- Ginagamit ang Stellar para sa verification, hindi bilang pangunahing database.
- Nasa **Stellar Testnet** ang live contract; walang Mainnet contract na naka-deploy para sa build na ito.
- Ang attestations ay nagtatala lang ng SHA-256 report digest, opaque report reference, submitter address, ledger time, at optional previous hash.
- Nananatili off-chain ang report content, place names, coordinates, GeoJSON, imagery, periods, at LGU identifiers.
- Ang attestations ay **wallet-submitted** at hindi nagpapahiwatig ng LGU certification o audit.

## Honest labels

- Ang **TESTNET DEMO** ay nangangahulugang gumagamit ng Stellar Testnet ang prototype.
- Ang **Prototype module** ay nangangahulugang preview ang screen o may bahaging hindi available.
- Ang dash o malinaw na "unavailable" message ay nangangahulugang walang measured value. Hindi ito estimate na zero.
