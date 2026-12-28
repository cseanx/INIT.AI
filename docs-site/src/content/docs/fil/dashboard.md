---
title: Dashboard
description: Basahin ang citywide heat summary, pinakamainit na barangay, mahahalagang metric, priority hotspot, at canopy-versus-heat chart.
---

Ang Dashboard ang citywide overview. Pinagsasama nito ang pinakabagong 8-day snapshot ng Quezon City sa isang pahinang madaling tingnan at dinadala ka nito sa mas malalim na pagsusuri.

![INIT.AI Dashboard na nagpapakita ng city overview, stats, priority hotspots, at canopy-versus-heat chart](../../../assets/screenshots/dashboard.webp)

## Hero: ang headline reading

Nangunguna ang hero sa **Monitor. Analyze. Mitigate.** at dalawang shortcut:

- **Open Heat Map:** lilipat sa spatial view.
- **Review Hotspots:** lilipat sa ranked barangay list.

Sa kanan, itinatampok ng hero ang pinakamainit na barangay sa kasalukuyang snapshot:

- Pangalan ng barangay at severity (halimbawa, **CRITICAL HOTSPOT**).
- Ang 90th-percentile daytime land-surface temperature sa °C.
- Ilang valid na 1 km pixel ang pinagbatayan ng reading at ang sample confidence.
- Marker sa **City Scale** (28–42 °C) para makita kung saan ito nakapuwesto kumpara sa distribution ng lungsod.
- Ang pagbabago kumpara sa nakaraang 8-day period, kung mayroon, at ang canopy share ng barangay.
- **Inspect hotspot:** binubuksan ang [Hotspots](/docs/fil/hotspots/) na naka-filter na sa barangay na iyon.

> **Tandaan:** Nakalimbag ang snapshot period sa ilalim ng hero actions (halimbawa, start at end date ng 8-day composite). Kapag mas luma kaysa inaasahan ang snapshot, may amber banner na nagpapaalala na kailangan na itong i-refresh.

## Ang apat na summary card

| Card | Ipinapakita | Paano basahin |
| --- | --- | --- |
| **Avg. Surface Temp** | Mean ng p90 surface temperature ng mga barangay sa snapshot. | Inihahambing ng delta ang kasalukuyang 8-day period sa nakaraan. |
| **Active Hotspots** | Bilang ng barangay na na-detect bilang above-median hotspot. | Relatibo ang pagbabago sa nakaraang 8-day snapshot. |
| **Canopy Coverage** | City mean tree-cover share mula sa ESA WorldCover 2021. | Baseline ito ng kasalukuyang land cover, hindi trend. |
| **Barangays with Data** | Ilan sa 142 barangay ng lungsod ang pumasa sa clear-sky threshold. | Kailangan ng barangay ng hindi bababa sa 30% valid pixel para makakuha ng reading. |

Domain-aware ang kulay ng trend: negatibo (pula) ang tumataas na heat o mas maraming hotspot, habang positibo (mint) ang bumababang heat o mas kaunting hotspot.

## Priority hotspot at canopy

Sa ibaba ng mga card:

- **Priority Hotspots** ay naglilista ng mga barangay na may pinakamataas na priority, kasama ang temperatura at maikling buod ng driver. Binubuksan ng **View all** ang buong pahina ng [Hotspots](/docs/fil/hotspots/).
- **Canopy vs Heat** ay naglalagay ng tree cover ng barangay laban sa surface temperature. Sa Quezon City pilot, pababa ang relasyon: mas kaunting canopy ang kadalasang kasabay ng mas mataas na surface temperature. Hindi proof ng causation ang correlation; basahin ito kasama ng mga pahina ng hotspot at mitigation.

## Kapag hindi available ang snapshot

- Kapag hindi ma-load ang API o bundled snapshot, may banner na **No real snapshot could be loaded** at gitling ang values sa halip na estimate.
- Para sa mga lungsod maliban sa Quezon City, ipinapaliwanag ng hero na saklaw lang ng Quezon City ang hotspot metrics at may **Switch to Quezon City** button.

## Mga kaugnay na pahina

- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): mga depinisyon, sample rules, at ano ang nananatiling unavailable.
- [Heat Map](/docs/fil/heat-map/): tingnan kung saan nakapuwesto ang mga numero sa mapa.
- [Reports](/docs/fil/reports/): gawing report ang kasalukuyang snapshot nang may provenance.
