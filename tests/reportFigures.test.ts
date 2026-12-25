import { describe, expect, it } from 'vitest';
import type { BarangayBoundaries } from '../src/components/map/barangayBorders';
import type { HotspotSnapshot, Report } from '../src/types';
import {
    projectCityBoundaries,
    scatterFit,
} from '../src/utils/reportFigures';
import {
    buildReportCsv,
    reportCsvFilename,
} from '../src/utils/reportExport';

const boundaries: BarangayBoundaries = {
    type: 'FeatureCollection',
    features: [
        {
            type: 'Feature',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [121, 14.6],
                        [121.1, 14.6],
                        [121.1, 14.7],
                        [121, 14.7],
                        [121, 14.6],
                    ],
                ],
            },
            properties: { adm4_psgc: '1381300001', adm4_en: 'Alicia' },
        },
        {
            type: 'Feature',
            geometry: {
                type: 'MultiPolygon',
                coordinates: [
                    [
                        [
                            [121.1, 14.6],
                            [121.15, 14.6],
                            [121.15, 14.65],
                            [121.1, 14.65],
                            [121.1, 14.6],
                        ],
                    ],
                ],
            },
            properties: { adm4_psgc: '1381300002', adm4_en: 'Amihan' },
        },
    ],
};

function makeSnapshot(): HotspotSnapshot {
    const summary = {
        summary_version: 'ncr-summary-v1',
        barangay_count: 2,
        with_data_count: 1,
        no_data_count: 1,
        hotspot_count: 1,
        mean_lst_c: 32.5,
        mean_p90_c: 33.7,
        median_p90_c: 33.6,
        canopy_mean_pct: 27.3,
        canopy_series: {
            source: 'Sentinel-2 L2A dry-season canopy proxy',
            method: 'annual median NDVI threshold',
            method_version: 'sentinel2-canopy-proxy-v1',
            threshold: 0.45,
            resolution_m: 40,
            season: 'January–May',
            years: [2021, 2026],
            baseline_year: 2021,
            latest_year: 2026,
            latest_epoch_label: 'Jan–May 2026',
            reference: {
                year: 2021,
                source: 'ESA WorldCover 2021 v200',
                tree_class: 'tree cover',
            },
            validation: {},
            year_details: [],
            note: 'Screening estimate, not an official tree-cover census.',
            latest_mean_pct: 26.8,
            baseline_mean_pct: 27.3,
            change_mean_pp: -0.5,
            latest_valid_barangays: 2,
            baseline_valid_barangays: 2,
            total_barangays: 2,
            losing_count: 1,
            gaining_count: 1,
            stable_count: 0,
        },
        built_mean_pct: 67.8,
        tree_area_ha: 4444,
        severity_counts: { critical: 1, high: 0, moderate: 0, low: 0 },
        land_cover: [],
        thresholds: {
            moderate_p90_c: 33.6,
            high_p90_c: 34.6,
            critical_p90_c: 34.9,
        },
        previous: null,
        exposure: null,
        exposure_note: 'not available',
    };
    return {
        meta: {
            city: 'Quezon City',
            period_start: '2026-12-03',
            period_end: '2026-12-10',
            generated_at: '2026-12-20T12:39:14+00:00',
            source: 'NASA MODIS Aqua MYD11A2',
            canopy_source: 'ESA WorldCover 2021',
            boundary_source: 'PSA/NAMRIA',
            method_version: 'ncr-8day-v1',
            valid_pixel_min_pct: 30,
            total_barangays: 2,
            hotspot_count: 1,
            no_data_count: 1,
            below_threshold_count: 0,
            snapshot_hash: 'a'.repeat(64),
        },
        summary,
        barangays: [
            {
                name: 'Amihan',
                psgc: '1381300002',
                temp: null,
                mean_lst: null,
                p90_lst: null,
                canopy: 0,
                tree_cover_pct: 0,
                canopy_years: { '2021': 4.2, '2026': null },
                canopy_proxy_latest_pct: null,
                canopy_proxy_change_pp: null,
                built_pct: 100,
                population: 1234,
                trend: null,
                area: 13,
                valid_pixel_pct: 0,
                valid_pixels: 0,
                sample_confidence: 'low',
                driver: 'no clear-sky pixel',
                priority: false,
                severity: null,
            },
            {
                name: 'Lourdes, "North"',
                psgc: '1381300094',
                temp: 35.2,
                mean_lst: 34.1,
                p90_lst: 35.2,
                canopy: 0,
                tree_cover_pct: 0,
                canopy_years: { '2021': 7.0, '2026': 3.5 },
                canopy_proxy_latest_pct: 3.5,
                canopy_proxy_change_pp: -3.5,
                built_pct: 100,
                population: 14264,
                trend: 0.4,
                area: 21,
                valid_pixel_pct: 100,
                valid_pixels: 3,
                sample_confidence: 'medium',
                driver: '100% built-up · 0% tree cover',
                priority: true,
                severity: 'critical',
            },
        ],
        items: [],
        recommendations: [],
    };
}

