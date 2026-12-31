---
title: Climate Intelligence
description: Ask grounded questions about the selected LGU's heat, canopy, exposure, mitigation, and stored reports.
---

**Climate Intelligence** is INIT.AI's grounded urban-heat assistant. It sits under **Analyze & act** in the sidebar, between **Mitigation** and **Reports**.

![Climate Intelligence workspace with suggested questions, grounded answers, citations, and an ask bar](../../assets/screenshots/climate-intelligence.webp)

> **Grounded, not open-web.** Answers are built only from the selected LGU's latest snapshot, mitigation recommendations, and stored reports. Answers cite the snapshot and supporting barangays/reports; unavailable data is refused rather than estimated.

## What you can do

- Ask about hottest or low-canopy barangays, residents exposed, 2019–2026 canopy proxy change, recommended interventions, or what a stored report concluded.
- Choose a **Suggested question** (use **Refresh** to cycle suggestions), or type your own question in the ask bar.
- Type **@** to mention a barangay or stored report and point the assistant at a specific record.
- Follow up in the same conversation (for example, "the second one" or "tell me more about it"). Conversations are saved per LGU and available from **History**; switching to another LGU starts a separate context.
- Check the source badge on each answer: **Gemini · grounded** when Gemini is configured and used, or **Rules engine · grounded** when the deterministic fallback answers. The fallback reason is shown when a model answer is unavailable or rejected.

## Grounding and limits

- Answers use only numbers and facts present in the snapshot context. Citations and numeric claims are validated before an answer is shown.
- Gemini only phrases grounded data when configured. If Gemini is unavailable, over quota, or its output fails validation, the local rules engine answers instead with the same snapshot grounding.
- The assistant refuses questions about other or unsupported LGUs, verified tree loss or canopy outside 2019–2026, hourly or air temperature and weather forecasts, cooling/cost estimates, health/legal advice, and questions it cannot map to snapshot data.
- Snapshot, barangay, report, and mitigation citations appear with each answer. Stored reports are not automatically Stellar-attested; the assistant reports a confirmed attestation only when the stored proof matches the report's current version.
- Daily per-user question limits and a separate Gemini limit are shown on the page and reset daily.
- Attachments and images are not supported. Only text questions, suggested prompts, mentions, and saved conversations are available.

## Related pages

- [Mitigation](/docs/mitigation/): rule-based recommendations and tracked interventions.
- [Data sources & limits](/docs/data-and-limits/): definitions and caveats for every number the assistant can cite.
- [Workspace basics](/docs/workspace-basics/): where Climate Intelligence sits in the navigation.
