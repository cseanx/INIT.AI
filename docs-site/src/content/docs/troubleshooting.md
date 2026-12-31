---
title: Troubleshooting & FAQ
description: Answers to common questions about cities, maps, reports, wallets, proofs, and access.
---

## Cities and data

### Why does an LGU show unavailable values?

Every supported NCR and Oriental Mindoro LGU has its own real hotspot and canopy snapshot. INIT.AI does not borrow readings between LGUs. Unsupported LGUs show an explicit unavailable state; choose a supported LGU in the top bar.

### Why does a barangay show a missing reading?

A barangay needs at least **30% valid clear-sky pixels** in the 8-day composite. Barangays below that threshold are reported as missing data rather than estimated. The Dashboard status row shows how many of the selected LGU's barangays received valid readings.

### Why does the Dashboard show a stale-snapshot banner?

The snapshot is older than the expected refresh window. The banner tells you the age in days. Values still come from that dated snapshot and are explicitly labeled as stale; they are not silently refreshed or estimated.

### Why is the Heat Map blank over some areas?

Clouds and ocean gaps do not have a valid land-surface temperature retrieval. Clicking those spots shows **No retrieval**. Try a different date, switch between **Daily** and **8-day** cadence, choose another pass (Day/Night), or switch the platform between MODIS Aqua, MODIS Terra, and VIIRS NOAA-20. The date picker opens on the latest date with a clear city retrieval.

### Why don't the Heat Map and hotspot dates match exactly?

The map's LST layer is real NASA GIBS imagery for the date you select. The hotspot layer comes from the separate 8-day snapshot for the selected LGU. They are related observations, not the same raster, so use the badges and legend to see which period each layer represents.

### How should I read 2019–2026 canopy change?

Canopy Analysis compares any two years in the Sentinel-2 dry-season proxy series (2019–2026), a screening estimate calibrated to ESA WorldCover 2021. Year-to-year shifts include phenology, atmosphere, and cloud-mask noise; verified tree loss, canopy outside 2019–2026, or species/height/health are not claimed. Barangay-years with no clear observation stay blank rather than imputed. WorldCover 2021 remains the reference tree-cover map.

## Reports

### Why does New Report say report metrics are unavailable?

Report metrics require the real snapshot for the report's LGU. If the snapshot cannot be loaded, report generation is intentionally unavailable instead of producing estimates.

### Why can't I edit or attest a report?

Only the report's **owner** or an **LGU Administrator** can edit, delete, or attest it. Other users open reports in read-only mode. Also confirm the report has been saved to the database; the attestation panel appears on saved reports only.

### Why is a report marked "Outdated"?

The report was edited after its last attestation, so its current digest no longer matches the digest recorded on-chain. Attest the new version to add a linked revision.

### How do I export a report?

Open the report and choose **Print / Export PDF**. The browser print dialog opens; choose "Save as PDF" to download it.

### What does Delete do?

Delete requires a second confirmation click within a few seconds. Deletion removes the saved report; the on-chain revision record is not erased by deleting the app record.

## Wallet and attestation

### My wallet won't connect or shows the wrong network

Open your wallet extension, unlock it, and switch the network to **Stellar Testnet**. Then reconnect from **Connect Wallet** in the top bar. Refresh the page if the wallet indicator still shows the previous state.

### Why am I asked to sign a message to link a wallet?

Signing a one-time message proves you control the wallet address. It is **not a transaction**, moves no funds, and costs no network fee.

### I signed the attestation but it still says Pending

Stellar transactions take a moment to confirm, and the backend verifies the transaction against Horizon before storing it as confirmed. If a signing attempt was interrupted, use the pending-attestation notice to resume or discard it. Do not submit the same report repeatedly while it is pending.

### My attestation failed

Expand the failed row in [Transactions](/docs/transactions/) to read the error. Common causes: the wallet was on the wrong network, the signature was rejected, the transaction did not invoke the expected contract function, or the report digest was already attested. If the report changed since the last proof, attest the new version as a revision.

### Why is there no transaction hash yet?

The transaction hash exists only after the signed attestation is submitted to Stellar. Before that, the app may show a signing or verification state.

### The proof verifier says "not found"

- Confirm you pasted the complete **64-character** value.
- Confirm you selected the same **network** (Testnet for this prototype) that was used when the report was attested.
- Check that the digest belongs to the current report version. After an edit, the new digest needs a new attestation.
- If you are following an older shared link, it may need the contract override parameter that was included in the link.

## Access and account

### Sign-in says "Too many failed attempts"

Sign-in is temporarily rate-limited after repeated failures. Wait for the countdown in the message, then try again or use **Forgot password?**.

### I didn't receive a verification message

Use **Resend verification email** on the sign-in screen when it appears, or resend from [Settings](/docs/settings/). Depending on the prototype deployment, transactional email may not be configured; the interface will continue to show your email as unverified until it is confirmed.

### I lost the sidebar labels

You are probably in the collapsed desktop rail. Hover an icon to see its label tooltip, or click the small chevron beneath the logo to expand. You can also turn off **Sidebar Collapse** in [Settings](/docs/settings/).

## Climate Intelligence

### Why does the assistant refuse or fall back?

Climate Intelligence is a grounded assistant over the selected LGU's snapshot and stored reports. It refuses questions it cannot answer from that data — such as hourly or air temperature, weather forecasts, cooling/cost estimates, health or legal advice, canopy outside 2019–2026, or places outside the supported NCR and Oriental Mindoro LGUs — instead of guessing. If Gemini is not configured, over quota, or returns output that fails validation, the deterministic rules engine answers instead; the source badge and fallback reason are shown on each answer. Attachments and images are not supported. See [Climate Intelligence](/docs/climate-intelligence/) for details.

## Still stuck?

If something looks wrong, note the page, city, snapshot period (or report ID), the exact message shown, and whether a wallet was connected. That context makes it much easier to trace the issue.