function makeReport(): Report {
    return {
        id: 1,
        title: 'Quezon City — Heat Assessment',
        type: 'Heat Assessment',
        status: 'ready',
        date: 'Dec 25, 2026',
        area: 'Lourdes, "North"',
        city: 'Quezon City',
        coverage: 'Barangay',
        periodStart: '2026-12-03',
        periodEnd: '2026-12-10',
        preparedBy: 'Maria Santos',
        autoPriorityAreas: false,
        datasets: ['lst', 'hotspots'],
        areas: ['Lourdes, "North"'],
        sections: ['maps', 'charts'],
        recommendations: 'Prioritize canopy.',
        avgSurfaceTemp: 32.5,
        peakTemp: 35.2,
        peakArea: 'Lourdes',
        criticalCount: 1,
        highCount: 0,
        moderateCount: 0,
        avgCanopy: 27.3,
        mitigationProjects: 1,
        snapshotHash: 'a'.repeat(64),
        snapshotPeriodStart: '2026-12-03',
        snapshotPeriodEnd: '2026-12-10',
        snapshotMethodVersion: 'ncr-8day-v1',
        snapshotGeneratedAt: '2026-12-20T12:39:14',
    };
}

describe('projectCityBoundaries', () => {
    it('projects polygon and multipolygon barangays into one SVG path each', () => {
        const projected = projectCityBoundaries(boundaries);
        expect(projected).not.toBeNull();
        expect(projected?.width).toBe(640);
        expect(projected?.height).toBe(420);
        expect(projected?.features).toHaveLength(2);
        expect(projected?.features[0].name).toBe('Alicia');
        expect(projected?.features[0].psgc).toBe('1381300001');
        expect(projected?.features[0].d).toMatch(/^M[\d.]+ [\d.]+L.*Z$/);
    });

    it('returns null when there is no usable geometry', () => {
        expect(projectCityBoundaries(null)).toBeNull();
        expect(
            projectCityBoundaries({ type: 'FeatureCollection', features: [] }),
        ).toBeNull();
    });
});

describe('scatterFit', () => {
    it('computes a perfect negative relationship', () => {
        const fit = scatterFit([
            { x: 0, y: 36 },
            { x: 20, y: 34 },
            { x: 40, y: 32 },
            { x: 60, y: 30 },
        ]);
        expect(fit).not.toBeNull();
        expect(fit?.r).toBeCloseTo(-1, 5);
        expect(fit?.slope).toBeCloseTo(-0.1, 5);
        expect(fit?.intercept).toBeCloseTo(36, 5);
    });

    it('returns null for degenerate data', () => {
        expect(scatterFit([])).toBeNull();
        expect(scatterFit([{ x: 1, y: 2 }])).toBeNull();
        expect(
            scatterFit([
                { x: 1, y: 2 },
                { x: 1, y: 3 },
            ]),
        ).toBeNull();
    });
});

describe('report CSV export', () => {
    it('sorts by p90 descending, keeps no-data last, and escapes CSV cells', () => {
        const csv = buildReportCsv(makeReport(), makeSnapshot());
        const lines = csv.trim().split('\r\n');
        expect(lines).toHaveLength(3);
        expect(lines[0]).toContain('Barangay,PSGC,P90 LST (°C)');
        expect(lines[1]).toContain('"Lourdes, ""North"""');
        expect(lines[1]).toContain('1381300094');
        expect(lines[0]).toContain(
            'Tree Cover 2021 Reference (%),Canopy Proxy Baseline Year,Canopy Proxy Baseline (%),Canopy Proxy Latest Year,Canopy Proxy Latest (%),Canopy Proxy Change (pp),Population (WorldPop 2020),Built-up (%)',
        );
        expect(lines[1]).toContain('35.2');
        expect(lines[1]).toContain('14264');
        expect(lines[1]).toContain('2021,7.0,2026,3.5,-3.5');
        expect(lines[2]).toContain('2021,4.2,2026,,');
        expect(lines[1]).toContain('critical');
        expect(lines[1]).toContain('Yes');
        expect(lines[2]).toContain('Amihan');
        expect(lines[2]).toContain('1234');
        expect(lines[2]).toContain(',below-threshold,');
        expect(lines[2]).toContain(',No,');
        expect(csv).toContain('a'.repeat(64));
        expect(csv.endsWith('\r\n')).toBe(true);
    });

    it('builds a filesystem-safe filename from the title, city and period', () => {
        const filename = reportCsvFilename(makeReport());
        expect(filename).toMatch(/^[a-z0-9-]+-2026-12-03\.csv$/);
        expect(filename).not.toMatch(/\s/);
    });
});
