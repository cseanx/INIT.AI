---
title: Heat Map
description: Gamitin ang satellite land-surface temperature map, platform at date controls, hotspot borders, at area inspector.
---

Ang Heat Map ang spatial workspace. Sinasakop ng mapa ang kaliwang bahagi sa desktop at nasa tabi nito sa kanan ang area inspector; sa ibaba ng 1100 px, nag-stack nang patayo ang dalawa.

![Heat Map workspace na may satellite layer, controls, at area inspector](../../../assets/screenshots/heat-map.webp)

## Ano ang nasa mapa

Dalawang magkaibang data layer ang maaaring lumitaw:

- **Real LST:** satellite land-surface temperature mula sa NASA GIBS, naka-render sa 1 km resolution at muling kinulayan sa INIT.AI 10–40 °C scale. Maaari kang pumili ng MODIS Aqua, MODIS Terra, o VIIRS NOAA-20, Daily o 8-day cadence, at Day o Night pass.
- **Hotspot borders:** ang Quezon City barangay choropleth mula sa kasalukuyang 8-day hotspot snapshot. Ang mga kulay ay nagsasaad ng severity (critical, high, moderate).

Pinapayagan ka ng layer selector na ipakita o itago ang bawat layer nang hiwalay.

## Mga control sa header ng mapa

| Control | Ginagawa nito |
| --- | --- |
| **Satellite source** | Lumilipat sa pagitan ng MODIS Aqua, MODIS Terra, at VIIRS NOAA-20. |
| **Cadence** | Lumilipat sa pagitan ng **Daily** at **8-day** composite. |
| **Day / Night** | Lumilipat sa pagitan ng daytime at nighttime pass. |
| **Date picker** | Pumipili ng petsa sa loob ng available na range. Sa pag-load, hinahanap ng mapa ang pinakabagong petsa na may malinaw na city retrieval para sa napiling source, mode, at cadence. |
| **Hotspots link** | Ipinapakita ang bilang ng critical hotspot sa snapshot at binubuksan ang buong Hotspots page. |

Isinasabi ng legend ang napiling platform, cadence, at totoong edad ng observation, kaya hindi mukhang kasalukuyang reading ang isang maulap na linggo.

## Pagbasa sa raster at popup

I-click ang isang lokasyon sa satellite layer para buksan ang maliit na reading popup. Binabasa nito ang tinatayang surface temperature mula sa nakikitang color bin at inililista ang:

- Tinatayang temperatura sa INIT.AI scale
- Petsa ng pass, mode (day/night), at cadence
- Detalye ng platform retrieval
- Coordinates
- Source attribution (NASA GIBS)

Kung walang valid retrieval ang isang lokasyon (halimbawa, cloud o ocean gap), **No retrieval** ang nakalagay sa popup sa halip na manghula ng temperatura.

## Pagpili ng barangay

I-click ang barangay sa hotspot layer, o pumili mula sa mapa/list, para i-update ang inspector. Nakikita ang napili sa URL bilang `?barangay=…`, kaya maaaring i-bookmark o i-share ang view.

## Ang area inspector

Binubuod ng inspector ang napiling barangay sa isang rail:

- **Identity at verdict:** pangalan ng barangay at risk severity.
- **Surface temperature:** ang 90th-percentile daytime LST reading mula sa kasalukuyang snapshot, kasama ang sample confidence at valid pixel count.
- **Drivers at kondisyon:** canopy share, built-up share, at pangunahing heat driver kung available.
- **Trend:** paghahambing sa nakaraang 8-day period kapag may nakaraang snapshot.
- **Recommended actions:** mga rule-based na mungkahi mula sa nasusukat na heat, tree cover, at built-up share.
- **City hotspots:** mga kalapit na ranked hotspot para mabilis na paghahambing.
- **Provenance:** snapshot period, method, at source context.

Ang mga field na walang verified source, tulad ng hourly temperature, population exposure, o modeled cooling estimate, ay ipinapakitang unavailable sa halip na lagyan ng value.

## Nabigasyon sa mapa

Gamitin ang mga on-map control para mag-zoom, i-reset ang view, at i-toggle ang mga layer. Naka-center ang mapa sa napiling lungsod at gumagana pa rin sa lapad ng phone, kung saan dumadaloy ang inspector sa ilalim ng mapa.

## Mga kaugnay na pahina

- [Hotspots](/docs/fil/hotspots/): ang buong ranked list sa likod ng map layer.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): pixel resolution, clear-sky filtering, at severity rules.
