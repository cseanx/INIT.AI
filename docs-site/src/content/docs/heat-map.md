---
title: Heat Map
description: Use the satellite land-surface temperature map, platform and date controls, hotspot borders, and area inspector.
---

The Heat Map is the spatial workspace. The map occupies the left side on desktop and the area inspector sits beside it on the right; below 1100 px the two stack vertically.

![Heat Map workspace with the satellite layer, controls, and the area inspector](../../assets/screenshots/heat-map.webp)

## What is on the map

Two different data layers can appear:

- **Real LST** — satellite land-surface temperature from NASA GIBS, rendered at 1 km resolution and recolored to the INIT.AI 10–40 °C scale. You can choose MODIS Aqua, MODIS Terra, or VIIRS NOAA-20, Daily or 8-day cadence, and Day or Night passes.
- **Hotspot borders** — the Quezon City barangay choropleth from the current 8-day hotspot snapshot. Colors indicate severity (critical, high, moderate).

The layer selector lets you show or hide each layer independently.

## Controls in the map header

| Control | What it does |
| --- | --- |
| **Satellite source** | Switches between MODIS Aqua, MODIS Terra, and VIIRS NOAA-20. |
| **Cadence** | Switches between **Daily** and **8-day** composites. |
| **Day / Night** | Switches between daytime and nighttime passes. |
| **Date picker** | Picks a date within the available range. On load, the map finds the latest date with a clear city retrieval for the selected source, mode, and cadence. |
| **Hotspots link** | Shows the number of critical hotspots in the snapshot and opens the full Hotspots page. |

The legend reports the selected platform, cadence, and the true observation age, so a cloudy week never looks like a current reading.

## Reading the raster and popups

Click a location on the satellite layer to open a compact reading popup. It decodes the approximate surface temperature from the visible color bin and lists:

- Estimated temperature on the INIT.AI scale
- Pass date, mode (day/night), and cadence
- Platform retrieval details
- Coordinates
- Source attribution (NASA GIBS)

If a location has no valid retrieval — for example, cloud or ocean gaps — the popup says **No retrieval** instead of guessing a temperature.

## Selecting a barangay

Click a barangay on the hotspot layer, or choose one from the map/list, to update the inspector. The selection is reflected in the URL as `?barangay=…`, so a view can be bookmarked or shared.

## The area inspector

The inspector summarizes the selected barangay in one rail:

- **Identity and verdict** — barangay name and risk severity.
- **Surface temperature** — the 90th-percentile daytime LST reading from the current snapshot, with sample confidence and valid pixel count.
- **Drivers and conditions** — canopy share, built-up share, and the main heat driver where available.
- **Trend** — comparison with the previous 8-day period when a previous snapshot exists.
- **Recommended actions** — rule-based suggestions derived from measured heat, tree cover, and built-up share.
- **City hotspots** — nearby ranked hotspots for quick comparison.
- **Provenance** — the snapshot period, method, and source context.

Fields without a verified source — such as hourly temperature, population exposure, or a modeled cooling estimate — are shown as unavailable rather than filled in.

## Map navigation

Use the on-map controls to zoom, reset the view, and toggle layers. The map is centered on the selected city and remains usable at phone widths, where the inspector flows beneath the map.

## Related pages

- [Hotspots](/hotspots/) — the full ranked list behind the map layer.
- [Data sources & limits](/data-and-limits/) — pixel resolution, clear-sky filtering, and severity rules.
