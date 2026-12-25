import { describe, expect, it } from 'vitest';
import type { HotspotSnapshot, SnapshotBarangay } from '../src/types';
import {
    availableCanopyYears,
    buildCanopyCsv,
    canopyChangeFill,
    canopyCoverDomain,
    canopyCoverFill,
    canopyCsvFilename,
    canopyYearLabel,
    compareCanopyYears,
    getCanopyValue,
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

    it('labels baseline and latest proxy years clearly', () => {
        const snapshot = makeSnapshot();
        expect(canopyYearLabel(snapshot, 2021)).toContain('baseline');
        expect(canopyYearLabel(snapshot, 2026)).toContain('latest');
        expect(canopyYearLabel(snapshot, 2024)).toContain('proxy');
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
        expect(canopyCoverFill(null, 15, 'dark')).toBe('#262a33');
        expect(canopyCoverFill(null, 15, 'light')).toBe('#e4e7ec');
        expect(canopyCoverFill(0, 15, 'dark')).not.toBe(
            canopyCoverFill(15, 15, 'dark'),
        );
        expect(canopyChangeFill(null, 4, 'dark')).toBe('#333842');
        expect(canopyChangeFill(-4, 4, 'dark')).not.toBe(
            canopyChangeFill(4, 4, 'dark'),
        );
    });
});

describe('canopy CSV export', () => {
    it('exports baseline, comparison, change, reference, source and method', () => {
        const snapshot = makeSnapshot();
        const csv = buildCanopyCsv(snapshot, 2021, 2026);
        const lines = csv.trim().split('\r\n');

        expect(lines).toHaveLength(4);
        expect(lines[0]).toBe(
            'City,Barangay,PSGC,Baseline Year,Baseline Canopy (%),Comparison Year,Comparison Canopy (%),Change (pp),WorldCover 2021 Reference (%),Source,Method',
        );
        // Sorted by change ascending (largest loss first), missing last.
        expect(lines[1]).toContain('Lourdes,1381300094,2021,12.0,2026,9.0,-3.0,12.0');
        expect(lines[2]).toContain('Amihan,1381300002,2021,12.0,2026,10.0,-2.0,8.0');
        expect(lines[3]).toContain('No Proxy,1381300003,2021,,2026,,,4.0');
        expect(lines[1]).toContain('Sentinel-2 L2A dry-season canopy proxy');
        expect(csv.endsWith('\r\n')).toBe(true);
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
