---
title: Data sources & limits
description: What INIT.AI measures, which datasets power each page, and which values are intentionally unavailable.
---

INIT.AI is designed to be explicit about what its numbers mean. This page collects the data sources, definitions, and limitations that apply across the workspace.

## The Quezon City pilot snapshot

The real hotspot and canopy metrics come from one 8-day Quezon City snapshot:

- **Satellite land-surface temperature:** NASA MODIS Aqua `MYD11A2` daytime LST, 8-day composite, from the raw Kelvin product.
- **Clear-sky filtering:** pixels must pass the `QC_Day` mandatory-quality and LST-error checks. A barangay needs at least **30% valid pixels** to receive a reading; otherwise it is reported as missing data rather than estimated.
- **Barangay boundaries:** 142 PSA/NAMRIA barangays from `faeldon/philippines-json-maps`, treated as indicative boundaries.
- **Canopy and land cover:** ESA WorldCover 2021 tree, built-up, and other land-cover fractions.
- **Barangay reading:** the 90th-percentile (p90) daytime LST across the valid 1 km pixels intersecting the barangay.
- **Resolution:** 1 km satellite pixels. A barangay value is a zonal summary of those pixels, not a barangay-level sensor.
- **Severity:** city quantiles of p90 LST for the current snapshot. "Critical", "high", and "moderate" describe this snapshot relative to Quezon City. They are not absolute health or regulatory standards.
- **Provenance:** each snapshot carries a SHA-256 `snapshot_hash`. Reports pin the period, method version, and hash that produced their metrics.

The snapshot is refreshed by a backend job; the API serves the newest persisted snapshot, and the frontend falls back to a bundled copy if needed. When the snapshot is stale, an amber banner says so.

## Heat Map layers

The Heat Map LST overlay is real NASA GIBS imagery:

- Platforms: **MODIS Aqua**, **MODIS Terra**, and **VIIRS NOAA-20**
- Cadence: **Daily** and **8-day** composites
- Modes: **Day** and **Night** passes
- Resolution: **1 km**
- Colors: NASA's published LST bins rendered on the INIT.AI **10–40 °C** scale
- Latency: the daily product is typically about three to four days behind real time; the 8-day composite is about two weeks behind

The popup temperature is decoded from the visible 1 km color bin. Cloud or ocean gaps show **No retrieval** rather than an estimate. The map opens on the latest date with a clear city retrieval for the selected platform, mode, and cadence.

## Cities

The city selector covers Quezon City, Manila, Pasig, and Caloocan. Only **Quezon City** has the real hotspot, canopy, and mitigation snapshot in this pilot. Other cities show explicit unavailable states; INIT.AI does not copy Quezon City readings into them.

## What is intentionally unavailable

The interface states these gaps instead of filling them with invented numbers:

- **Five-year canopy change:** only one current land-cover epoch (ESA WorldCover 2021) is loaded
- **Population exposure**
- **Hourly temperature**
- **Verified cooling estimates** for interventions
- **Barangay sensor networks:** the pilot uses satellite pixels only
- **Nationwide live hotspots** beyond Quezon City
- **Other cities' hotspot and canopy snapshots**

## Mitigation logic

Mitigation recommendations are **rule-based** from measured p90 heat, tree cover, and built-up share. They are recommendations, not tracked projects, and no verified cooling model is attached yet.

## Stellar proof layer

- Stellar is used for verification, not as the primary database.
- The live contract is on **Stellar Testnet**; no Mainnet contract is deployed for this build.
- Attestations record only a SHA-256 report digest, an opaque report reference, submitter address, ledger time, and optional previous hash.
- Report content, place names, coordinates, GeoJSON, imagery, periods, and LGU identifiers stay off-chain.
- Attestations are **wallet-submitted** and do not imply LGU certification or audit.

## Honest labels

- **TESTNET DEMO** means the prototype is using Stellar Testnet.
- **Prototype module** means the screen is a preview, as with [Climate Intelligence](/docs/climate-intelligence/).
- A dash or explicit "unavailable" message means there is no measured value. It is not an estimate of zero.
