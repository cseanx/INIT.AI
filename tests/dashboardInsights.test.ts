import { describe, expect, it } from 'vitest';
import type { Barangay, SnapshotBarangay } from '../src/types';
import {
    correlationFit,
    describeCorrelation,
    scatterDomains,
    snapshotAgeDays,
} from '../src/utils/dashboardInsights';
import {
    compareHotspotsByHeat,
    sortHotspotsByHeat,
} from '../src/utils/hotspotRanking';

function row(overrides: Partial<SnapshotBarangay> = {}): SnapshotBarangay {
    return {
        name: 'Barangay',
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

function hotspot(
    name: string,
    temp: number,
    population: number | null,
): Barangay {
    return {
        name,
        temp,
        canopy: 5,
        severity: 'critical',
        driver: 'test',
        area: 10,
        priority: true,
        population,
    };
}

describe('snapshotAgeDays', () => {
    it('prefers the backend-reported age and falls back to the period end', () => {
        expect(
            snapshotAgeDays(
                { data_age_days: 15, period_end: '2026-12-10' },
                new Date('2026-12-25T18:00:00Z'),
            ),
        ).toBe(15);
        expect(
            snapshotAgeDays(
                { period_end: '2026-12-10' },
                new Date('2026-12-25T18:00:00Z'),
            ),
        ).toBe(15);
        expect(
            snapshotAgeDays(
                { period_end: '2026-12-10' },
                new Date('2026-12-10T01:00:00Z'),
            ),
        ).toBe(0);
    });

    it('returns null for missing or invalid dates', () => {
        expect(snapshotAgeDays({ period_end: '' })).toBeNull();
        expect(snapshotAgeDays({ period_end: 'not-a-date' })).toBeNull();
    });
});

describe('scatterDomains', () => {
    it('pads the x domain to cover real high-canopy barangays and 0% dots', () => {
        const domains = scatterDomains([
            row({ tree_cover_pct: 0, p90_lst: 31.9 }),
            row({ tree_cover_pct: 76.2, p90_lst: 35.2 }),
        ]);

        expect(domains.x.min).toBe(-2);
        expect(domains.x.max).toBe(80);
        expect(domains.x.ticks).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80]);
    });

    it('snaps y bounds to the tick step so outer intervals stay even', () => {
        const domains = scatterDomains([
            row({ tree_cover_pct: 10, p90_lst: 31.9 }),
            row({ tree_cover_pct: 30, p90_lst: 35.2 }),
        ]);

        expect(domains.y.step).toBe(0.5);
        expect(domains.y.min).toBe(31.5);
        expect(domains.y.max).toBe(35.5);
        expect(domains.y.ticks).toEqual([
            31.5, 32, 32.5, 33, 33.5, 34, 34.5, 35, 35.5,
        ]);
        for (let i = 1; i < domains.y.ticks.length; i += 1) {
            expect(domains.y.ticks[i] - domains.y.ticks[i - 1]).toBeCloseTo(
                domains.y.step,
                6,
            );
        }
    });

    it('falls back to sensible bounds for an empty snapshot', () => {
        const domains = scatterDomains([]);
        expect(domains.x.max).toBe(60);
        expect(domains.y.min).toBeLessThan(28);
        expect(domains.y.max).toBeGreaterThan(44);
    });
});

describe('correlationFit and description', () => {
    it('computes least-squares fit and Pearson r', () => {
        const fit = correlationFit([
            row({ tree_cover_pct: 0, p90_lst: 36 }),
            row({ tree_cover_pct: 20, p90_lst: 34 }),
            row({ tree_cover_pct: 40, p90_lst: 32 }),
            row({ tree_cover_pct: 60, p90_lst: 30 }),
        ]);
        expect(fit).not.toBeNull();
        expect(fit?.r).toBeCloseTo(-1, 5);
        expect(fit?.fit[0].y).toBeCloseTo(36, 5);
        expect(fit?.fit[1].y).toBeCloseTo(30, 5);
    });

    it('returns null for degenerate data and describes strength honestly', () => {
        expect(correlationFit([])).toBeNull();
        expect(correlationFit([row()])).toBeNull();
        expect(correlationFit([row(), row()])).toBeNull();
        expect(describeCorrelation(-0.34)).toBe('Moderate inverse link');
        expect(describeCorrelation(0.75)).toBe('Strong positive link');
        expect(describeCorrelation(-0.15)).toBe('Weak inverse link');
        expect(describeCorrelation(0.02)).toBe('No clear linear link');
        expect(describeCorrelation(null)).toBe('Correlation unavailable');
    });
});

describe('hotspot ranking tie-break', () => {
    it('orders ties by residents exposed, then name', () => {
        const rows = [
            hotspot('Lourdes', 35.2, 14264),
            hotspot('Santo Domingo', 35.2, 24944),
            hotspot('Salvacion', 35.2, 4532),
            hotspot('Alpha', 35.2, 4532),
            hotspot('Cooler', 35.0, 99999),
        ];
        expect(
            sortHotspotsByHeat(rows).map((item) => item.name),
        ).toEqual([
            'Santo Domingo',
            'Lourdes',
            'Alpha',
            'Salvacion',
            'Cooler',
        ]);
        expect(
            compareHotspotsByHeat(
                hotspot('Lourdes', 35.2, 14264),
                hotspot('Santo Domingo', 35.2, 24944),
            ),
        ).toBeGreaterThan(0);
    });
});
