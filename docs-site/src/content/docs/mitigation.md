---
title: Mitigation
description: Read the rule-based intervention recommendations derived from measured heat, tree cover, and built-up share.
---

Mitigation turns the selected LGU's current snapshot into a ranked list of suggested interventions. It is the "what could we do next?" page that follows hotspot and canopy analysis.

![Mitigation page with recommendation summary and ranked intervention rows](../../assets/screenshots/mitigation.webp)

## What the page shows

At the top of **Recommended Interventions**, four summary figures frame the list:

- **Interventions:** total recommendations in the snapshot, ranked by heat and canopy
- **Critical priority:** how many are marked critical priority
- **Barangays covered:** barangays with at least one suggested action
- **Evidence basis:** hotspot + canopy, rule-based ranking

The snapshot period is shown in the panel header, and the snapshot hash appears below the list so you can trace the recommendations back to their source data.

## Reading a recommendation

Each row contains:

- Category icon: tree canopy or built environment
- Action and barangay name (for example, a tree-canopy action for a low-cover barangay)
- A short rationale derived from the snapshot
- Priority tag: **Critical priority** or **High priority**
- Tree-cover share and built-up share
- p90 surface temperature in °C and barangay area in hectares
- **Inspect:** opens [Hotspots](/docs/hotspots/) filtered to that barangay

## What the recommendations are, and are not

> **Important:** These are **recommendations, not tracked projects**. No verified cooling model is attached yet, so the ranking uses measured heat, tree cover, and built-up share only. INIT.AI does not claim that a specific intervention will cool a site by a specific number of degrees.

## Coverage

The real recommendations are derived from the selected LGU's hotspot and canopy snapshot. Every supported NCR and Oriental Mindoro LGU has its own snapshot; unsupported LGUs show an explicit unavailable state. INIT.AI does not borrow actions from another LGU.

## Related pages

- [Canopy Analysis](/docs/canopy-analysis/): the low-canopy zones behind many planting recommendations.
- [Hotspots](/docs/hotspots/): the heat readings that drive priority.
- [Data sources & limits](/docs/data-and-limits/): why cooling estimates are not shown yet.
