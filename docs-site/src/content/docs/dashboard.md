---
title: Dashboard
description: Read the citywide heat summary, hottest barangay, key metrics, priority hotspots, and canopy-versus-heat chart.
---

The Dashboard is the citywide overview. It combines the latest Quezon City 8-day snapshot into one glanceable page and routes you to deeper analysis.

![INIT.AI Dashboard showing the city overview, stats, priority hotspots, and canopy-versus-heat chart](../../assets/screenshots/dashboard.webp)

## Hero: the headline reading

The hero leads with **Monitor. Analyze. Mitigate.** and two shortcuts:

- **Open Heat Map:** jumps to the spatial view.
- **Review Hotspots:** jumps to the ranked barangay list.

On the right, the hero highlights the hottest barangay in the current snapshot:

- Barangay name and severity (for example, **CRITICAL HOTSPOT**).
- The 90th-percentile daytime land-surface temperature in °C.
- How many valid 1 km pixels informed the reading and the sample confidence.
- A marker on the **City Scale** (28–42 °C) so you can see where it sits relative to the city's own distribution.
- The change versus the previous 8-day period, when one exists, and the barangay's canopy share.
- **Inspect hotspot:** opens [Hotspots](/docs/hotspots/) pre-filtered to that barangay.

> **Note:** The snapshot period is printed beneath the hero actions (for example, a start and end date for the 8-day composite). If the snapshot is older than expected, an amber banner warns you that a refresh is due.

## The four summary cards

| Card | What it shows | How to read it |
| --- | --- | --- |
| **Avg. Surface Temp** | Mean of the barangay p90 surface temperatures for the snapshot. | The delta compares the current 8-day period with the previous one. |
| **Active Hotspots** | Number of barangays detected as above-median hotspots. | The change is relative to the previous 8-day snapshot. |
| **Canopy Coverage** | City mean tree-cover share from ESA WorldCover 2021. | This is a current land-cover baseline, not a trend. |
| **Barangays with Data** | How many of the city's 142 barangays passed the clear-sky threshold. | A barangay needs at least 30% valid pixels to receive a reading. |

Color on the trend is domain-aware: rising heat or more hotspots is negative (red), while falling heat or fewer hotspots is positive (mint).

## Priority hotspots and canopy

Below the cards:

- **Priority Hotspots** lists the highest-priority barangays with their temperature and a short driver summary. **View all** opens the full [Hotspots](/docs/hotspots/) page.
- **Canopy vs Heat** plots barangay tree cover against surface temperature. In the Quezon City pilot the relationship slopes downward: less canopy tends to appear alongside higher surface temperature. Correlation is not proof of causation; read it alongside the hotspot and mitigation pages.

## When the snapshot is unavailable

- If the API or bundled snapshot cannot be loaded, the page shows a **No real snapshot could be loaded** banner and dash values instead of estimates.
- For cities other than Quezon City, the hero explains that hotspot metrics cover Quezon City only and offers **Switch to Quezon City**.

## Related pages

- [Data sources & limits](/docs/data-and-limits/): definitions, sample rules, and what stays unavailable.
- [Heat Map](/docs/heat-map/): see where the numbers sit geographically.
- [Reports](/docs/reports/): turn the current snapshot into a report with provenance.
