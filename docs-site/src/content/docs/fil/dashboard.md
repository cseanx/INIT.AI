---
title: Dashboard
description: Basahin ang heat briefing ng napiling LGU, pinakamainit na barangay, summary metrics, priority hotspots, at canopy-versus-heat chart.
---

Ang Dashboard ang LGU overview. Pinagsasama nito ang pinakabagong 8-day snapshot ng napiling lungsod o munisipalidad sa isang pahinang madaling tingnan at dinadala ka nito sa mas malalim na pagsusuri.

![INIT.AI Dashboard na nagpapakita ng LGU heat briefing, summary cards, priority hotspots, at canopy-versus-heat chart](../../../assets/screenshots/dashboard.webp)

## Hero: ang heat briefing

Nangunguna ang hero sa **“{LGU} heat briefing”** at buod na **“Latest usable 8-day land-surface temperature and canopy snapshot.”** May dalawang shortcut sa ibaba:

- **Open Heat Map:** lilipat sa spatial atlas view.
- **Plan mitigation:** bubuksan ang Mitigation page para sa napiling LGU.

Ipinapakita ng status row ang snapshot freshness badge (halimbawa, **Latest usable snapshot · 4d ago**), ang 8-day period, at kung ilang barangay ang may valid reading. May amber banner kapag stale ang snapshot.

Sa kanan, itinatampok ng hero ang pinakamainit na barangay sa kasalukuyang snapshot:

- Pangalan ng barangay at severity badge (halimbawa, **CRITICAL HOTSPOT**), na may markang **City-relative**.
- Ang 90th-percentile daytime land-surface temperature sa °C, bilang ng valid na 1 km pixel, at sample confidence.
- Marker sa fixed na **28–42 °C** surface-temperature scale.
- Pagbabago kumpara sa nakaraang 8-day period kung mayroon, at ang WorldCover 2021 reference canopy share.
- **Inspect [barangay]:** binubuksan ang [Hotspots](/docs/fil/hotspots/) na naka-filter na sa barangay na iyon.

## Ang apat na summary card

| Card | Ipinapakita | Paano basahin |
| --- | --- | --- |
| **Mean p90 Surface Temp** | Mean ng p90 surface temperature ng mga barangay sa snapshot. | Inihahambing ng delta ang kasalukuyang 8-day period sa nakaraan. |
| **Active Hotspots** | Bilang ng barangay na nasa o lampas sa moderate, high, o critical p90 thresholds ng LGU. | Relatibo ang pagbabago sa nakaraang 8-day snapshot. |
| **Sentinel-2 Canopy Proxy · {year}** | Area-weighted na Sentinel-2 dry-season canopy proxy mean para sa pinakabagong taon. | Inihahambing ng delta sa 2021 proxy baseline; screening estimate ito, hindi verified tree loss. |
| **Residents in Hotspot Barangays** | WorldPop 2020 residents sa mga hotspot barangay. | Ipinapakita ng sub-label ang bahagi ng kabuuang residents ng LGU; area-based estimate ito, hindi census o health-risk count. |

May **Method notes & caveats** disclosure sa ibaba ng cards na naglilista ng thresholds, sample rules, at pagkakaiba ng sources (kasama ang WorldCover 2021 reference canopy mean, na hiwalay na paraan mula sa Sentinel-2 proxy).

## Priority hotspot at canopy

Sa ibaba ng mga card:

- **Priority Hotspots** ay naglilista ng mga barangay na may pinakamataas na priority, kasama ang temperatura, driver summary, at residents exposed. Binubuksan ng **View all hotspots** ang buong pahina ng [Hotspots](/docs/fil/hotspots/).
- **Canopy vs Heat** ay naglalagay ng tree-cover share ng barangay laban sa surface temperature. Hindi proof ng causation ang correlation; basahin ito kasama ng mga pahina ng hotspot at mitigation.

## Kapag hindi available ang snapshot

- Kapag hindi ma-load ang API at bundled snapshot, may error banner ang pahina at unavailable ang values sa halip na estimate.
- Ang mga hindi supported na LGU ay may malinaw na unavailable state sa halip na hiramin ang reading ng ibang LGU.

## Mga kaugnay na pahina

- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): mga depinisyon, sample rules, at ano ang nananatiling unavailable.
- [Heat Map](/docs/fil/heat-map/): tingnan kung saan nakapuwesto ang mga numero sa mapa.
- [Reports](/docs/fil/reports/): gawing report ang kasalukuyang snapshot nang may provenance.
