import { describe, expect, it } from 'vitest';
import type { HotspotSnapshot, SnapshotBarangay } from '../src/types';
import {
    applyCanopyPreset,
    availableCanopyYears,
    buildCanopyCsv,
    canopyChangeFill,
    canopyChangeScale,
    canopyCoverDomain,
    canopyCoverFill,
    canopyCsvFilename,
    canopyMissingFill,
    canopyYearLabel,
    compareCanopyYears,
    getCanopyValue,
    landCoverShare,
    selectCanopyBaseYear,
    selectCanopyCompareYear,
} from '../src/utils/canopySeries';

function makeRow(overrides: Partial<SnapshotBarangay> & { name: string }): SnapshotBarangay {
    return {
        psgc: '1381300000',
        temp: 34,
        mean_lst: 33,
        p90_lst: 34,
        canopy: 10,
        tree_cover_pct: 10,
        built_pct: 80,
        trend: null,
        area: 100,
        valid_pixel_pct: 100,
        valid_pixels: 5,
        sample_confidence: 'medium',
        driver: 'test',
        priority: false,
        severity: null,
        ...overrides,
    };
}

function makeSnapshot(): HotspotSnapshot {
    const series = {
        source: 'Sentinel-2 L2A dry-season canopy proxy',
        method: 'NDVI threshold calibrated against ESA WorldCover 2021 tree class',
        method_version: 'sentinel2-canopy-proxy-v1',
        threshold: 0.45,
        resolution_m: 40,
        season: 'January-May dry season',
        years: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
        baseline_year: 2021,
        latest_year: 2026,
        latest_epoch_label: '2026 dry season (Jan-May)',
        reference: {
            year: 2021,
            source: 'ESA WorldCover 2021 v200',
            tree_class: 'Trees (class 10)',
        },
        validation: {
            valid_barangays: 2,
            correlation: 0.91,
            mae_pp: 2.1,
            bias_pp: 0.3,
        },
        year_details: [
            {
                year: 2021,
                source: 'Sentinel-2 L2A',
                kind: 'proxy' as const,
                label: 'Sentinel-2 proxy 2021',
                season: 'January-May',
                scenes: 12,
                tiles: { '51PTR': 4 },
                valid_barangays: 2,
            },
        ],
        note: 'Screening estimates, not an official tree-cover census.',
        latest_mean_pct: 9.5,
        baseline_mean_pct: 12.0,
        change_mean_pp: -2.5,
        latest_valid_barangays: 2,
        baseline_valid_barangays: 2,
        total_barangays: 3,
        losing_count: 2,
        gaining_count: 0,
        stable_count: 0,
    };
    const rows = [
        makeRow({
            name: 'Lourdes',
            psgc: '1381300094',
            area: 100,
            tree_cover_pct: 12,
            canopy_years: {
                '2019': null,
                '2020': 12,
                '2021': 12,
                '2022': 12,
                '2023': 12,
                '2024': 12,
                '2025': 12,
                '2026': 9,
            },
            canopy_proxy_latest_pct: 9,
            canopy_proxy_change_pp: -3,
        }),
        makeRow({
            name: 'Amihan',
            psgc: '1381300002',
            area: 300,
            tree_cover_pct: 8,
            canopy_years: {
                '2019': null,
                '2020': 12,
                '2021': 12,
                '2022': 12,
                '2023': 12,
                '2024': 12,
                '2025': 12,
                '2026': 10,
            },
            canopy_proxy_latest_pct: 10,
            canopy_proxy_change_pp: -2,
        }),
        makeRow({
            name: 'No Proxy',
            psgc: '1381300003',
            area: 50,
            tree_cover_pct: 4,
            canopy_years: {
                '2019': null,
                '2020': null,
                '2021': null,
                '2022': null,
                '2023': null,
                '2024': null,
                '2025': null,
                '2026': null,
            },
            canopy_proxy_latest_pct: null,
            canopy_proxy_change_pp: null,
        }),
    ];
    return {
        meta: {
            city: 'Quezon City',
            period_start: '2026-12-03',
            period_end: '2026-12-10',
            generated_at: '2026-12-20T12:39:14+00:00',
            source: 'NASA MODIS Aqua MYD11A2',
            canopy_source: 'ESA WorldCover 2021 v200 (reference map)',
            canopy_proxy_source: 'Sentinel-2 L2A dry-season canopy proxy',
            canopy_proxy_years: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
            boundary_source: 'PSA/NAMRIA',
            method_version: 'ncr-8day-v3',
            valid_pixel_min_pct: 30,
            total_barangays: 3,
            hotspot_count: 1,
            no_data_count: 0,
            below_threshold_count: 0,
            snapshot_hash: 'a'.repeat(64),
        },
        summary: {
            summary_version: 'ncr-summary-v3',
            barangay_count: 3,
            with_data_count: 3,
            no_data_count: 0,
            hotspot_count: 1,
            mean_lst_c: 33.0,
            mean_p90_c: 34.0,
            median_p90_c: 34.0,
            canopy_mean_pct: 12.0,
            canopy_series: series,
            built_mean_pct: 80.0,
            tree_area_ha: 1200,
            severity_counts: { critical: 0, high: 1, moderate: 0, low: 0 },
            land_cover: [],
            thresholds: {
                moderate_p90_c: 33.0,
                high_p90_c: 33.5,
                critical_p90_c: 34.5,
            },
            previous: null,
            exposure: null,
            exposure_note: 'not available',
        },
        barangays: rows,
        items: [],
        recommendations: [],
    };
}

