---
title: Data sources & limits
description: What INIT.AI measures, which datasets power each page, and which values are intentionally unavailable.
---

INIT.AI is designed to be explicit about what its numbers mean. This page collects the data sources and definitions that apply across the workspace.

## The NCR and Oriental Mindoro pilot snapshots

The real hotspot and canopy metrics come from one 8-day snapshot per LGU across all 17 LGUs of Metro Manila (NCR) and all 15 LGUs of Oriental Mindoro — 32 LGUs and 2,141 barangays in total:

- **Satellite land-surface temperature:** NASA MODIS Aqua `MYD11A2` daytime LST, 8-day composite, from the raw Kelvin product.
- **Clear-sky filtering:** pixels must pass the `QC_Day` mandatory-quality and LST-error checks. A barangay needs at least **30% valid pixels** to receive a reading; otherwise it is reported as missing data rather than estimated.
- **Barangay boundaries:** 2,141 PSA/NAMRIA barangays (1,715 in NCR and 426 in Oriental Mindoro) from `faeldon/philippines-json-maps`, treated as indicative boundaries.
- **Canopy reference and proxy:** ESA WorldCover 2021 v200 is the reference map for tree and built-up fractions. A separate Sentinel-2 L2A dry-season (January–May) canopy proxy covers 2019–2026 at 40 m, with one threshold calibrated against WorldCover 2021 and validated within each pilot region. Proxy values are screening estimates, not verified tree loss or gain.
- **Population exposure:** WorldPop 2020 UN-adjusted constrained 100 m estimates, area-weighted onto barangay polygons and grouped by each barangay's p90 severity class. This is an area-based estimate, not a census or health-risk estimate.
- **Barangay reading:** the 90th-percentile (p90) daytime LST across the valid 1 km pixels intersecting the barangay.
- **Resolution:** 1 km satellite pixels. A barangay value is a zonal summary of those pixels, not a barangay-level sensor.
- **Severity:** LGU quantiles of p90 LST for the current snapshot. "Critical", "high", and "moderate" describe this snapshot relative to the selected city or municipality. They are not absolute health or regulatory standards.
- **Provenance:** each snapshot carries a SHA-256 `snapshot_hash`. Reports pin the period, method version, and hash that produced their metrics.

The snapshots are refreshed by backend jobs; the API serves the newest persisted snapshot per LGU, and the frontend falls back to a bundled copy if needed. When a snapshot is stale, an amber banner says so.

## Heat Map layers

The Heat Map LST overlay is real NASA GIBS imagery:

- Platforms: **MODIS Aqua**, **MODIS Terra**, and **VIIRS NOAA-20**
- Cadence: **Daily** and **8-day** composites
- Modes: **Day** and **Night** passes
- Resolution: **1 km**
- Colors: NASA's published LST bins rendered on the INIT.AI **10–40 °C** scale
- Latency: the daily product is typically about three to four days behind real time; the 8-day composite is about two weeks behind

The popup temperature is decoded from the visible 1 km color bin. Cloud or ocean gaps show **No retrieval** rather than an estimate. The map opens on the latest date with a clear retrieval for the selected platform, mode, and cadence.

## Coverage

The selector covers all 17 Metro Manila (NCR) LGUs and all 15 Oriental Mindoro LGUs. Quezon City is the default demo dataset. Every supported LGU has its own real snapshot; INIT.AI does not borrow readings from another city or municipality. Unsupported LGUs show an explicit unavailable state.

## What is intentionally unavailable

The interface states these gaps instead of filling them with invented numbers:

- **Hourly or air temperature, humidity, and forecasts:** only satellite land-surface temperature is shown
- **Verified cooling estimates or cooling-per-peso** for interventions
- **Verified tree loss or canopy outside the 2019–2026 Sentinel-2 proxy**, and tree species, height, or health
- **Barangay sensor networks:** the pilot uses satellite pixels and modeled population estimates only
- **Nationwide coverage:** live hotspots are limited to NCR and Oriental Mindoro
- **Official LGU certification or endorsement**

## Mitigation logic

Mitigation recommendations are **rule-based** from measured p90 heat, tree cover, built-up share, and residents exposed. Teams can also track interventions with status, budget, owner, and dates. Cooling impact and cost-effectiveness are not modeled.

## Stellar proof layer

- Stellar is used for verification, not as the primary database.
- The live contract is on **Stellar Testnet**; no Mainnet contract is deployed for this build.
- Attestations record only a SHA-256 report digest, an opaque report reference, submitter address, ledger time, and optional previous hash.
- Report content, place names, coordinates, GeoJSON, imagery, periods, and LGU identifiers stay off-chain.
- Attestations are **wallet-submitted** and do not imply LGU certification or audit.

## Honest labels

- **TESTNET DEMO** means the prototype is using Stellar Testnet.
- **Prototype module** means a screen is a preview or part of the module is unavailable.
- A dash or explicit "unavailable" message means there is no measured value. It is not an estimate of zero.
