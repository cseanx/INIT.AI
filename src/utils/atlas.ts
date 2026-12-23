import type { Severity } from '../types';

/* ==========================
   ATLAS PRESENTATION HELPERS
   Shared formatting, severity, search, and color-scale helpers for the
   full-page NCR heat-map workspace. Kept framework-free for unit tests.
========================== */

export type AtlasSeverityKey = Severity | 'low' | 'none';
export type AtlasColorMetric = 'lst' | 'canopy';

export const ATLAS_SEVERITY_LABEL: Record<AtlasSeverityKey, string> = {
    critical: 'Critical hotspot',
    high: 'High hotspot',
    moderate: 'Moderate hotspot',
    low: 'Below hotspot threshold',
    none: 'No satellite reading',
};

export const ATLAS_SEVERITY_SHORT: Record<AtlasSeverityKey, string> = {
    critical: 'Critical',
    high: 'High',
    moderate: 'Moderate',
    low: 'Below threshold',
    none: 'No reading',
};

export const ATLAS_SEVERITY_COLOR: Record<AtlasSeverityKey, string> = {
    critical: '#ff2d55',
    high: '#ff8c42',
    moderate: '#ffd23f',
    low: '#8a94a6',
    none: '#8b8b96',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const ATLAS_PALETTES: Record<AtlasColorMetric, string[]> = {
    lst: ['#20384d', '#3d3550', '#713144', '#b53a42', '#ff603d'],
    canopy: ['#1f2430', '#1e3f3a', '#23624e', '#339769', '#79dd8e'],
};

function hexToRgb(hex: string): [number, number, number] {
    const h = hex.replace('#', '');
    return [
        Number.parseInt(h.slice(0, 2), 16),
        Number.parseInt(h.slice(2, 4), 16),
        Number.parseInt(h.slice(4, 6), 16),
    ];
}

const PALETTE_RGB: Record<AtlasColorMetric, Array<[number, number, number]>> = {
    lst: ATLAS_PALETTES.lst.map(hexToRgb),
    canopy: ATLAS_PALETTES.canopy.map(hexToRgb),
};

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

/** RGB string for a normalized 0–1 position on the atlas scale. */
export function atlasColorAt(metric: AtlasColorMetric, t: number): string {
    const stops = PALETTE_RGB[metric];
    const x = clamp01(t) * (stops.length - 1);
    const index = Math.min(stops.length - 2, Math.floor(x));
    const fraction = x - index;
    const left = stops[index];
    const right = stops[index + 1];
    return `rgb(${Math.round(left[0] + (right[0] - left[0]) * fraction)}, ${Math.round(
        left[1] + (right[1] - left[1]) * fraction,
    )}, ${Math.round(left[2] + (right[2] - left[2]) * fraction)})`;
}

/** RGB string for a value on an absolute metric domain [min, max]. */
export function atlasColorForValue(
    metric: AtlasColorMetric,
    value: number | null | undefined,
    domain: [number, number],
): string {
    if (value == null || !Number.isFinite(value)) return atlasColorAt(metric, 0.5);
    const [min, max] = domain;
    if (!Number.isFinite(min) || !Number.isFinite(max) || max === min) {
        return atlasColorAt(metric, 0.5);
    }
    return atlasColorAt(metric, (value - min) / (max - min));
}

/** CSS gradient string for the compact legend bar. */
export function atlasGradientCss(metric: AtlasColorMetric): string {
    return `linear-gradient(90deg, ${ATLAS_PALETTES[metric].join(', ')})`;
}

export function atlasSeverityKey(
    p90: number | null | undefined,
    severity: Severity | null | undefined,
): AtlasSeverityKey {
    if (p90 == null) return 'none';
    return severity ?? 'low';
}

export interface AtlasThresholds {
    moderate: number | null;
    high: number | null;
    critical: number | null;
}

export function atlasThresholds(
    source: Record<string, number> | null | undefined,
): AtlasThresholds {
    const read = (key: string): number | null => {
        const value = source?.[key];
        return typeof value === 'number' && Number.isFinite(value) ? value : null;
    };
    return {
        moderate: read('moderate_p90_c'),
        high: read('high_p90_c'),
        critical: read('critical_p90_c'),
    };
}

export function formatAtlasInt(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return Math.round(value).toLocaleString('en-US');
}

/** One-decimal display with trailing ".0" trimmed. */
export function formatAtlasNumber(value: number | null | undefined, digits = 1): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return value
        .toFixed(digits)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '');
}

export function formatAtlasTemp(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return `${value.toFixed(1)} °C`;
}

export function formatAtlasPct(value: number | null | undefined, digits = 1): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return `${formatAtlasNumber(value, digits)}%`;
}

interface IsoParts {
    y: number;
    m: number;
    d: number;
}

function parseIsoDate(value: string | null | undefined): IsoParts | null {
    if (!value) return null;
    const parts = value.split('-').map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null;
    return { y: parts[0], m: parts[1], d: parts[2] };
}

/** Human-readable snapshot period, e.g. "3–10 Dec 2026". */
export function formatAtlasPeriod(
    start: string | null | undefined,
    end: string | null | undefined,
): string {
    const a = parseIsoDate(start);
    const b = parseIsoDate(end);
    if (!a || !b || a.m < 1 || a.m > 12 || b.m < 1 || b.m > 12) return 'Period unavailable';
    if (a.y === b.y && a.m === b.m) return `${a.d}–${b.d} ${MONTHS[a.m - 1]} ${a.y}`;
    if (a.y === b.y) {
        return `${a.d} ${MONTHS[a.m - 1]} – ${b.d} ${MONTHS[b.m - 1]} ${a.y}`;
    }
    return `${a.d} ${MONTHS[a.m - 1]} ${a.y} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
}

/** Short day + month label for timeline ticks, e.g. "03 Dec". */
export function formatAtlasDayMonth(value: string | null | undefined): string {
    const parsed = parseIsoDate(value);
    if (!parsed || parsed.m < 1 || parsed.m > 12) return '—';
    return `${String(parsed.d).padStart(2, '0')} ${MONTHS[parsed.m - 1]}`;
}

/** Lowercase, diacritic-insensitive search normalization. */
export function normalizeAtlasText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

/* ---------- Recently viewed LGUs (local-only convenience) ---------- */

const RECENTS_KEY = 'initai_atlas_recents_v1';

export function loadAtlasRecents(): string[] {
    try {
        const raw = window.localStorage.getItem(RECENTS_KEY);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((item): item is string => typeof item === 'string').slice(0, 3);
    } catch {
        return [];
    }
}

export function rememberAtlasRecent(slug: string): void {
    if (!slug) return;
    const next = [slug, ...loadAtlasRecents().filter((item) => item !== slug)].slice(0, 3);
    try {
        window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
        /* storage unavailable — recents remain optional */
    }
}
