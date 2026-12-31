import { describe, expect, it } from 'vitest';
import { rankArea, sortRanking } from '../src/utils/province';
import type { NcrOverview } from '../src/services/ncrAtlas';

function overviewOf(
    places: Record<string, { meanP90: number; rows: Array<[number | null, number | null]> }>,
): NcrOverview {
    return {
        cities: Object.entries(places).map(([name, { meanP90, rows }]) => ({
            name,
            slug: name.toLowerCase(),
            periodStart: '2026-12-19',
            periodEnd: '2026-12-26',
            summary: {
                mean_p90_c: meanP90,
                canopy_mean_pct: 10,
                barangay_count: rows.length,
            },
        })),
        barangays: Object.entries(places).flatMap(([city, { rows }]) =>
            rows.map(([p90, population]) => ({ city, p90, population })),
        ),
    } as unknown as NcrOverview;
}

describe('rankArea', () => {
    const overview = overviewOf({
        Pasig: { meanP90: 31, rows: [[30, 100], [34, 500]] },
        Makati: { meanP90: 33, rows: [[32, 200], [36, 300], [null, 999]] },
        Baco: { meanP90: 40, rows: [[45, 1000]] },
    });
    const area = rankArea(overview, ['Pasig', 'Makati']);

    it('takes the middle barangay reading of the chosen places only', () => {
        expect(area.typicalP90).toBe(33);
    });

    it('counts residents in barangays hotter than that, not by city-relative severity', () => {
        const byCity = Object.fromEntries(area.rows.map((row) => [row.city, row]));
        expect(byCity.Pasig.hotterResidents).toBe(500);
        expect(byCity.Makati.hotterResidents).toBe(300);
        expect(byCity.Makati.readCount).toBe(2);
        expect(area.hotterResidents).toBe(800);
    });

    it('sorts by residents, heat or tree cover', () => {
        const names = (key: 'residents' | 'heat') =>
            sortRanking(area.rows, key).map((row) => row.city);
        expect(names('residents')).toEqual(['Pasig', 'Makati']);
        expect(names('heat')).toEqual(['Makati', 'Pasig']);
    });

    it('says residents are unknown when the data has no population', () => {
        const bare = rankArea(overviewOf({ Pasig: { meanP90: 31, rows: [[30, null]] } }), ['Pasig']);
        expect(bare.rows[0].hotterResidents).toBeNull();
        expect(bare.hotterResidents).toBeNull();
    });
});