describe('canopy series helpers', () => {
    it('reads yearly values, missing values, and available years', () => {
        const snapshot = makeSnapshot();
        const [lourdes, , noProxy] = snapshot.barangays;

        expect(getCanopyValue(lourdes, 2026)).toBe(9);
        expect(getCanopyValue(lourdes, 2019)).toBeNull();
        expect(getCanopyValue(noProxy, 2021)).toBeNull();
        expect(availableCanopyYears(snapshot)).toEqual([
            2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
        ]);
    });

    it('labels baseline and latest proxy years clearly without repeating proxy', () => {
        const snapshot = makeSnapshot();
        expect(canopyYearLabel(snapshot, 2021)).toBe('2021 · baseline dry-season proxy');
        expect(canopyYearLabel(snapshot, 2026)).toBe('2026 · latest dry-season proxy');
        expect(canopyYearLabel(snapshot, 2024)).toBe('2024 · dry-season proxy');
        expect(canopyYearLabel(snapshot, 2024)).not.toContain('proxy dry-season proxy');
    });

    it('keeps baseline before comparison when years change', () => {
        const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
        expect(selectCanopyBaseYear(years, 2026, 2025)).toEqual({
            baseYear: 2025,
            compareYear: 2026,
        });
        expect(selectCanopyBaseYear(years, 2025, 2021)).toEqual({
            baseYear: 2025,
            compareYear: 2026,
        });
        expect(selectCanopyCompareYear(years, 2021, 2019)).toEqual({
            baseYear: 2021,
            compareYear: 2022,
        });
        expect(selectCanopyCompareYear(years, 2024, 2022)).toEqual({
            baseYear: 2021,
            compareYear: 2022,
        });
    });

    it('keeps the requested quick-range span when it would run past the earliest year', () => {
        const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
        expect(applyCanopyPreset(years, 5, 2020)).toEqual({
            baseYear: 2019,
            compareYear: 2024,
        });
        expect(applyCanopyPreset(years, 5, 2026)).toEqual({
            baseYear: 2021,
            compareYear: 2026,
        });
        expect(applyCanopyPreset(years, 1, 2021)).toEqual({
            baseYear: 2020,
            compareYear: 2021,
        });
        expect(applyCanopyPreset(years, 3, 2023)).toEqual({
            baseYear: 2020,
            compareYear: 2023,
        });
        expect(applyCanopyPreset(years, 'max', 2023)).toEqual({
            baseYear: 2019,
            compareYear: 2026,
        });
    });

    it('area-weights means and counts only paired comparisons', () => {
        const snapshot = makeSnapshot();
        const comparison = compareCanopyYears(snapshot.barangays, 2021, 2026);

        // 2021: (12*100 + 12*300) / 400 = 12; 2026: (9*100 + 10*300) / 400 = 9.75 -> 9.8
        expect(comparison.baseMean).toBe(12);
        expect(comparison.compareMean).toBe(9.8);
        expect(comparison.changePp).toBe(-2.2);
        expect(comparison.compared).toBe(2);
        expect(comparison.losing).toBe(2);
        expect(comparison.gaining).toBe(0);
        expect(comparison.stable).toBe(0);
        expect(
            comparison.losing + comparison.gaining + comparison.stable,
        ).toBe(comparison.compared);
        expect(comparison.validBase).toBe(2);
        expect(comparison.validCompare).toBe(2);
        expect(comparison.totalRows).toBe(3);
        // Tree area uses the comparison year and only rows with values: 9% of 100 + 10% of 300 = 39 ha
        expect(comparison.treeAreaHa).toBe(39);
    });

    it('handles a comparison year with partial observation coverage', () => {
        const snapshot = makeSnapshot();
        const comparison = compareCanopyYears(snapshot.barangays, 2021, 2019);

        expect(comparison.validBase).toBe(2);
        expect(comparison.validCompare).toBe(0);
        expect(comparison.compared).toBe(0);
        expect(comparison.compareMean).toBeNull();
        expect(comparison.changePp).toBeNull();
    });

    it('computes cover and change domains and theme-aware fills', () => {
        const snapshot = makeSnapshot();
        expect(canopyCoverDomain(snapshot.barangays, [2019, 2026])).toEqual([
            0, 15,
        ]);
        expect(canopyCoverFill(null, 15, 'dark')).toBe(canopyMissingFill('dark'));
        expect(canopyCoverFill(null, 15, 'light')).toBe(canopyMissingFill('light'));
        expect(canopyCoverFill(0, 15, 'dark')).not.toBe(
            canopyCoverFill(null, 15, 'dark'),
        );
        expect(canopyCoverFill(0, 15, 'dark')).not.toBe(
            canopyCoverFill(15, 15, 'dark'),
        );
        expect(canopyChangeFill(null, 4, 'dark')).toBe(canopyMissingFill('dark'));
        expect(canopyChangeFill(null, 4, 'light')).toBe(canopyMissingFill('light'));
        expect(canopyChangeFill(0, 4, 'dark')).not.toBe(
            canopyChangeFill(null, 4, 'dark'),
        );
        expect(canopyChangeFill(-4, 4, 'dark')).not.toBe(
            canopyChangeFill(4, 4, 'dark'),
        );
    });

    it('scales change colors with a 95th percentile bound and reports clipped outliers', () => {
        const rows = [
            makeRow({ name: 'A', canopy_years: { '2021': 10, '2026': 9 } }),
            makeRow({ name: 'B', canopy_years: { '2021': 10, '2026': 8 } }),
            makeRow({ name: 'C', canopy_years: { '2021': 10, '2026': 7 } }),
            makeRow({ name: 'D', canopy_years: { '2021': 10, '2026': 6 } }),
            makeRow({ name: 'E', canopy_years: { '2021': 10, '2026': 5 } }),
            makeRow({ name: 'Outlier', canopy_years: { '2021': 50, '2026': 0 } }),
            makeRow({ name: 'Missing', canopy_years: { '2021': null, '2026': 4 } }),
        ];
        const scale = canopyChangeScale(rows, 2021, 2026);
        // |changes| = 1,2,3,4,5,50 -> nearest-rank p95 = 50? 6 * .95 = 5.7 -> ceil 6 -> 50.
        expect(scale.p95).toBe(50);
        const nine = Array.from({ length: 10 }, (_, i) =>
            makeRow({
                name: `R${i}`,
                canopy_years: { '2021': 20, '2026': 20 - (i + 1) },
            }),
        );
        nine.push(
            makeRow({ name: 'Outlier', canopy_years: { '2021': 80, '2026': 0 } }),
        );
        const scale10 = canopyChangeScale(nine, 2021, 2026);
        // 11 values: sorted abs = 1..10,80 -> ceil(11*.95)-1 = 10 -> p95=80.
        // Use 20 values so the single extreme sits above the 95th percentile.
        const twenty = Array.from({ length: 20 }, (_, i) =>
            makeRow({
                name: `S${i}`,
                canopy_years: { '2021': 20, '2026': 20 - ((i % 10) + 1) },
            }),
        );
        twenty.push(
            makeRow({ name: 'Extreme', canopy_years: { '2021': 80, '2026': 0 } }),
        );
        const scale21 = canopyChangeScale(twenty, 2021, 2026);
        expect(scale21.p95).toBe(10);
        expect(scale21.bound).toBe(12);
        expect(scale21.clippedCount).toBe(1);
        expect(scale21.min).toBe(-80);
        expect(scale21.max).toBe(-1);
    });

    it('reads a land-cover class share from the composition data', () => {
        const data = [
            { label: 'Built-up', value: 67.6, color: '#e25353' },
            { label: 'Tree cover', value: 27.5, color: '#2fb15c' },
        ];
        expect(landCoverShare(data, 'Built-up')).toBe(67.6);
        expect(landCoverShare(data, 'tree cover')).toBe(27.5);
        expect(landCoverShare(data, 'Water')).toBeNull();
    });
});

