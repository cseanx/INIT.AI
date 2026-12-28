---
title: Hotspots
description: Filter, search, and read the ranked Quezon City barangay hotspots and their detail rail.
---

Hotspots turns the latest Quezon City 8-day snapshot into a ranked working list. Every detected above-median barangay is included; the list is built for scanning, while the rail on the right gives the detail behind the selected reading.

![Hotspots page with the ranked list, filters, and the selected barangay detail rail](../../assets/screenshots/hotspots.webp)

## The ranked list

Each row shows:

- City rank (always based on the full city ranking, even when filters are applied)
- Severity dot
- Barangay name and short heat driver
- p90 surface temperature in the severity accent color

Use the controls above the list to narrow it:

- **Severity filter:** All, Critical, High, or Moderate, with counts for the current snapshot.
- **Search:** matches barangay name or driver text. The search term is stored in the URL as `?q=…`, so the Dashboard's **Inspect hotspot** links can open a pre-filtered view.
- **Sort:** toggle between hottest-first and coolest-first.

The list scrolls inside its panel at every width, so the page stays anchored while you move through many barangays.

## The detail rail

Select any row to open its reading. The rail includes:

- Barangay name, severity badge, and the large p90 surface temperature
- Sample context: valid 1 km pixels and confidence
- Canopy share, built-up share, and area where available
- Previous-period change when a prior snapshot exists
- The main heat driver
- Recommended intervention ideas linked to the [Mitigation](/docs/mitigation/) logic
- The next hotter and next cooler barangay in the city ranking, so you can step through the distribution

## Severity is city-relative

Severity labels are quantiles of the **current Quezon City snapshot**, not an absolute health standard. A "critical" barangay is critical relative to the city distribution in that 8-day window. Treat the labels as a way to prioritize attention, not as a medical or regulatory threshold.

## Coverage and missing data

- The real hotspot pilot covers **Quezon City only**. Other cities show a **Hotspot pilot** unavailable card with a shortcut back to Quezon City.
- Only barangays with at least **30% valid clear-sky pixels** receive a reading. Others are reported as missing data rather than estimated.
- A barangay reading summarizes 1 km satellite pixels. It is not a barangay-level sensor reading, and it should not be read as one.

## Related pages

- [Heat Map](/docs/heat-map/): see the hotspot layer in geographic context.
- [Mitigation](/docs/mitigation/): interventions derived from the hotspot and canopy snapshot.
- [Data sources & limits](/docs/data-and-limits/): the full method and caveats.
