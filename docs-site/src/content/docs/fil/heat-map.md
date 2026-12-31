---
title: Heat Map
description: Gamitin ang pilot heat-map atlas, satellite LST pass layer, hotspot borders, at area inspector.
---

Ang Heat Map ay isang full-bleed MapLibre atlas para sa lahat ng 32 pilot LGU sa Metro Manila (NCR) at Oriental Mindoro. Nakalutang sa mapa ang mga glass panel: layers sa kaliwa, inspector sa kanan, period timeline sa ibaba, at map tools sa kaliwang ibaba. Sa makikitid na screen, naka-stack at naka-collapse ang mga panel sa halip na takpan ang mapa.

![Heat Map atlas na may layers panel, mapa, at LGU inspector](../../../assets/screenshots/heat-map.webp)

## Overview at LGU drill-down

- Nagbubukas ang atlas sa **pilot overview**, na nagpapakita ng city/municipality averages, hotspot dots, at 2021 reference canopy sa dalawang rehiyon.
- Gamitin ang search box sa top bar para tumalon sa city, municipality, o barangay ayon sa pangalan, o i-click ang label/boundary sa mapa.
- Kapag pumili ng LGU, mag-fi-fit ang mapa sa boundary nito at magbubukas ang snapshot dossier: mean p90 surface, hotspot count, reference canopy, built-up share, 2026 canopy proxy, residents exposed, at valid-reading coverage.
- Kapag pumili ng barangay, magbubukas ang dossier nito. Gamitin ang back arrow o **Escape** para umatras nang isang level (barangay → LGU → pilot overview). Naka-save sa URL ang view state (`layer`, `city`, `barangay`) kaya pwedeng i-bookmark o i-share gamit ang **Copy view link**.

## Mga layer sa mapa

Nagpapalit ang Layers panel sa apat na view:

| Layer | Ipinapakita |
| --- | --- |
| **Surface heat** | Ang kasalukuyang 8-day snapshot: LGU mean p90 surface temperature sa overview, o hotspot severity at LGU summary kapag may bukas na LGU. |
| **MODIS LST pass** | Totoong NASA GIBS land-surface temperature raster sa 1 km, naka-recolor sa INIT.AI 10–40 °C scale. Pumili ng MODIS Aqua, MODIS Terra, o VIIRS NOAA-20, **Daily** o **8-day** cadence, **Day** o **Night** pass, at petsa sa available range. |
| **Hotspots** | Hotspot barangay dots mula sa 8-day snapshot, kinukulayan ayon sa sariling p90 severity quantiles ng bawat LGU (hindi isang shared national threshold). |
| **Canopy (2021 ref)** | Absolute ESA WorldCover 2021 tree-cover fraction na naka-average kada LGU. |

Lumilitaw ang **Barangay borders** switch kapag may bukas na LGU. Nag-a-update ang legend ayon sa active layer at ipinapakita ang totoong observation age ng satellite pass, kaya hindi mukhang current ang maulap na linggo.

## Pagbasa sa raster at popups

I-click ang lokasyon sa satellite layer para magbukas ng compact popup. Binabasa nito ang tinatayang surface temperature mula sa nakikitang color bin at ipinapakita ang pass date, mode (day/night), cadence, platform retrieval details, coordinates, at attribution. Kapag walang valid retrieval ang lokasyon (halimbawa, cloud o ocean gap), **No retrieval** ang nakalagay sa halip na hulaan ang temperatura. 1 km color-bin estimate ito, hindi live sensor reading.

## Ang inspector

Nagbabago ang kanang inspector ayon sa napiling level:

- **Pilot overview:** hotspot/barangay totals, with-readings coverage, LGU mean p90, mean reference canopy, built-up share, residents sa hotspot barangays (WorldPop 2020), pinakamainit na LGU averages, at coverage gaps.
- **LGU snapshot:** period, mean p90, hotspot count, WorldCover reference canopy, built-up share, 2026 canopy proxy, residents exposed, severity mix, at top hotspots.
- **Barangay dossier:** severity kaugnay ng distribution ng sariling LGU, p90 temperature, valid-pixel sample confidence, reference canopy at built-up shares, canopy proxy values, residents exposed, driver, at nearby hotspots.

Ang mga field na walang verified source, tulad ng hourly temperature o modeled cooling estimate, ay ipinapakitang unavailable sa halip na lagyan ng value.

## Pag-navigate sa mapa

Gamitin ang map tools para mag-zoom in, zoom out, at i-fit ang kasalukuyang view. Sinusuportahan ng atlas ang keyboard focus at reduced-motion preferences, at nagagamit pa rin sa phone widths.

## Mga kaugnay na pahina

- [Hotspots](/docs/fil/hotspots/): ang buong ranked list sa likod ng hotspot layer.
- [Canopy Analysis](/docs/fil/canopy-analysis/): ang 2019–2026 Sentinel-2 canopy proxy explorer.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): pixel resolution, clear-sky filtering, at severity rules.
