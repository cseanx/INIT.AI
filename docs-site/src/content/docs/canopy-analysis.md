---
title: Canopy Analysis
description: Explore the 2019–2026 Sentinel-2 canopy proxy, compare two years, inspect barangays, and read validation caveats.
---

Canopy Analysis is the Sentinel-2 annual canopy proxy explorer for the selected LGU. It compares two dry-season years from 2019–2026 alongside the ESA WorldCover 2021 reference map and the current heat snapshot.

![Canopy Analysis explorer with summary metrics, year controls, map, inspector, and validation card](../../assets/screenshots/canopy-analysis.webp)

## Summary metrics

The four metrics at the top describe the active comparison:

| Metric | What it shows |
| --- | --- |
| **Canopy proxy cover · {year}** | Area-weighted mean of barangay Sentinel-2 dry-season canopy proxy estimates for the comparison year. |
| **Proxy change · {base}→{compare}** | Change in the area-weighted mean proxy between the two selected years, with counts of barangays lower, higher, and unchanged. |
| **Proxy tree area · {year}** | Area-weighted estimated canopy area in hectares for the comparison year. Screening estimate, not a tree inventory. |
| **2021 proxy check** | Region-wide validation of the 2021 proxy against WorldCover 2021 tree cover: MAE in percentage points, correlation (r), and the number of barangays validated. |

## Choosing years and layers

- Choose any **Baseline year** and **Comparison year** from 2019–2026, or use the **1 yr**, **3 yr**, **5 yr**, and **Max** quick-range presets.
- Switch the **Map layer** between **Cover · {comparison year}** and **Change · {base}→{compare}**.
- Use **Export CSV** to download the current filtered table with both years and the change value.

## Map and inspector

The clickable barangay choropleth shows proxy cover for the comparison year or proxy change between the two years. Missing barangay-years stay hatched/unavailable instead of being imputed. The map supports zoom in, zoom out, and reset view.

Select a barangay on the map or in the table to open its detail panel:

- Barangay name, PSGC, and whether the selected comparison is a proxy loss or gain.
- Canopy proxy value for the comparison year and change from the baseline year.
- WorldCover 2021 reference tree-cover share (a separate method, shown for comparison).
- WorldPop 2020 residents exposed estimate.
- An annual 2019–2026 proxy bar chart, with **Show values** for exact numbers.
- A shortcut to the [Mitigation](/docs/mitigation/) page for that barangay.

## Barangay table

The table lists all barangays with search, a filter menu (all, priority areas, losing, gaining, unchanged, unavailable comparison), sorting (largest change, highest/lowest cover, name), and pagination. Rows show the baseline and comparison values, change, WorldCover reference, and priority markers.

## Validation, method, and land cover

- **Proxy Validation & Method** reports 2021 pixel F1, precision, recall, barangay MAE, mean bias, correlation, threshold, scene coverage by year, and annual observation coverage.
- **Land Cover Composition** shows the WorldCover 2021 reference breakdown for the LGU (built-up, tree cover, and other mapped classes).

> **Caution:** **The Sentinel-2 canopy proxy is a screening estimate, not verified tree loss or gain.** It covers 2019–2026 dry seasons at 40 m with a threshold calibrated against WorldCover 2021 within each pilot region; year-to-year shifts include phenology, atmosphere, and cloud-mask noise. WorldCover 2021 remains the reference tree-cover map for heat, hotspot, and priority metrics. The Oriental Mindoro validation has a high positive bias (proxy levels run above WorldCover), so compare years within the proxy series rather than treating levels as census tree cover.

All supported NCR and Oriental Mindoro LGUs have their own snapshots. Unsupported LGUs show an explicit unavailable state; no borrowed values are displayed.

## Related pages

- [Mitigation](/docs/mitigation/): interventions ranked from heat and canopy data.
- [Data sources & limits](/docs/data-and-limits/): source datasets and proxy caveats.
