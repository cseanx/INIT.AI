---
title: Canopy Analysis
description: Tuklasin ang 2019–2026 Sentinel-2 canopy proxy, ihambing ang dalawang taon, i-inspect ang barangay, at basahin ang validation caveats.
---

Ang Canopy Analysis ay ang Sentinel-2 annual canopy proxy explorer para sa napiling LGU. Nagko-compare ito ng dalawang dry-season na taon mula 2019–2026 kasama ang ESA WorldCover 2021 reference map at kasalukuyang heat snapshot.

![Canopy Analysis explorer na may summary metrics, year controls, mapa, inspector, at validation card](../../../assets/screenshots/canopy-analysis.webp)

## Mga summary metric

Inilalarawan ng apat na metric sa itaas ang aktibong comparison:

| Metric | Ipinapakita |
| --- | --- |
| **Canopy proxy cover · {year}** | Area-weighted mean ng barangay Sentinel-2 dry-season canopy proxy estimates para sa comparison year. |
| **Proxy change · {base}→{compare}** | Pagbabago sa area-weighted mean proxy sa pagitan ng dalawang napiling taon, kasama ang bilang ng barangay na bumaba, tumaas, at hindi nagbago. |
| **Proxy tree area · {year}** | Area-weighted na tinatayang canopy area sa ektarya para sa comparison year. Screening estimate, hindi tree inventory. |
| **2021 proxy check** | Region-wide validation ng 2021 proxy laban sa WorldCover 2021 tree cover: MAE sa percentage points, correlation (r), at bilang ng barangay na nava-validate. |

## Pagpili ng taon at layer

- Pumili ng **Baseline year** at **Comparison year** mula 2019–2026, o gamitin ang **1 yr**, **3 yr**, **5 yr**, at **Max** quick-range presets.
- Ilipat ang **Map layer** sa pagitan ng **Cover · {comparison year}** at **Change · {base}→{compare}**.
- Gamitin ang **Export CSV** para i-download ang kasalukuyang filtered table kasama ang dalawang taon at change value.

## Mapa at inspector

Ipinapakita ng clickable barangay choropleth ang proxy cover para sa comparison year o proxy change sa pagitan ng dalawang taon. Nananatiling hatched/unavailable ang mga barangay-year na walang data sa halip na i-impute. May zoom in, zoom out, at reset view ang mapa.

Pumili ng barangay sa mapa o table para buksan ang detail panel nito:

- Pangalan ng barangay, PSGC, at kung proxy loss o gain ang napiling comparison.
- Canopy proxy value para sa comparison year at change mula sa baseline year.
- WorldCover 2021 reference tree-cover share (hiwalay na paraan, ipinapakita para sa paghahambing).
- WorldPop 2020 residents exposed estimate.
- Annual 2019–2026 proxy bar chart, na may **Show values** para sa exact na numero.
- Shortcut papunta sa [Mitigation](/docs/fil/mitigation/) page para sa barangay na iyon.

## Barangay table

Naglilista ang table ng lahat ng barangay na may search, filter menu (all, priority areas, losing, gaining, unchanged, unavailable comparison), sorting (largest change, highest/lowest cover, name), at pagination. Ipinapakita ng rows ang baseline at comparison values, change, WorldCover reference, at priority markers.

## Validation, method, at land cover

- Ipinapakita ng **Proxy Validation & Method** ang 2021 pixel F1, precision, recall, barangay MAE, mean bias, correlation, threshold, scene coverage kada taon, at annual observation coverage.
- Ipinapakita ng **Land Cover Composition** ang WorldCover 2021 reference breakdown para sa LGU (built-up, tree cover, at iba pang naka-map na klase).

> **Mag-ingat:** **Ang Sentinel-2 canopy proxy ay screening estimate, hindi verified tree loss o gain.** Saklaw nito ang dry seasons ng 2019–2026 sa 40 m na may threshold na naka-calibrate sa WorldCover 2021 sa loob ng bawat pilot region; kasama sa year-to-year shifts ang phenology, atmosphere, at cloud-mask noise. Nananatiling reference tree-cover map ang WorldCover 2021 para sa heat, hotspot, at priority metrics. Mataas ang positive bias ng Oriental Mindoro validation (nasa itaas ng WorldCover ang proxy levels), kaya ihambing ang mga taon sa loob ng proxy series sa halip na ituring ang levels bilang census tree cover.

May sariling snapshot ang bawat supported na LGU sa NCR at Oriental Mindoro. Ang mga hindi supported na LGU ay may malinaw na unavailable state; walang hiram na value na ipinapakita.

## Mga kaugnay na pahina

- [Mitigation](/docs/fil/mitigation/): mga interbensyong niraranggo mula sa heat at canopy data.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): mga source dataset at proxy caveats.
