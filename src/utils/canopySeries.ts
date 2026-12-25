import type {
    HotspotSnapshot,
    ResolvedTheme,
    SnapshotBarangay,
} from '../types';
import { atlasColorAt } from './atlas';

/* ==========================
   CANOPY SERIES HELPERS
   Year-aware comparisons for the Sentinel-2 dry-season canopy proxy series.
   The reference 2021 ESA WorldCover map is kept separate and currently only
   validates the proxy rather than being mixed into the annual comparisons.
========================== */

export interface CanopyYearStats {
    mean: number | null;
    valid: number;
    total: number;
    treeAreaHa: number;
}

export interface CanopyYearComparison {
    baseYear: number;
    compareYear: number;
    baseMean: number | null;
    compareMean: number | null;
    changePp: number | null;
    losing: number;
    gaining: number;
    stable: number;
    compared: number;
    validBase: number;
    validCompare: number;
    totalRows: number;
    treeAreaHa: number;
    baseTreeAreaHa: number;
}

export function getCanopyValue(
    row: Pick<SnapshotBarangay, 'canopy_years'>,
    year: number,
): number | null {
    const value = row.canopy_years?.[String(year)];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function availableCanopyYears(
    snapshot: HotspotSnapshot,
): number[] {
    const seriesYears =
        snapshot.summary.canopy_series?.years ??
        snapshot.meta.canopy_proxy_years ??
        [];
    if (seriesYears.length > 0) {
        return [...new Set(seriesYears)].sort((a, b) => a - b);
    }
    const keys = new Set<number>();
    for (const row of snapshot.barangays) {
        for (const key of Object.keys(row.canopy_years ?? {})) {
            const year = Number(key);
            if (Number.isInteger(year)) keys.add(year);
        }
    }
    return [...keys].sort((a, b) => a - b);
}

export function canopyYearLabel(
    snapshot: HotspotSnapshot,
    year: number,
): string {
    const series = snapshot.summary.canopy_series;
    const role =
        series && year === series.latest_year
            ? 'latest'
            : series && year === series.baseline_year
              ? 'baseline'
              : 'proxy';
    return `${year} · ${role} dry-season proxy`;
}

function areaWeightedMean(
    entries: Array<{ value: number; area: number }>,
): number | null {
    if (!entries.length) return null;
    const withArea = entries.filter((entry) => entry.area > 0);
    if (withArea.length) {
        const totalArea = withArea.reduce((sum, entry) => sum + entry.area, 0);
        if (totalArea > 0) {
            return (
                withArea.reduce(
                    (sum, entry) => sum + entry.value * entry.area,
                    0,
                ) / totalArea
            );
        }
    }
    return (
        entries.reduce((sum, entry) => sum + entry.value, 0) / entries.length
    );
}

export function canopyYearStats(
    rows: SnapshotBarangay[],
    year: number,
): CanopyYearStats {
    const entries: Array<{ value: number; area: number }> = [];
    let treeAreaHa = 0;
    for (const row of rows) {
        const value = getCanopyValue(row, year);
        if (value == null) continue;
        const area = Number.isFinite(row.area) ? Math.max(0, row.area) : 0;
        entries.push({ value, area });
        treeAreaHa += (area * value) / 100;
    }
    const mean = areaWeightedMean(entries);
    return {
        mean: mean != null ? Math.round(mean * 10) / 10 : null,
        valid: entries.length,
        total: rows.length,
        treeAreaHa: Math.round(treeAreaHa),
    };
}

export function compareCanopyYears(
    rows: SnapshotBarangay[],
    baseYear: number,
    compareYear: number,
): CanopyYearComparison {
    const base = canopyYearStats(rows, baseYear);
    const compare = canopyYearStats(rows, compareYear);
    let losing = 0;
    let gaining = 0;
    let stable = 0;
    let compared = 0;
    for (const row of rows) {
        const a = getCanopyValue(row, baseYear);
        const b = getCanopyValue(row, compareYear);
        if (a == null || b == null) continue;
        compared += 1;
        const diff = Math.round((b - a) * 10) / 10;
        if (diff < 0) losing += 1;
        else if (diff > 0) gaining += 1;
        else stable += 1;
    }
    return {
        baseYear,
        compareYear,
        baseMean: base.mean,
        compareMean: compare.mean,
        changePp:
            base.mean != null && compare.mean != null
                ? Math.round((compare.mean - base.mean) * 10) / 10
                : null,
        losing,
        gaining,
        stable,
        compared,
        validBase: base.valid,
        validCompare: compare.valid,
        totalRows: rows.length,
        treeAreaHa: compare.treeAreaHa,
        baseTreeAreaHa: base.treeAreaHa,
    };
}

export function canopyCoverDomain(
    rows: SnapshotBarangay[],
    years: number[],
): [number, number] {
    let max = 0;
    for (const row of rows) {
        for (const year of years) {
            const value = getCanopyValue(row, year);
            if (value != null && value > max) max = value;
        }
    }
    return [0, Math.max(10, Math.ceil((max + 1) / 5) * 5)];
}

/* ---------- CSV export ---------- */

function csvCell(value: unknown): string {
    if (value == null) return '';
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function canopyCsvFilename(
    city: string,
    baseYear: number,
    compareYear: number,
): string {
    const slug =
        city
            .toLowerCase()
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'city';
    return `canopy-${slug}-${baseYear}-${compareYear}.csv`;
}

export function buildCanopyCsv(
    snapshot: HotspotSnapshot,
    baseYear: number,
    compareYear: number,
): string {
    const city = snapshot.meta.city;
    const series = snapshot.summary.canopy_series;
    const source = series?.source ?? snapshot.meta.canopy_proxy_source ?? '';
    const method = series?.method ?? '';
    const headers = [
        'City',
        'Barangay',
        'PSGC',
        'Baseline Year',
        'Baseline Canopy (%)',
        'Comparison Year',
        'Comparison Canopy (%)',
        'Change (pp)',
        'WorldCover 2021 Reference (%)',
        'Source',
        'Method',
    ];
    const rows = snapshot.barangays
        .map((row) => {
            const base = getCanopyValue(row, baseYear);
            const compare = getCanopyValue(row, compareYear);
            const change =
                base != null && compare != null
                    ? Math.round((compare - base) * 10) / 10
                    : null;
            return {
                name: row.name,
                psgc: row.psgc,
                base,
                compare,
                change,
                reference: row.tree_cover_pct,
            };
        })
        .sort((a, b) => {
            if (a.change == null && b.change == null) {
                return a.name.localeCompare(b.name, undefined, { numeric: true });
            }
            if (a.change == null) return 1;
            if (b.change == null) return -1;
            return (
                a.change - b.change ||
                a.name.localeCompare(b.name, undefined, { numeric: true })
            );
        })
        .map((row) => [
            city,
            row.name,
            row.psgc,
            baseYear,
            row.base != null ? row.base.toFixed(1) : '',
            compareYear,
            row.compare != null ? row.compare.toFixed(1) : '',
            row.change != null ? row.change.toFixed(1) : '',
            row.reference != null ? row.reference.toFixed(1) : '',
            source,
            method,
        ]);
    return [headers, ...rows]
        .map((row) => row.map(csvCell).join(','))
        .join('\r\n')
        .concat('\r\n');
}

/* ---------- Theme-aware map colors ---------- */

function hexToRgb(hex: string): [number, number, number] {
    const value = hex.replace('#', '');
    return [
        Number.parseInt(value.slice(0, 2), 16),
        Number.parseInt(value.slice(2, 4), 16),
        Number.parseInt(value.slice(4, 6), 16),
    ];
}

function rgbToHex(r: number, g: number, b: number): string {
    return `#${[r, g, b]
        .map((channel) =>
            Math.max(0, Math.min(255, Math.round(channel)))
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;
}

export function mixHexColors(from: string, to: string, t: number): string {
    const [r1, g1, b1] = hexToRgb(from);
    const [r2, g2, b2] = hexToRgb(to);
    const clamped = Math.max(0, Math.min(1, t));
    return rgbToHex(
        r1 + (r2 - r1) * clamped,
        g1 + (g2 - g1) * clamped,
        b1 + (b2 - b1) * clamped,
    );
}

const LIGHT_COVER_STOPS = ['#e6ede8', '#7cc497', '#146b3b'];

export function canopyCoverFill(
    value: number | null,
    domainMax: number,
    theme: ResolvedTheme,
): string {
    if (value == null) return theme === 'light' ? '#e4e7ec' : '#262a33';
    const t = Math.max(0, Math.min(1, value / Math.max(domainMax, 1)));
    if (theme !== 'light') return atlasColorAt('canopy', t);
    if (t <= 0.5) return mixHexColors(LIGHT_COVER_STOPS[0], LIGHT_COVER_STOPS[1], t * 2);
    return mixHexColors(LIGHT_COVER_STOPS[1], LIGHT_COVER_STOPS[2], (t - 0.5) * 2);
}

const CHANGE_COLORS: Record<
    ResolvedTheme,
    { neutral: string; loss: string; gain: string }
> = {
    dark: { neutral: '#333842', loss: '#ff2d55', gain: '#00e087' },
    light: { neutral: '#d8dce3', loss: '#d32247', gain: '#0a8f55' },
};

export function canopyChangeFill(
    value: number | null,
    bound: number,
    theme: ResolvedTheme,
): string {
    const colors = CHANGE_COLORS[theme];
    if (value == null || !Number.isFinite(value)) return colors.neutral;
    const t = Math.max(-1, Math.min(1, value / Math.max(bound, 0.1)));
    if (t < 0) return mixHexColors(colors.neutral, colors.loss, Math.abs(t));
    if (t > 0) return mixHexColors(colors.neutral, colors.gain, t);
    return colors.neutral;
}

export function canopyCoverGradient(theme: ResolvedTheme): string {
    if (theme === 'light') {
        return `linear-gradient(90deg, ${LIGHT_COVER_STOPS.join(', ')})`;
    }
    return 'linear-gradient(90deg, #1f2430, #1e3f3a, #23624e, #339769, #79dd8e)';
}

export function canopyChangeGradient(
    bound: number,
    theme: ResolvedTheme,
): string {
    const colors = CHANGE_COLORS[theme];
    return `linear-gradient(90deg, ${canopyChangeFill(-bound, bound, theme)}, ${colors.neutral}, ${canopyChangeFill(bound, bound, theme)})`;
}
