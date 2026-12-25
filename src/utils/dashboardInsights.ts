import type { HotspotMeta, SnapshotBarangay } from '../types';

/* ==========================
   DASHBOARD INSIGHTS
   Pure helpers for snapshot age, scatter domains, and correlation copy.
========================== */

/** Days between the snapshot period end and today (UTC). */
export function snapshotAgeDays(
    meta: Pick<HotspotMeta, 'data_age_days' | 'period_end'>,
    today: Date = new Date(),
): number | null {
    if (
        typeof meta.data_age_days === 'number' &&
        Number.isFinite(meta.data_age_days)
    ) {
        return Math.max(0, Math.round(meta.data_age_days));
    }
    if (!meta.period_end) return null;
    const end = Date.parse(`${meta.period_end}T00:00:00Z`);
    if (!Number.isFinite(end)) return null;
    const todayUtc = Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate(),
    );
    return Math.max(0, Math.floor((todayUtc - end) / 86_400_000));
}

export interface ScatterAxis {
    min: number;
    max: number;
    step: number;
    ticks: number[];
}

export interface ScatterDomains {
    x: ScatterAxis;
    y: ScatterAxis;
}

function roundTick(value: number): number {
    return Math.round(value * 100) / 100;
}

/**
 * Padded, evenly ticked domains for the dashboard scatter. The x domain
 * includes real high-canopy barangays (up to 76%+ in Quezon City) and leaves
 * left padding so 0% dots are not clipped; y bounds snap to the tick step.
 */
export function scatterDomains(data: SnapshotBarangay[]): ScatterDomains {
    const xs = data.map((row) => row.tree_cover_pct);
    const maxX = xs.length ? Math.max(...xs) : 60;
    const xMax = xs.length
        ? Math.max(20, Math.ceil((maxX + 2) / 10) * 10)
        : 60;
    const xTicks: number[] = [];
    for (let value = 0; value <= xMax; value += 10) xTicks.push(value);

    const ys = data
        .map((row) => row.p90_lst)
        .filter((value): value is number => value != null && Number.isFinite(value));
    const minY = ys.length ? Math.min(...ys) : 28;
    const maxY = ys.length ? Math.max(...ys) : 44;
    const span = Math.max(0.8, maxY - minY);
    const step = span <= 1.5 ? 0.2 : span <= 4 ? 0.5 : 2;
    const yMin = Math.floor((minY - step * 0.6) / step) * step;
    const yMax = Math.ceil((maxY + step * 0.6) / step) * step;
    const yTicks: number[] = [];
    for (let value = yMin; value <= yMax + 1e-9; value += step) {
        yTicks.push(roundTick(value));
    }

    return {
        x: { min: -2, max: xMax, step: 10, ticks: xTicks },
        y: { min: roundTick(yMin), max: roundTick(yMax), step, ticks: yTicks },
    };
}

export interface CorrelationFit {
    r: number;
    fit: [
        { x: number; y: number },
        { x: number; y: number },
    ];
}

/** Least-squares fit + Pearson r over the plotted barangays. */
export function correlationFit(data: SnapshotBarangay[]): CorrelationFit | null {
    const n = data.length;
    if (n < 2) return null;

    const meanX = data.reduce((sum, row) => sum + row.tree_cover_pct, 0) / n;
    const meanY =
        data.reduce((sum, row) => sum + (row.p90_lst ?? 0), 0) / n;

    let covariance = 0;
    let varianceX = 0;
    let varianceY = 0;
    for (const row of data) {
        const dx = row.tree_cover_pct - meanX;
        const dy = (row.p90_lst ?? 0) - meanY;
        covariance += dx * dy;
        varianceX += dx * dx;
        varianceY += dy * dy;
    }
    if (varianceX === 0 || varianceY === 0) return null;

    const slope = covariance / varianceX;
    const intercept = meanY - slope * meanX;
    const xs = data.map((row) => row.tree_cover_pct);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);

    return {
        r: covariance / Math.sqrt(varianceX * varianceY),
        fit: [
            { x: minX, y: intercept + slope * minX },
            { x: maxX, y: intercept + slope * maxX },
        ],
    };
}

/** Plain-language descriptor for a Pearson correlation coefficient. */
export function describeCorrelation(r: number | null): string {
    if (r == null || !Number.isFinite(r)) return 'Correlation unavailable';
    const abs = Math.abs(r);
    if (abs < 0.1) return 'No clear linear link';
    const strength = abs >= 0.7 ? 'Strong' : abs >= 0.3 ? 'Moderate' : 'Weak';
    const direction = r < 0 ? 'inverse' : 'positive';
    return `${strength} ${direction} link`;
}
