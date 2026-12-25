import type { Barangay } from '../types';

/* ==========================
   HOTSPOT RANKING
   Deterministic heat order: p90 temperature, then residents exposed, then name.
   1 km MODIS pixels often tie several barangays; the population tie-break
   makes the order meaningful and consistent across Dashboard and Hotspots.
========================== */

export function compareHotspotsByHeat(a: Barangay, b: Barangay): number {
    return (
        b.temp - a.temp ||
        (b.population ?? -1) - (a.population ?? -1) ||
        a.name.localeCompare(b.name)
    );
}

export function sortHotspotsByHeat(rows: Barangay[]): Barangay[] {
    return [...rows].sort(compareHotspotsByHeat);
}
