import { describe, expect, it } from 'vitest';
import {
    buildNcrOverview,
    cityNameFromSlug,
    citySlugFor,
    parseAtlasLayer,
} from '../src/services/ncrAtlas';
import type { HotspotSnapshot, Severity } from '../src/types';
import {
    atlasColorForValue,
    atlasSeverityKey,
    formatAtlasPeriod,
    formatAtlasPct,
} from '../src/utils/atlas';

interface SnapshotInput {
    cityName: string;
    periodStart?: string;
    periodEnd?: string;
    hash?: string;
    summary?: Partial<HotspotSnapshot['summary']>;
    rows?: Array<{
        psgc: string;
        name: string;
        p90: number | null;
        severity: Severity | null;
    }>;
}

function makeSnapshot(input: SnapshotInput): HotspotSnapshot {
    const rows = input.rows ?? [];
    const summary: HotspotSnapshot['summary'] = {
        summary_version: 'ncr-summary-v1',
        barangay_count: rows.length,
        with_data_count: rows.filter((row) => row.p90 != null).length,
        no_data_count: rows.filter((row) => row.p90 == null).length,
        hotspot_count: rows.filter((row) => row.severity != null).length,
        mean_lst_c: 32,
        mean_p90_c: 33,
        median_p90_c: 33,
        canopy_mean_pct: 10,
        built_mean_pct: 75,
        tree_area_ha: 12,
        severity_counts: {
            critical: rows.filter((row) => row.severity === 'critical').length,
            high: rows.filter((row) => row.severity === 'high').length,
            moderate: rows.filter((row) => row.severity === 'moderate').length,
            low: rows.filter((row) => row.p90 != null && row.severity == null).length,
        },
        land_cover: [],
        thresholds: {},
        previous: null,
        exposure: null,
        exposure_note: '',
        ...input.summary,
    };
    return {
        meta: {
            city: input.cityName,
            period_start: input.periodStart ?? '2026-12-03',
            period_end: input.periodEnd ?? '2026-12-10',
            generated_at: '2026-12-20T00:00:00Z',
            source: 'NASA MODIS Aqua',
            canopy_source: 'ESA WorldCover 2021',
            boundary_source: 'PSA/NAMRIA',
            method_version: 'ncr-8day-v1',
            valid_pixel_min_pct: 30,
            total_barangays: rows.length,
            hotspot_count: summary.hotspot_count,
            no_data_count: summary.no_data_count,
            below_threshold_count: summary.severity_counts.low,
            snapshot_hash: input.hash ?? 'abc123',
        },
        summary,
        barangays: rows.map((row) => ({
            name: row.name,
            psgc: row.psgc,
            temp: row.p90,
            mean_lst: row.p90,
            p90_lst: row.p90,
            canopy: 0,
            tree_cover_pct: 5,
            built_pct: 80,
            canopyChange: null,
            trend: null,
            area: 4,
            valid_pixel_pct: row.p90 == null ? 0 : 100,
            valid_pixels: row.p90 == null ? 0 : 3,
            sample_confidence: 'medium',
            driver: '80% built-up · 5% tree cover',
            priority: row.severity === 'critical',
            severity: row.severity,
        })),
        items: [],
        recommendations: [],
    };
}

