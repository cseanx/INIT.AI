import type {
    HotspotSnapshot,
    LandCoverDatum,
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
              : null;
    return role
        ? `${year} · ${role} dry-season proxy`
        : `${year} · dry-season proxy`;
}

export type CanopyYearPreset = 1 | 3 | 5 | 'max';

function sortedUniqueYears(years: number[]): number[] {
    return [...new Set(years)].filter(Number.isFinite).sort((a, b) => a - b);
}

/** Pick a valid baseline < comparison pair after changing the baseline year. */
export function selectCanopyBaseYear(
    years: number[],
    nextBase: number,
    currentCompare: number,
): { baseYear: number; compareYear: number } {
    const sorted = sortedUniqueYears(years);
    if (!sorted.length) return { baseYear: nextBase, compareYear: currentCompare };
    const base = sorted.includes(nextBase) ? nextBase : sorted[0];
    let compare = sorted.includes(currentCompare)
        ? currentCompare
        : sorted[sorted.length - 1];
    if (base < compare) return { baseYear: base, compareYear: compare };
    const later = sorted.find((year) => year > base);
    if (later != null) return { baseYear: base, compareYear: later };
    const earlier = [...sorted].reverse().find((year) => year < base);
    if (earlier != null) return { baseYear: earlier, compareYear: base };
    return { baseYear: base, compareYear: compare };
}

/** Pick a valid baseline < comparison pair after changing the comparison year. */
export function selectCanopyCompareYear(
    years: number[],
    currentBase: number,
    nextCompare: number,
): { baseYear: number; compareYear: number } {
    const sorted = sortedUniqueYears(years);
    if (!sorted.length) return { baseYear: currentBase, compareYear: nextCompare };
    let base = sorted.includes(currentBase) ? currentBase : sorted[0];
    const compare = sorted.includes(nextCompare)
        ? nextCompare
        : sorted[sorted.length - 1];
    if (base < compare) return { baseYear: base, compareYear: compare };
    const earlier = [...sorted].reverse().find((year) => year < compare);
    if (earlier != null) return { baseYear: earlier, compareYear: compare };
    const later = sorted.find((year) => year > base);
    if (later != null) return { baseYear: base, compareYear: later };
    return { baseYear: base, compareYear: compare };
}

/**
 * Resolve a quick-range preset to a real year pair. Presets that would run
 * past the earliest year shift the pair forward so the requested span is kept.
 */
export function applyCanopyPreset(
    years: number[],
    preset: CanopyYearPreset,
    currentCompare?: number,
): { baseYear: number; compareYear: number } {
    const sorted = sortedUniqueYears(years);
    if (!sorted.length) {
        return { baseYear: currentCompare ?? 0, compareYear: currentCompare ?? 0 };
    }
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    if (preset === 'max') return { baseYear: min, compareYear: max };
    const anchor =
        currentCompare != null && sorted.includes(currentCompare)
            ? currentCompare
            : max;
    const targetBase = anchor - preset;
    if (targetBase >= min) {
        const base =
            [...sorted].reverse().find((year) => year <= targetBase) ?? min;
        return { baseYear: base, compareYear: anchor };
    }
    const shiftedCompare =
        sorted.find((year) => year >= min + preset) ?? max;
    return { baseYear: min, compareYear: shiftedCompare };
}

