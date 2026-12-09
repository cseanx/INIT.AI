import { describe, expect, it } from 'vitest';
import {
    buildReportPayload,
    buildSummary,
    generateRecommendations,
    newDraft,
} from '../src/reports/reportService';
import type { HotspotSnapshot } from '../src/types';

const snapshot: HotspotSnapshot = {
    meta: {
        city: 'Quezon City',
        period_start: '2026-11-25',
        period_end: '2026-12-02',
        generated_at: '2026-12-05T12:00:00+00:00',
        source: 'test',
        canopy_source: 'test',
        boundary_source: 'test',
        method_version: 'qc-8day-v2',
        summary_version: 'qc-summary-v1',
        valid_pixel_min_pct: 30,
        total_barangays: 2,
        hotspot_count: 1,
        no_data_count: 0,
        below_threshold_count: 1,
        snapshot_hash: 'a'.repeat(64),
    },
    summary: {
        summary_version: 'qc-summary-v1',
        barangay_count: 2,
        with_data_count: 2,
        no_data_count: 0,
        hotspot_count: 1,
        mean_lst_c: 32.1,
        mean_p90_c: 33.3,
        median_p90_c: 33.0,
        canopy_mean_pct: 27.3,
        built_mean_pct: 67.8,
        tree_area_ha: 4444,
        severity_counts: { critical: 1, high: 0, moderate: 0, low: 1 },
        land_cover: [],
        thresholds: {
            moderate_p90_c: 32.8,
            high_p90_c: 33.2,
            critical_p90_c: 33.7,
        },
        previous: null,
        exposure: null,
        exposure_note: 'not available',
    },
    barangays: [
        {
            name: 'Hot',
            psgc: '1',
            temp: 34.0,
            mean_lst: 34.0,
            p90_lst: 34.0,
            canopy: 5,
            tree_cover_pct: 5,
            built_pct: 90,
            canopyChange: null,
            trend: null,
            area: 100,
            valid_pixel_pct: 100,
            valid_pixels: 5,
            sample_confidence: 'medium',
            driver: 'test',
            priority: true,
            severity: 'critical',
        },
        {
            name: 'Cool',
            psgc: '2',
            temp: 31.0,
            mean_lst: 31.0,
            p90_lst: 31.0,
            canopy: 50,
            tree_cover_pct: 50,
            built_pct: 20,
            canopyChange: null,
            trend: null,
            area: 100,
            valid_pixel_pct: 100,
            valid_pixels: 5,
            sample_confidence: 'medium',
            driver: 'test',
            priority: false,
            severity: null,
        },
    ],
    items: [
        {
            name: 'Hot',
            temp: 34.0,
            canopy: 5,
            severity: 'critical',
            driver: 'test',
            area: 100,
            priority: true,
        },
    ],
    recommendations: [
        {
            id: '1-tree-canopy',
            barangay: 'Hot',
            psgc: '1',
            category: 'tree-canopy',
            action: 'Expand tree canopy',
            rationale: '34.0°C p90 with 5% tree cover.',
            priority: 'critical',
            tree_cover_pct: 5,
            built_pct: 90,
            p90_lst: 34.0,
            area_ha: 100,
            estimated_effect: null,
            note: 'No verified cooling estimate for this site yet.',
        },
    ],
};

describe('report snapshot integrity', () => {
    it('derives report metrics from the snapshot summary', () => {
        const summary = buildSummary(snapshot);
        expect(summary.avgSurfaceTemp).toBe(32.1);
        expect(summary.peakTemp).toBe(34.0);
        expect(summary.peakArea).toBe('Hot');
        expect(summary.criticalCount).toBe(1);
        expect(summary.avgCanopy).toBe(27.3);
        expect(summary.mitigationProjects).toBe(1);
    });

    it('pins provenance into the report payload', () => {
        const draft = newDraft({
            title: 'QC report',
            periodStart: '2026-11-25',
            periodEnd: '2026-12-02',
            preparedBy: 'Tester',
            areas: ['Hot'],
        });
        const payload = buildReportPayload(draft, snapshot);

        expect(payload.snapshotHash).toBe('a'.repeat(64));
        expect(payload.snapshotPeriodStart).toBe('2026-11-25');
        expect(payload.snapshotPeriodEnd).toBe('2026-12-02');
        expect(payload.snapshotMethodVersion).toBe('qc-8day-v2');
        expect(payload.avgSurfaceTemp).toBe(32.1);
    });

    it('does not invent a cooling estimate in recommendations', () => {
        const draft = newDraft({ city: 'Quezon City' });
        const text = generateRecommendations(draft, snapshot);

        expect(text).toContain('Expand tree canopy in Hot');
        expect(text).not.toContain('+10% canopy');
        expect(text).toContain('No verified cooling estimate');
    });
});
