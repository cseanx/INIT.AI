import { describe, expect, it } from 'vitest';
import { buildClimatePrompts } from '../src/utils/climatePrompts';
import type { Barangay, HotspotSnapshot } from '../src/types';

function hotspot(
    name: string,
    temp: number,
    population: number | null,
    priority = true,
): Barangay {
    return {
        name,
        temp,
        canopy: 5,
        severity: 'critical',
        driver: 'test',
        area: 100,
        priority,
        population,
    };
}

function snapshotWith(
    items: Barangay[],
    hotspotCount = items.length,
): HotspotSnapshot {
    return {
        meta: {
            city: 'Quezon City',
            period_start: '2026-12-03',
            period_end: '2026-12-10',
            generated_at: '2026-12-11T00:00:00Z',
            source: 'MODIS',
            canopy_source: 'WorldCover 2021',
            boundary_source: 'PSA',
            valid_pixel_min_pct: 30,
            total_barangays: 142,
            hotspot_count: hotspotCount,
            no_data_count: 0,
            below_threshold_count: 68,
        },
        summary: {
            summary_version: 'v3',
            barangay_count: 142,
            with_data_count: 142,
            no_data_count: 0,
            hotspot_count: hotspotCount,
            mean_lst_c: 31,
            mean_p90_c: 33.7,
            median_p90_c: 33.4,
            canopy_mean_pct: 27.3,
            built_mean_pct: 70,
            tree_area_ha: 1000,
            severity_counts: { critical: 7, high: 26, moderate: 41, low: 68 },
            land_cover: [],
            thresholds: {},
            previous: null,
            exposure: null,
            exposure_note: '',
        },
        barangays: [],
        items,
        recommendations: [],
    };
}

describe('buildClimatePrompts', () => {
    it('builds data-aware core prompts without repeating the city name', () => {
        const snapshot = snapshotWith(
            [
                hotspot('Santo Domingo', 35.2, 24944),
                hotspot('Lourdes', 35.2, 14264),
                hotspot('Maharlika', 35.2, 6486, false),
                hotspot('Tatalon', 35.1, 48120),
            ],
            74,
        );
        const prompts = buildClimatePrompts(snapshot);
        const core = prompts.slice(0, 4);

        expect(core.map((prompt) => prompt.id)).toEqual([
            'top-tie',
            'low-canopy',
            'exposure',
            'mitigation-top',
        ]);
        expect(core.map((prompt) => prompt.category)).toEqual([
            'Hotspots',
            'Canopy',
            'Exposure',
            'Mitigation',
        ]);
        expect(core[0].text).toBe(
            'Why are Santo Domingo, Lourdes, and Maharlika tied at 35.2°C?',
        );
        expect(core[1].text).toContain('74 active hotspots');
        expect(core[2].text).toBe(
            'How many residents live in hotspot barangays?',
        );
        expect(core[3].text).toContain('Santo Domingo');
        expect(prompts.every((prompt) => !prompt.text.includes('Quezon City'))).toBe(
            true,
        );
        expect(
            prompts.every((prompt) => prompt.category === prompt.category.trim()),
        ).toBe(true);
    });

    it('uses two names when exactly two barangays tie, then a comparison otherwise', () => {
        const tied = buildClimatePrompts(
            snapshotWith([
                hotspot('Alpha', 34.1, 100),
                hotspot('Beta', 34.1, 90),
                hotspot('Gamma', 33.9, 80),
            ]),
        );
        expect(tied[0].text).toBe('Why are Alpha and Beta tied at 34.1°C?');

        const unique = buildClimatePrompts(
            snapshotWith([
                hotspot('Alpha', 34.3, 100),
                hotspot('Beta', 34.1, 90),
            ]),
        );
        expect(unique[0].text).toBe('Compare Alpha and Beta.');
    });

    it('falls back to generic rules-answerable prompts when no snapshot is loaded', () => {
        const prompts = buildClimatePrompts(null);
        expect(prompts.slice(0, 4).map((prompt) => prompt.category)).toEqual([
            'Hotspots',
            'Canopy',
            'Exposure',
            'Mitigation',
        ]);
        expect(prompts.some((prompt) => prompt.category === 'Overview')).toBe(
            true,
        );
        expect(prompts.some((prompt) => prompt.category === 'Reports')).toBe(
            false,
        );
        expect(prompts.every((prompt) => !prompt.text.includes('Quezon City'))).toBe(
            true,
        );
    });

    it('adds the stored-report prompt only when reports exist', () => {
        const without = buildClimatePrompts(null, { hasStoredReports: false });
        const withReports = buildClimatePrompts(null, {
            hasStoredReports: true,
        });
        expect(without.some((prompt) => prompt.category === 'Reports')).toBe(
            false,
        );
        expect(withReports.find((prompt) => prompt.category === 'Reports')?.text)
            .toBe('What do the latest stored reports conclude?');
    });
});
