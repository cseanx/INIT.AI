---
title: Dashboard
description: Read the selected LGU's heat briefing, hottest barangay, summary metrics, priority hotspots, and canopy-versus-heat chart.
---

The Dashboard is the LGU overview. It combines the latest 8-day snapshot for the selected city or municipality into one glanceable page and routes you to deeper analysis.

![INIT.AI Dashboard showing the LGU heat briefing, summary cards, priority hotspots, and canopy-versus-heat chart](../../assets/screenshots/dashboard.webp)

## Hero: the heat briefing

The hero leads with **“{LGU} heat briefing”** and the summary **“Latest usable 8-day land-surface temperature and canopy snapshot.”** Two shortcuts sit below:

- **Open Heat Map:** jumps to the spatial atlas view.
- **Plan mitigation:** opens the Mitigation page for the selected LGU.

The status row shows the snapshot freshness badge (for example, **Latest usable snapshot · 4d ago**), the 8-day period, and how many barangays received valid readings. An amber banner warns when the snapshot is stale.

On the right, the hero highlights the hottest barangay in the current snapshot:

- Barangay name and severity badge (for example, **CRITICAL HOTSPOT**), marked **City-relative**.
- The 90th-percentile daytime land-surface temperature in °C, valid 1 km pixel count, and sample confidence.
- A marker on the fixed **28–42 °C** surface-temperature scale.
- Change versus the previous 8-day period when one exists, plus the WorldCover 2021 reference canopy share.
- **Inspect [barangay]:** opens [Hotspots](/docs/hotspots/) pre-filtered to that barangay.

## The four summary cards

| Card | What it shows | How to read it |
| --- | --- | --- |
| **Mean p90 Surface Temp** | Mean of the barangay p90 surface temperatures for the snapshot. | The delta compares the current 8-day period with the previous one. |
| **Active Hotspots** | Number of barangays at or above the LGU's moderate, high, or critical p90 thresholds. | The change is relative to the previous 8-day snapshot. |
| **Sentinel-2 Canopy Proxy · {year}** | Area-weighted Sentinel-2 dry-season canopy proxy mean for the latest year. | The delta compares with the 2021 proxy baseline; this is a screening estimate, not verified tree loss. |
| **Residents in Hotspot Barangays** | WorldPop 2020 residents in hotspot barangays. | The sub-label shows the share of the LGU's total residents, an area-based estimate rather than a census or health-risk count. |

A **Method notes & caveats** disclosure below the cards lists the thresholds, sample rules, and source differences (including the WorldCover 2021 reference canopy mean, which is a separate method from the Sentinel-2 proxy).

## Priority hotspots and canopy

Below the cards:

- **Priority Hotspots** lists the highest-priority barangays with their temperature, driver summary, and residents exposed. **View all hotspots** opens the full [Hotspots](/docs/hotspots/) page.
- **Canopy vs Heat** plots barangay tree-cover share against surface temperature. Correlation is not proof of causation; read it alongside the hotspot and mitigation pages.

## When the snapshot is unavailable

- If the API and bundled snapshot cannot be loaded, the page shows an error banner and unavailable values instead of estimates.
- Unsupported LGUs show an explicit unavailable state rather than borrowing readings from another LGU.

## Related pages

- [Data sources & limits](/docs/data-and-limits/): definitions, sample rules, and what stays unavailable.
- [Heat Map](/docs/heat-map/): see where the numbers sit geographically.
- [Reports](/docs/reports/): turn the current snapshot into a report with provenance.
