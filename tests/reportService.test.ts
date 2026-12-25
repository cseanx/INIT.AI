import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadStoredReports } from '../src/reports/reportService';

const STORAGE_KEY = 'initai_reports_store';

function stubStoredReports(items: unknown[]): void {
    vi.stubGlobal('localStorage', {
        getItem: (key: string) =>
            key === STORAGE_KEY ? JSON.stringify(items) : null,
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
        key: vi.fn(),
        length: 1,
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('loadStoredReports normalization', () => {
    it('preserves top-level fields on locally saved reports', () => {
        const snapshotHash = 'a'.repeat(64);
        stubStoredReports([
            {
                id: 'local-1',
                title: 'Quezon City Heat Assessment',
                type: 'Heat Assessment',
                status: 'ready',
                date: 'Dec 25, 2026',
                city: 'Quezon City',
                coverage: 'Barangay',
                periodStart: '2026-12-03',
                periodEnd: '2026-12-10',
                preparedBy: 'Maria Santos',
                area: 'Lourdes, Salvacion',
                autoPriorityAreas: true,
                datasets: ['lst', 'hotspots', 'canopy'],
                sections: ['summary', 'maps', 'charts'],
                areas: ['Lourdes', 'Salvacion'],
                recommendations: 'Prioritize tree canopy in Lourdes.',
                avgSurfaceTemp: 32.5,
                snapshotHash,
                snapshotPeriodStart: '2026-12-03',
                snapshotPeriodEnd: '2026-12-10',
            },
        ]);

        const [report] = loadStoredReports();
        expect(report.id).toBe('local-1');
        expect(report.city).toBe('Quezon City');
        expect(report.coverage).toBe('Barangay');
        expect(report.periodStart).toBe('2026-12-03');
        expect(report.periodEnd).toBe('2026-12-10');
        expect(report.preparedBy).toBe('Maria Santos');
        expect(report.autoPriorityAreas).toBe(true);
        expect(report.datasets).toEqual(['lst', 'hotspots', 'canopy']);
        expect(report.sections).toEqual(['summary', 'maps', 'charts']);
        expect(report.areas).toEqual(['Lourdes', 'Salvacion']);
        expect(report.recommendations).toBe('Prioritize tree canopy in Lourdes.');
        expect(report.avgSurfaceTemp).toBe(32.5);
        expect(report.snapshotHash).toBe(snapshotHash);
    });

    it('migrates legacy draft/summary reports without losing sections', () => {
        stubStoredReports([
            {
                id: 2,
                title: 'Legacy Heat Report',
                type: 'Hotspot Report',
                status: 'ready',
                datasets: ['lst'],
                draft: {
                    city: 'Manila',
                    coverage: 'District',
                    periodStart: '2026-05-01',
                    periodEnd: '2026-05-08',
                    preparedBy: 'Legacy User',
                    sections: ['maps', 'charts'],
                    areas: ['Binondo'],
                    recommendations: 'Legacy recommendation.',
                },
                summary: {
                    avgSurfaceTemp: 31.2,
                    peakTemp: 34.8,
                    criticalCount: 4,
                },
            },
        ]);

        const [report] = loadStoredReports();
        expect(report.city).toBe('Manila');
        expect(report.coverage).toBe('District');
        expect(report.periodStart).toBe('2026-05-01');
        expect(report.periodEnd).toBe('2026-05-08');
        expect(report.preparedBy).toBe('Legacy User');
        expect(report.sections).toEqual(['maps', 'charts']);
        expect(report.areas).toEqual(['Binondo']);
        expect(report.recommendations).toBe('Legacy recommendation.');
        expect(report.avgSurfaceTemp).toBe(31.2);
        expect(report.peakTemp).toBe(34.8);
        expect(report.criticalCount).toBe(4);
        expect(report.datasets).toEqual(['lst']);
    });
});
