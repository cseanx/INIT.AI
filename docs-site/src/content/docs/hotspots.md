---
title: Hotspots
description: Filter, search, and read the ranked barangay hotspots for the selected LGU and their detail rail.
---

Hotspots turns the latest 8-day snapshot for the selected LGU into a ranked working list. Every detected above-median barangay is included; the list is built for scanning, while the rail on the right gives the detail behind the selected reading.

![Hotspots page with the ranked list, filters, and the selected barangay detail rail](../../assets/screenshots/hotspots.webp)

## The ranked list

Each row shows:

- LGU rank (always based on the full LGU ranking, even when filters are applied)
- Severity dot
- Barangay name and short heat driver
- p90 surface temperature in the severity accent color
- Residents exposed (WorldPop 2020 estimate)

Use the controls above the list to narrow it:

- **Severity filter:** All, Critical, High, or Moderate, with counts for the current snapshot.
- **Search:** matches barangay name or driver text. The search term is stored in the URL as `?q=…`, so the Dashboard's Inspect action can open a pre-filtered view.
- **Sort:** choose temperature or residents exposed, and toggle ascending/descending order.

The list scrolls inside its panel at every width, so the page stays anchored while you move through many barangays.

## The detail rail

Select any row to open its reading. The rail includes:

- Barangay name, severity badge, and the large p90 surface temperature
- Sample context: valid 1 km pixels and confidence
- Canopy share, built-up share, residents exposed, and area where available
- Previous-period change when a prior snapshot exists
- The main heat driver
- Recommended intervention ideas linked to the [Mitigation](/docs/mitigation/) logic
- The next hotter and next cooler barangay in the LGU ranking, so you can step through the distribution

## Severity is LGU-relative

Severity labels are quantiles of the **current selected LGU snapshot**, not an absolute health standard. A "critical" barangay is critical relative to that LGU's distribution in that 8-day window. Treat the labels as a way to prioritize attention, not as a medical or regulatory threshold.

## Coverage and missing data

- Every supported NCR and Oriental Mindoro LGU has its own real snapshot. Unsupported LGUs show a **Hotspot pilot** unavailable card; no readings are borrowed.
- Only barangays with at least **30% valid clear-sky pixels** receive a reading. Others are reported as missing data rather than estimated.
- A barangay reading summarizes 1 km satellite pixels. It is not a barangay-level sensor reading, and it should not be read as one.

## Related pages

- [Heat Map](/docs/heat-map/): see the hotspot layer in geographic context.
- [Mitigation](/docs/mitigation/): interventions derived from the hotspot and canopy snapshot.
- [Data sources & limits](/docs/data-and-limits/): the full method and caveats.

## Province View

**Province View** (under Monitor) ranks the cities and towns of Metro Manila or Oriental Mindoro side by side. By default it sorts by residents living in barangays hotter than the area's middle barangay reading; you can also sort by peak surface temperature or tree cover. Select a name to open its dashboard.

Hotspot severity is relative to each city, so it is not used to compare cities. Treat the ranking as a screening aid, not a health-risk estimate.
