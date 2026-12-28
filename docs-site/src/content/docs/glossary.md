---
title: Glossary
description: Plain-language definitions for the data, mapping, and Stellar terms used across INIT.AI.
---

## Data and climate terms

**Land Surface Temperature (LST)**
The temperature of the ground as seen from a satellite, not the air temperature. INIT.AI reports daytime LST in degrees Celsius.

**p90 (90th percentile) LST**
A barangay's reading is the 90th-percentile of the valid 1 km LST pixels that intersect it. It represents the hotter end of the area's pixels, not a simple average.

**8-day composite**
A satellite temperature product built from observations over an 8-day window. It reduces gaps from clouds compared with a single daily pass.

**MODIS Aqua / MODIS Terra**
NASA satellite instruments that provide land-surface temperature. Aqua and Terra have different overpass times.

**VIIRS NOAA-20**
A newer NASA/NOAA satellite instrument offered as an additional LST source on the Heat Map.

**NASA GIBS**
NASA's Global Imagery Browse Services, which supplies the satellite imagery tiles displayed on the Heat Map.

**ESA WorldCover 2021**
The land-cover dataset behind current tree-cover, built-up, and other land-cover shares. 2021 is the only epoch in this pilot.

**1 km pixel**
The ground area represented by one satellite LST grid cell (about 1 km × 1 km). A barangay value is a summary of the pixels that intersect its boundary, not a barangay sensor.

**Clear-sky filter / `QC_Day`**
Quality checks that exclude cloudy or unreliable pixels. A barangay is reported only when at least 30% of its pixels pass as valid.

**Canopy / tree cover**
The share of a barangay's area covered by trees according to WorldCover. It is not the same as green space or all vegetation.

**Built-up / impervious surface**
Land cover dominated by buildings and paved surfaces, which tend to store and radiate more heat.

**Hotspot**
An above-median barangay in the city's current snapshot ranking. "Hotspot" is relative to the city distribution in this pilot.

**Severity (critical, high, moderate)**
City-relative quantile classes of p90 LST. They help prioritize attention; they are not absolute health or regulatory thresholds.

**Snapshot**
One complete Quezon City 8-day analysis with a period, method version, barangay values, and a provenance hash. Pages and reports are pinned to a snapshot.

**Snapshot hash**
A SHA-256 fingerprint of the snapshot data used to show which inputs produced a metric or report.

## Stellar and proof terms

**Stellar**
A public blockchain network. INIT.AI uses its Soroban smart-contract layer to record report proofs.

**Soroban**
Stellar's smart-contract platform. The INIT.AI attestation contract runs on Soroban.

**Testnet / Mainnet**
Testnet is a public practice network with no real value; Mainnet is the production Stellar network. This prototype records attestations on **Testnet only**.

**Contract ID**
The address of the INIT.AI attestation contract on Stellar. It appears in proof details and Stellar Expert links alongside the proof.

**Report digest / SHA-256 hash**
A 64-character hexadecimal fingerprint of a report's canonical content. If the report changes, the digest changes. It is what gets attested.

**Attestation**
The on-chain record created when a wallet submits a report digest to the contract. An attestation proves the digest existed at a ledger time.

**Wallet-submitted attestation**
INIT.AI's precise term for an attestation: a wallet submitted the digest. It does not mean an LGU reviewed, certified, or endorsed the report.

**Transaction hash**
The 64-character identifier of the Stellar transaction that carried the attestation. You can look it up on Stellar Expert or in the public verifier.

**Ledger / ledger time**
Stellar's ordered record of transactions and the timestamp when a transaction was included. Proof panels show the ledger time of the confirmed attestation.

**Revision / previous digest**
When an attested report is edited and attested again, the new attestation records a link to the previous digest. The chain keeps every version.

**XDR (External Data Representation)**
Stellar's binary encoding for transactions. INIT.AI prepares an unsigned transaction for your wallet; your wallet signs it locally.

**Horizon**
Stellar's API for reading network and transaction data. INIT.AI's backend checks Horizon to verify a claimed attestation transaction.

**Stellar Expert**
A block explorer for Stellar. Proof panels link to the transaction, wallet account, and contract on Stellar Expert.

**Public proof index**
INIT.AI's own lookup of recorded attestations, used alongside the independent contract readback on the [Verify a proof](/docs/verify-a-proof/) page.

**Proof receipt**
A downloadable JSON file summarizing a confirmed proof: digest, transaction hash, wallet, contract, ledger time, and revision link.

## Product terms

**Prototype module**
A screen shown for direction but not connected to live processing, such as [Climate Intelligence](/docs/climate-intelligence/). The UI labels these explicitly.

**Wallet-submitted vs LGU-certified**
A wallet-submitted proof is cryptographic evidence of a submission. An LGU certification would require an authorized human or institutional review process that this prototype does not claim.
