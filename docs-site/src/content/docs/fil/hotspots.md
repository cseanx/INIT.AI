---
title: Hotspots
description: I-filter, hanapin, at basahin ang ranked na barangay hotspot ng napiling LGU at ang detail rail nito.
---

Ginagawang ranked na working list ng Hotspots ang pinakabagong 8-day snapshot ng napiling LGU. Kasama ang bawat na-detect na above-median barangay; para sa mabilisang pag-scan ang list, habang ibinibigay ng rail sa kanan ang detalye ng napiling reading.

![Hotspots page na may ranked list, filters, at detail rail ng napiling barangay](../../../assets/screenshots/hotspots.webp)

## Ang ranked list

Ipinapakita ng bawat row ang:

- City rank (palaging batay sa buong city ranking, kahit may filter)
- Severity dot
- Pangalan ng barangay at maikling heat driver
- p90 surface temperature sa kulay ng severity

Gamitin ang mga control sa itaas ng list para paikliin ito:

- **Severity filter:** All, Critical, High, o Moderate, kasama ang bilang para sa kasalukuyang snapshot.
- **Search:** tumutugma sa pangalan ng barangay o text ng driver. Naka-store ang search term sa URL bilang `?q=…`, kaya mabubuksan ng **Inspect hotspot** link sa Dashboard ang naka-filter na view.
- **Sort:** lumilipat sa pagitan ng hottest-first at coolest-first.

Nag-i-scroll ang list sa loob ng panel nito sa lahat ng lapad, kaya nananatiling nakaangkla ang pahina habang dumadaan ka sa maraming barangay.

## Ang detail rail

Piliin ang kahit anong row para buksan ang reading nito. Kasama sa rail ang:

- Pangalan ng barangay, severity badge, at malaking p90 surface temperature
- Sample context: valid na 1 km pixel at confidence
- Canopy share, built-up share, at area kung available
- Pagbabago mula sa nakaraang period kapag may naunang snapshot
- Ang pangunahing heat driver
- Mga mungkahing interbensyon na naka-link sa logic ng [Mitigation](/docs/fil/mitigation/)
- Ang susunod na mas mainit at mas malamig na barangay sa city ranking, para ma-step through ang distribution

## Relatibo sa lungsod ang severity

Ang severity label ay quantile ng **kasalukuyang snapshot ng napiling LGU**, hindi absolute health standard. Ang isang "critical" na barangay ay critical kaugnay ng distribution ng LGU na iyon sa 8-day window na iyon. Gamitin ang mga label para unahin ang pagtuon, hindi bilang medical o regulatory threshold.

## Coverage at missing data

- May sariling totoong snapshot ang bawat supported na LGU sa NCR at Oriental Mindoro. Ang mga hindi supported na LGU ay may **Hotspot pilot** unavailable card; walang hiram na reading.
- Ang mga barangay na may hindi bababa sa **30% valid clear-sky pixels** lang ang nakakakuha ng reading. Ang iba ay ire-report bilang missing data sa halip na i-estimate.
- Binubuod ng barangay reading ang 1 km satellite pixels. Hindi ito barangay-level sensor reading, at hindi dapat basahin na ganoon.

## Mga kaugnay na pahina

- [Heat Map](/docs/fil/heat-map/): tingnan ang hotspot layer sa konteksto ng mapa.
- [Mitigation](/docs/fil/mitigation/): mga interbensyon mula sa hotspot at canopy snapshot.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): ang buong method at mga caveat.
