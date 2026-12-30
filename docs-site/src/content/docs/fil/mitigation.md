---
title: Mitigation
description: Basahin ang mga rule-based na rekomendasyon sa interbensyon mula sa nasusukat na heat, tree cover, at built-up share.
---

Ginagawang ranked list ng mga mungkahing interbensyon ng Mitigation ang kasalukuyang snapshot ng napiling LGU. Ito ang pahinang "ano ang susunod nating gagawin?" pagkatapos ng hotspot at canopy analysis.

![Mitigation page na may summary ng rekomendasyon at ranked na intervention row](../../../assets/screenshots/mitigation.webp)

## Ano ang ipinapakita ng pahina

Sa itaas ng **Recommended Interventions**, may apat na summary figure na nagbabalangkas sa list:

- **Interventions:** kabuuang rekomendasyon sa snapshot, niraranggo ayon sa heat at canopy
- **Critical priority:** ilan ang naka-markang critical priority
- **Barangays covered:** mga barangay na may hindi bababa sa isang mungkahing aksyon
- **Evidence basis:** hotspot + canopy, rule-based na ranking

Nakikita ang snapshot period sa header ng panel, at ang snapshot hash ay nasa ibaba ng list para masubaybayan mo ang mga rekomendasyon pabalik sa source data nito.

## Pagbasa sa isang rekomendasyon

Naglalaman ang bawat row ng:

- Icon ng kategorya: tree canopy o built environment
- Aksyon at pangalan ng barangay (halimbawa, tree-canopy action para sa low-cover na barangay)
- Maikling rationale mula sa snapshot
- Priority tag: **Critical priority** o **High priority**
- Tree-cover share at built-up share
- p90 surface temperature sa °C at lawak ng barangay sa ektarya
- **Inspect:** binubuksan ang [Hotspots](/docs/fil/hotspots/) na naka-filter sa barangay na iyon

## Ano ang mga rekomendasyong ito, at ano ang hindi

> **Mahalaga:** Ang mga ito ay **rekomendasyon, hindi tracked project**. Wala pang verified cooling model na nakakabit, kaya nasusukat na heat, tree cover, at built-up share lang ang batayan ng ranking. Hindi sinasabi ng INIT.AI na ang partikular na interbensyon ay magpapalamig sa isang lugar ng partikular na bilang ng degree.

## Coverage

Ang totoong rekomendasyon ay mula sa hotspot at canopy snapshot ng napiling LGU. May sariling snapshot ang bawat supported na LGU sa NCR at Oriental Mindoro; ang mga hindi supported na LGU ay may malinaw na unavailable state. Hindi nanghihiram ng aksyon ang INIT.AI mula sa ibang LGU.

## Mga kaugnay na pahina

- [Canopy Analysis](/docs/fil/canopy-analysis/): ang mga low-canopy zone sa likod ng maraming planting recommendation.
- [Hotspots](/docs/fil/hotspots/): ang heat reading na nagtatakda ng priority.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): bakit hindi pa ipinapakita ang cooling estimate.
