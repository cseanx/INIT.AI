---
title: Climate Intelligence
description: Magtanong ng grounded na sagot tungkol sa heat, canopy, exposure, mitigation, at stored reports ng napiling LGU.
---

Ang **Climate Intelligence** ay ang grounded urban-heat assistant ng INIT.AI. Nasa ilalim ito ng **Analyze & act** sa sidebar, sa pagitan ng **Mitigation** at **Reports**.

![Climate Intelligence workspace na may suggested questions, grounded answers, citations, at ask bar](../../../assets/screenshots/climate-intelligence.webp)

> **Grounded, hindi open-web.** Ang mga sagot ay mula lamang sa pinakabagong snapshot ng napiling LGU, mitigation recommendations, at stored reports. May citations ang mga sagot para sa snapshot at mga barangay/report; ang hindi available na data ay tinatanggihan sa halip na i-estimate.

## Ano ang magagawa mo

- Magtanong tungkol sa pinakamainit o low-canopy na barangay, residents exposed, 2019–2026 canopy proxy change, recommended interventions, o kung ano ang konklusyon ng stored report.
- Pumili ng **Suggested question** (gamitin ang **Refresh** para magpalit ng suggestions), o mag-type ng sariling tanong sa ask bar.
- Mag-type ng **@** para mag-mention ng barangay o stored report at ituro ang assistant sa partikular na record.
- Mag-follow up sa parehong conversation (halimbawa, "the second one" o "tell me more about it"). Naka-save ang conversations kada LGU at makikita sa **History**; kapag lumipat sa ibang LGU, bagong context ang magbubukas.
- Tingnan ang source badge sa bawat sagot: **Gemini · grounded** kapag naka-configure at ginamit ang Gemini, o **Rules engine · grounded** kapag deterministic fallback ang sumagot. Ipinapakita ang fallback reason kapag hindi available o na-reject ang model answer.

## Grounding at limitasyon

- Ang mga sagot ay gumagamit lang ng numero at fact na nasa snapshot context. Bini-validate ang citations at numeric claims bago ipakita ang sagot.
- Nagpa-phrase lang ang Gemini ng grounded data kapag naka-configure ito. Kapag unavailable ang Gemini, over quota, o nabigo ang validation ng output, ang local rules engine ang sumasagot gamit ang parehong snapshot grounding.
- Tumatahimik ang assistant sa mga tanong tungkol sa iba o hindi supported na LGU, verified tree loss o canopy sa labas ng 2019–2026, hourly o air temperature at weather forecasts, cooling/cost estimates, health/legal advice, at mga tanong na hindi maimapa sa snapshot data.
- May snapshot, barangay, report, at mitigation citations sa bawat sagot. Hindi automatic na Stellar-attested ang stored reports; sinasabi lang ng assistant na confirmed ang attestation kapag tumutugma ang stored proof sa kasalukuyang bersyon ng report.
- Nakikita sa page ang daily per-user question limits at hiwalay na Gemini limit; nag-reset ito araw-araw.
- Hindi supported ang attachments at images. Text questions, suggested prompts, mentions, at saved conversations lang ang available.

## Mga kaugnay na pahina

- [Mitigation](/docs/fil/mitigation/): rule-based recommendations at tracked interventions.
- [Mga source ng data at limitasyon](/docs/fil/data-and-limits/): mga caveat para sa bawat numerong pwedeng i-cite ng assistant.
- [Mga pangunahing kaalaman sa workspace](/docs/fil/workspace-basics/): kung saan nakapuwesto ang Climate Intelligence sa nabigasyon.