describe('NCR atlas overview composition', () => {
    const overview = buildNcrOverview([
        {
            city: 'Caloocan',
            snapshot: makeSnapshot({
                cityName: 'Caloocan',
                hash: 'cal-hash',
                summary: {
                    mean_p90_c: 34.2,
                    canopy_mean_pct: 22.8,
                    built_mean_pct: 75.7,
                    severity_counts: { critical: 1, high: 0, moderate: 0, low: 1 },
                },
                rows: [
                    { psgc: '1380100001', name: 'Barangay 1', p90: 35, severity: 'critical' },
                    { psgc: '1380100002', name: 'Barangay 2', p90: 32, severity: null },
                    { psgc: '1380100003', name: 'Barangay 3', p90: null, severity: null },
                ],
            }),
        },
        {
            city: 'Manila',
            snapshot: makeSnapshot({
                cityName: 'Manila',
                hash: 'mnl-hash',
                summary: {
                    mean_p90_c: 33.4,
                    canopy_mean_pct: 4.1,
                    built_mean_pct: 87.6,
                    severity_counts: { critical: 0, high: 1, moderate: 0, low: 0 },
                },
                rows: [
                    { psgc: '1380605070', name: 'Barangay 367', p90: 35.2, severity: 'high' },
                    { psgc: '1380605071', name: 'Barangay 368', p90: null, severity: null },
                ],
            }),
        },
    ]);

    it('keeps per-city summaries and provenance', () => {
        expect(overview.cities.map((city) => city.slug)).toEqual(['caloocan', 'manila']);
        expect(overview.cities[1].snapshotHash).toBe('mnl-hash');
        expect(overview.period).toEqual({ start: '2026-12-03', end: '2026-12-10' });
        expect(overview.periodsUniform).toBe(true);
    });

    it('sums hotspot totals and severity without pooling thresholds', () => {
        expect(overview.totals.totalHotspots).toBe(2);
        expect(overview.totals.severityCounts).toEqual({
            critical: 1,
            high: 1,
            moderate: 0,
            low: 1,
        });
        expect(overview.totals.avgP90).toBeCloseTo(33.8);
        expect(overview.totals.avgCanopy).toBeCloseTo(13.45);
    });

    it('orders coverage gaps and indexes every barangay', () => {
        expect(overview.totals.gaps).toEqual([
            { name: 'Caloocan', slug: 'caloocan', noData: 1, total: 3 },
            { name: 'Manila', slug: 'manila', noData: 1, total: 2 },
        ]);
        // Equal no-data counts fall back to alphabetical order.
        expect(overview.barangays).toHaveLength(5);
        const noData = overview.barangays.find((row) => row.psgc === '1380605071');
        expect(noData?.p90).toBeNull();
        expect(atlasSeverityKey(noData?.p90, noData?.severity)).toBe('none');
    });

    it('computes absolute metric domains from city averages', () => {
        expect(overview.domains.lst).toEqual([33.4, 34.2]);
        expect(overview.domains.canopy).toEqual([4.1, 22.8]);
    });

    it('flags mixed snapshot windows instead of pretending they match', () => {
        const mixed = buildNcrOverview([
            { city: 'Manila', snapshot: makeSnapshot({ cityName: 'Manila' }) },
            {
                city: 'Makati',
                snapshot: makeSnapshot({
                    cityName: 'Makati',
                    periodStart: '2026-11-25',
                    periodEnd: '2026-12-02',
                }),
            },
        ]);
        expect(mixed.periodsUniform).toBe(false);
        expect(mixed.period).toEqual({ start: '2026-11-25', end: '2026-12-10' });
    });

    it('maps slugs and layers to canonical values', () => {
        expect(citySlugFor('Parañaque')).toBe('paranaque');
        expect(citySlugFor('Calapan City')).toBe('calapan-city');
        expect(cityNameFromSlug('quezon-city')).toBe('Quezon City');
        expect(cityNameFromSlug('puerto-galera')).toBe('Puerto Galera');
        expect(cityNameFromSlug('not-a-city')).toBeNull();
        expect(parseAtlasLayer('hotspots')).toBe('hotspots');
        expect(parseAtlasLayer('bogus')).toBe('surface');
        expect(parseAtlasLayer(null)).toBe('surface');
    });
});

describe('atlas presentation helpers', () => {
    it('formats periods, references, and colors', () => {
        expect(formatAtlasPeriod('2026-12-03', '2026-12-10')).toBe('3–10 Dec 2026');
        expect(formatAtlasPeriod('2026-11-28', '2026-12-05')).toBe('28 Nov – 5 Dec 2026');
        expect(formatAtlasPct(4.06)).toBe('4.1%');
        expect(formatAtlasPct(0)).toBe('0%');
        expect(atlasSeverityKey(33.5, null)).toBe('low');
        expect(atlasColorForValue('lst', 0, [0, 10])).not.toBe(
            atlasColorForValue('lst', 10, [0, 10]),
        );
    });
});