export function landCoverShare(
    data: LandCoverDatum[],
    label: string,
): number | null {
    const needle = label.trim().toLowerCase();
    const datum = data.find(
        (entry) => entry.label.trim().toLowerCase() === needle,
    );
    return datum && Number.isFinite(datum.value) ? datum.value : null;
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

export interface BuildCanopyCsvOptions {
    /** Ordered subset to export (e.g. the current filtered/sorted table view). */
    barangays?: SnapshotBarangay[];
}

export function buildCanopyCsv(
    snapshot: HotspotSnapshot,
    baseYear: number,
    compareYear: number,
    options: BuildCanopyCsvOptions = {},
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
        'Priority',
        'p90 LST (°C)',
        'Residents (WorldPop 2020)',
        'WorldCover 2021 Reference (%)',
        'Source',
        'Method',
    ];
    const sourceRows = options.barangays ?? snapshot.barangays;
    const mapped = sourceRows.map((row) => {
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
            priority: row.priority ? 'Yes' : 'No',
            p90: row.p90_lst,
            residents: row.population,
            reference: row.tree_cover_pct,
        };
    });
    const ordered =
        options.barangays != null
            ? mapped
            : mapped.sort((a, b) => {
                  if (a.change == null && b.change == null) {
                      return a.name.localeCompare(b.name, undefined, {
                          numeric: true,
                      });
                  }
                  if (a.change == null) return 1;
                  if (b.change == null) return -1;
                  return (
                      a.change - b.change ||
                      a.name.localeCompare(b.name, undefined, { numeric: true })
                  );
              });
    const rows = ordered.map((row) => [
        city,
        row.name,
        row.psgc,
        baseYear,
        row.base != null ? row.base.toFixed(1) : '',
        compareYear,
        row.compare != null ? row.compare.toFixed(1) : '',
        row.change != null ? row.change.toFixed(1) : '',
        row.priority,
        row.p90 != null ? row.p90.toFixed(1) : '',
        row.residents != null ? String(row.residents) : '',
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

/** Distinct from both zero change and the lowest cover stop, and hatched on the map. */
const MISSING_FILLS: Record<ResolvedTheme, string> = {
    dark: '#4a4f5c',
    light: '#c2c7d0',
};

export function canopyMissingFill(theme: ResolvedTheme): string {
    return MISSING_FILLS[theme];
}

export function canopyCoverFill(
    value: number | null,
    domainMax: number,
    theme: ResolvedTheme,
): string {
    if (value == null) return MISSING_FILLS[theme];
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
    if (value == null || !Number.isFinite(value)) return MISSING_FILLS[theme];
    const t = Math.max(-1, Math.min(1, value / Math.max(bound, 0.1)));
    if (t < 0) return mixHexColors(colors.neutral, colors.loss, Math.abs(t));
    if (t > 0) return mixHexColors(colors.neutral, colors.gain, t);
    return colors.neutral;
}

export interface CanopyChangeScale {
    /** Symmetric color bound in percentage points. */
    bound: number;
    /** 95th percentile of absolute change, before rounding up to the legend bound. */
    p95: number | null;
    /** Number of barangays whose |change| exceeds the color bound. */
    clippedCount: number;
    min: number | null;
    max: number | null;
}

/**
 * Robust color domain for the change choropleth. A 95th-percentile symmetric
 * bound keeps one extreme barangay from flattening the rest of the city; the
 * map clips to the bound and reports how many barangays sit beyond it.
 */
export function canopyChangeScale(
    rows: SnapshotBarangay[],
    baseYear: number,
    compareYear: number,
): CanopyChangeScale {
    const changes: number[] = [];
    for (const row of rows) {
        const base = getCanopyValue(row, baseYear);
        const compare = getCanopyValue(row, compareYear);
        if (base == null || compare == null) continue;
        changes.push(Math.round((compare - base) * 10) / 10);
    }
    if (!changes.length) {
        return { bound: 2, p95: null, clippedCount: 0, min: null, max: null };
    }
    const sortedAbs = changes.map((value) => Math.abs(value)).sort((a, b) => a - b);
    const rank = Math.min(
        sortedAbs.length - 1,
        Math.ceil(sortedAbs.length * 0.95) - 1,
    );
    const p95 = sortedAbs[Math.max(0, rank)];
    const bound = Math.max(2, Math.ceil((p95 + 0.2) / 2) * 2);
    return {
        bound,
        p95,
        clippedCount: changes.filter((value) => Math.abs(value) > bound).length,
        min: Math.min(...changes),
        max: Math.max(...changes),
    };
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
