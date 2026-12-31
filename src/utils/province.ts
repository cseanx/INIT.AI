/* ==========================
   PROVINCE VIEW
   Compares the cities of one area. Severity classes are relative to each
   city's own barangays, so they cannot be compared across cities. This ranks
   on measured temperature and on residents in barangays hotter than the
   area's typical (median) barangay.
========================== */

import type { NcrOverview } from '../services/ncrAtlas';

export interface PlaceRank {
    city: string;
    slug: string;
    meanP90: number;
    treeCoverPct: number;
    /** Null when the data carries no population. */
    hotterResidents: number | null;
    hotterShare: number | null;
    readCount: number;
    barangayCount: number;
    periodStart: string;
    periodEnd: string;
}

export interface AreaRanking {
    typicalP90: number | null;
    hotterResidents: number | null;
    rows: PlaceRank[];
}

export type RankKey = 'residents' | 'heat' | 'canopy';

function median(values: number[]): number | null {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function rankArea(overview: NcrOverview, cities: readonly string[]): AreaRanking {
    const wanted = new Set(cities);
    const barangays = overview.barangays.filter((row) => wanted.has(row.city));
    const typicalP90 = median(
        barangays.flatMap((row) => (row.p90 === null ? [] : [row.p90])),
    );

    const rows: PlaceRank[] = overview.cities
        .filter((city) => wanted.has(city.name))
        .map((city) => {
            const read = barangays.filter((row) => row.city === city.name && row.p90 !== null);
            const known = read.length > 0 && read.every((row) => row.population !== null);
            const residents = read.reduce((sum, row) => sum + (row.population ?? 0), 0);
            const hotter = read
                .filter((row) => typicalP90 !== null && (row.p90 as number) > typicalP90)
                .reduce((sum, row) => sum + (row.population ?? 0), 0);
            return {
                city: city.name,
                slug: city.slug,
                meanP90: city.summary.mean_p90_c as number,
                treeCoverPct: Number(city.summary.canopy_mean_pct ?? 0),
                hotterResidents: known ? hotter : null,
                hotterShare: known && residents > 0 ? hotter / residents : null,
                readCount: read.length,
                barangayCount: Number(city.summary.barangay_count ?? read.length),
                periodStart: city.periodStart,
                periodEnd: city.periodEnd,
            };
        });

    const counted = rows.every((row) => row.hotterResidents !== null);
    return {
        typicalP90,
        hotterResidents: counted
            ? rows.reduce((sum, row) => sum + (row.hotterResidents as number), 0)
            : null,
        rows,
    };
}

/** Worst first: most residents, hottest, or least tree cover. */
export function sortRanking(rows: readonly PlaceRank[], key: RankKey): PlaceRank[] {
    const score = (row: PlaceRank) =>
        key === 'residents'
            ? (row.hotterResidents ?? -1)
            : key === 'heat'
              ? row.meanP90
              : -row.treeCoverPct;
    return [...rows].sort((a, b) => score(b) - score(a) || a.city.localeCompare(b.city));
}