describe('canopy CSV export', () => {
    it('exports baseline, comparison, change, priority, heat, population, reference, source and method', () => {
        const snapshot = makeSnapshot();
        snapshot.barangays[0].priority = true;
        snapshot.barangays[0].p90_lst = 35.2;
        snapshot.barangays[0].population = 3100;
        const csv = buildCanopyCsv(snapshot, 2021, 2026);
        const lines = csv.trim().split('\r\n');

        expect(lines).toHaveLength(4);
        expect(lines[0]).toBe(
            'City,Barangay,PSGC,Baseline Year,Baseline Canopy (%),Comparison Year,Comparison Canopy (%),Change (pp),Priority,p90 LST (°C),Residents (WorldPop 2020),WorldCover 2021 Reference (%),Source,Method',
        );
        // Sorted by change ascending (largest loss first), missing last.
        expect(lines[1]).toContain(
            'Lourdes,1381300094,2021,12.0,2026,9.0,-3.0,Yes,35.2,3100,12.0',
        );
        expect(lines[2]).toContain('Amihan,1381300002,2021,12.0,2026,10.0,-2.0,No,34.0,,8.0');
        expect(lines[3]).toContain('No Proxy,1381300003,2021,,2026,,,No,34.0,,4.0');
        expect(lines[1]).toContain('Sentinel-2 L2A dry-season canopy proxy');
        expect(csv.endsWith('\r\n')).toBe(true);
    });

    it('exports an ordered subset matching the current table view', () => {
        const snapshot = makeSnapshot();
        const subset = [snapshot.barangays[1], snapshot.barangays[0]];
        const csv = buildCanopyCsv(snapshot, 2021, 2026, { barangays: subset });
        const lines = csv.trim().split('\r\n');
        expect(lines).toHaveLength(3);
        expect(lines[1].startsWith('Quezon City,Amihan,1381300002')).toBe(true);
        expect(lines[2].startsWith('Quezon City,Lourdes,1381300094')).toBe(true);
    });

    it('escapes CSV cells and builds a safe filename', () => {
        const snapshot = makeSnapshot();
        snapshot.barangays[0].name = 'Lourdes, "North"';
        const csv = buildCanopyCsv(snapshot, 2021, 2026);
        expect(csv).toContain('"Lourdes, ""North"""');
        expect(canopyCsvFilename('Quezon City', 2021, 2026)).toBe(
            'canopy-quezon-city-2021-2026.csv',
        );
    });
});
