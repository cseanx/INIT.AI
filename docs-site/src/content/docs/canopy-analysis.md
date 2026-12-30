---
title: Canopy Analysis
description: Read current tree cover, land cover composition, low-canopy barangays, and priority zones.
---

Canopy Analysis shows how much tree cover and built-up surface each part of the selected LGU has, using ESA WorldCover 2021 reference land-cover data and the separate 2019–2026 Sentinel-2 canopy proxy paired with the current hotspot snapshot.

![Canopy Analysis page with tree cover stats, land-cover composition, and low-canopy barangays](../../assets/screenshots/canopy-analysis.webp)

## Summary cards

| Card | What it shows |
| --- | --- |
| **Tree Cover Area** | Total mapped tree-cover area in hectares for the city. |
| **Canopy Coverage** | City mean tree-cover share, with the count of barangays covered. |
| **Impervious Surface** | Area-weighted built-up share across all barangays. |

All three describe the **current** land-cover baseline. They are not a historical trend.

## Land cover composition

The **Land Cover Composition** donut breaks the city into mapped classes such as tree cover, built-up land, bare soil, water, and grassland. It is labeled **City-wide · ESA WorldCover 2021**.

An insight strip beneath the chart restates the city's built-up and tree-cover shares and points to the lowest-cover barangays.

## Lowest tree cover by barangay

The bar chart ranks the barangays with the least tree cover. Use it to spot where replanting or shade interventions would reach the most exposed areas, then compare those barangays with their heat readings on [Hotspots](/docs/hotspots/).

## Priority zones

The **Priority Zones** panel lists low-canopy barangays that also appear in the snapshot's mitigation recommendations. Each entry shows:

- Tree-cover percentage
- Priority level (Critical or High)
- p90 surface temperature
- A link to inspect the barangay

## What is not available

> **Caution:** **The Sentinel-2 canopy proxy is a screening estimate, not verified tree loss.** It covers 2019–2026 dry seasons at 40 m with a threshold calibrated against WorldCover 2021; year-to-year shifts include phenology, atmosphere, and cloud-mask noise. WorldCover 2021 remains the reference tree-cover map.

All supported NCR and Oriental Mindoro LGUs have their own snapshots. Unsupported LGUs show an explicit unavailable state; no borrowed values are displayed.

## Related pages

- [Mitigation](/docs/mitigation/): the interventions ranked from heat and canopy data.
- [Data sources & limits](/docs/data-and-limits/): source datasets and the epoch caveat.
