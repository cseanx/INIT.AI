---
title: Quick start
description: Sign in to INIT.AI and complete a first tour from city heat overview to a verifiable report.
---

This five-minute tour takes you from sign-in to the core INIT.AI workflow. You do not need a wallet to explore the workspace; a wallet is only needed when you are ready to attest a report.

## 1. Open INIT.AI

Go to [www.initai.site](https://www.initai.site). You will land on the sign-in screen.

Enter your email and password. New here? Select **Create account** below the form, then open the verification link sent to your email. See [Roles & access](/docs/roles-and-demo/) for what each role represents.

## 2. Confirm your selected LGU

Look at the top bar. The location selector defaults to **Quezon City** and covers all 17 LGUs of Metro Manila (NCR) and all 15 LGUs of Oriental Mindoro. Every supported LGU has its own real hotspot and canopy snapshot.

If you choose another supported LGU, pages use that LGU's own snapshot instead of borrowing Quezon City numbers. Unsupported LGUs show an explicit unavailable state.

## 3. Take the tour

1. **Dashboard:** Read the selected LGU's mean p90 surface temperature, active hotspots, 2026 canopy proxy, residents in hotspot barangays, and hottest barangay.
2. **Heat Map:** Open the atlas overview or the selected LGU's hotspot layer, then click a barangay to open its inspector.
3. **Hotspots:** Compare barangays in a ranked list, filter by severity, and read the detail rail for the selected hotspot.
4. **Canopy Analysis:** Review current tree cover, built-up share, and the lowest-canopy barangays.
5. **Mitigation:** See rule-based intervention ideas for the most heat-stressed, low-canopy barangays.
6. **Climate Intelligence:** Ask grounded questions about the snapshot, canopy, exposure, recommendations, or stored reports. Answers cite sources, save conversation history per LGU, and refuse unavailable data.
7. **Reports:** Open an existing report or create a new one from the current snapshot. Reports record their provenance and can be attested on Stellar Testnet.
8. **Verify a proof:** Open the public verification page from the login footer or a shared proof link. No account is required.

## 4. Know what the labels mean

| Label | What it means |
| --- | --- |
| **Real LST** | NASA GIBS land-surface temperature imagery (MODIS Aqua, MODIS Terra, or VIIRS NOAA-20), recolored to the INIT.AI 10–40 °C scale. |
| **Satellite hotspots** | The real 8-day MODIS Aqua snapshot for the selected LGU, summarized per barangay. |
| **8-day** | The composite window used by the hotspot snapshot, typically about a week behind real time. |
| **Prototype module** | A screen or feature that is a preview or is not connected to real processing yet. |
| **TESTNET** | Stellar Testnet is in use. No mainnet contract or real-value transaction is involved. |

> **Caution: trust boundary.** Attestations are **wallet-submitted**. They prove that a wallet recorded a specific report digest on Stellar at a specific time. They do not certify the science, the signer's identity, or LGU endorsement.

## 5. Optional: connect a wallet

When you are ready to attest a report, use **Connect Wallet** in the top bar and choose a supported Stellar wallet. Keep the network on **Testnet** for this prototype. See [Wallets & verification](/docs/wallets-and-verification/).

## Where to go next

- [Workspace basics](/docs/workspace-basics/): navigation, controls, and layout.
- [Heat Map](/docs/heat-map/): how to read satellite imagery and the inspector.
- [Reports](/docs/reports/): from draft to wallet-submitted attestation.
- [Data sources & limits](/docs/data-and-limits/): what the numbers can and cannot support.
