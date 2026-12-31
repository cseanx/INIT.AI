---
title: Heat Map
description: Use the pilot heat-map atlas, satellite LST pass layer, hotspot borders, and area inspector.
---

The Heat Map is a full-bleed MapLibre atlas for all 32 pilot LGUs in Metro Manila (NCR) and Oriental Mindoro. Glass panels float over the map: layers on the left, the inspector on the right, the period timeline along the bottom, and map tools on the lower left. On narrow screens, the panels stack and collapse instead of covering the map.

![Heat Map atlas with the layers panel, map, and LGU inspector](../../assets/screenshots/heat-map.webp)

## Overview and LGU drill-down

- The atlas opens at the **pilot overview**, showing city/municipality averages, hotspot dots, and the 2021 reference canopy across both regions.
- Use the search box in the top bar to jump to a city, municipality, or barangay by name, or click a label/boundary on the map.
- Selecting an LGU fits the map to its boundary and opens its snapshot dossier: mean p90 surface, hotspot count, reference canopy, built-up share, 2026 canopy proxy, residents exposed, and valid-reading coverage.
- Selecting a barangay opens its dossier. Use the back arrow or **Escape** to step back one level (barangay → LGU → pilot overview). The view state is stored in the URL (`layer`, `city`, `barangay`) so a view can be bookmarked or shared with **Copy view link**.

## Map layers

The Layers panel switches between four views:

| Layer | What it shows |
| --- | --- |
| **Surface heat** | The current 8-day snapshot: LGU mean p90 surface temperature in the overview, or hotspot severity and city summary when an LGU is open. |
| **MODIS LST pass** | Real NASA GIBS land-surface temperature raster at 1 km, recolored to the INIT.AI 10–40 °C scale. Choose MODIS Aqua, MODIS Terra, or VIIRS NOAA-20, **Daily** or **8-day** cadence, **Day** or **Night** pass, and a date in the available range. |
| **Hotspots** | Hotspot barangay dots from the 8-day snapshot, colored by each LGU's own p90 severity quantiles (not a shared national threshold). |
| **Canopy (2021 ref)** | Absolute ESA WorldCover 2021 tree-cover fraction averaged per LGU. |

The **Barangay borders** switch appears when an LGU is open. The legend updates with the active layer and reports the true observation age for the satellite pass, so a cloudy week does not look current.

## Reading the raster and popups

Click a location on the satellite layer to open a compact popup. It decodes the approximate surface temperature from the visible color bin and lists the pass date, mode (day/night), cadence, platform retrieval details, coordinates, and attribution. If a location has no valid retrieval (for example, cloud or ocean gaps), the popup says **No retrieval** instead of guessing a temperature. This is a 1 km color-bin estimate, not a live sensor reading.

## The inspector

The right-hand inspector changes with the selected level:

- **Pilot overview:** hotspot/barangay totals, with-readings coverage, LGU mean p90, mean reference canopy, built-up share, residents in hotspot barangays (WorldPop 2020), warmest LGU averages, and coverage gaps.
- **LGU snapshot:** period, mean p90, hotspot count, WorldCover reference canopy, built-up share, 2026 canopy proxy, residents exposed, severity mix, and top hotspots.
- **Barangay dossier:** severity relative to its own LGU distribution, p90 temperature, valid-pixel sample confidence, reference canopy and built-up shares, canopy proxy values, residents exposed, driver, and nearby hotspots.

Fields without a verified source, such as hourly temperature or a modeled cooling estimate, are shown as unavailable rather than filled in.

## Map navigation

Use the map tools to zoom in, zoom out, and fit the current view. The atlas supports keyboard focus and reduced-motion preferences, and stays usable at phone widths.

## Related pages

- [Hotspots](/docs/hotspots/): the full ranked list behind the hotspot layer.
- [Canopy Analysis](/docs/canopy-analysis/): the 2019–2026 Sentinel-2 canopy proxy explorer.
- [Data sources & limits](/docs/data-and-limits/): pixel resolution, clear-sky filtering, and severity rules.
