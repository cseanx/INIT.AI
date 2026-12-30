---
title: Canopy Analysis
description: Basahin ang kasalukuyang tree cover, land cover composition, low-canopy barangay, at priority zone.
---

Ipinapakita ng Canopy Analysis kung gaano karami ang tree cover at built-up surface sa bawat bahagi ng napiling LGU, gamit ang ESA WorldCover 2021 reference land-cover data at ang hiwalay na 2019–2026 Sentinel-2 canopy proxy na katambal ng kasalukuyang hotspot snapshot.

![Canopy Analysis page na may tree cover stats, land-cover composition, at low-canopy barangay](../../../assets/screenshots/canopy-analysis.webp)

## Mga summary card

| Card | Ipinapakita |
| --- | --- |
| **Tree Cover Area** | Kabuuang naka-map na tree-cover area sa ektarya para sa lungsod. |
| **Canopy Coverage** | City mean tree-cover share, kasama ang bilang ng barangay na saklaw. |
| **Impervious Surface** | Area-weighted built-up share sa lahat ng barangay. |

Inilalarawan ng tatlo ang **kasalukuyang** land-cover baseline. Hindi sila historical trend.

## Land cover composition

Hinahati ng **Land Cover Composition** donut ang lungsod sa mga naka-map na klase tulad ng tree cover, built-up land, bare soil, tubig, at grassland. Naka-label ito na **City-wide · ESA WorldCover 2021**.

May insight strip sa ilalim ng chart na inuulit ang built-up at tree-cover share ng lungsod at tumutukoy sa mga barangay na may pinakamababang cover.

## Pinakamababang tree cover ayon sa barangay

Nirarangkgo ng bar chart ang mga barangay na may pinakakaunting tree cover. Gamitin ito para makita kung saan maaabot ng replanting o shade intervention ang pinakamaraming exposed na lugar, pagkatapos ihambing ang mga barangay na iyon sa kanilang heat reading sa [Hotspots](/docs/fil/hotspots/).

## Priority zone

Inililista ng **Priority Zones** panel ang mga low-canopy barangay na lumilitaw rin sa mitigation recommendations ng snapshot. Ipinapakita ng bawat entry ang:

- Porsyento ng tree cover
- Priority level (Critical o High)
- p90 surface temperature
- Link para i-inspect ang barangay

## Ano ang hindi available

> **Mag-ingat:** **Ang Sentinel-2 canopy proxy ay screening estimate, hindi verified tree loss.** Saklaw nito ang dry seasons ng 2019–2026 sa 40 m na may threshold na naka-calibrate sa WorldCover 2021; kasama sa year-to-year shifts ang phenology, atmosphere, at cloud-mask noise. Nananatiling reference tree-cover map ang WorldCover 2021.

May sariling snapshot ang bawat supported na LGU sa NCR at Oriental Mindoro. Ang mga hindi supported na LGU ay may malinaw na unavailable state; walang hiram na value na ipinapakita.

## Mga kaugnay na pahina

- [Mitigation](/docs/fil/mitigation/): ang mga interbensyong niraranggo mula sa heat at canopy data.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): mga source dataset at ang caveat sa epoch.
