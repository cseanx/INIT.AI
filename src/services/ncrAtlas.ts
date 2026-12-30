import { CITY_NAMES, type CityName } from '../contexts/CityContext';
import type { HotspotSnapshot, HotspotSummary, Severity } from '../types';
import { api, hotspotSlug } from './api';

/* ==========================
   PILOT ATLAS DATA
   The Heat Map workspace needs one overview across all supported LGUs.
   Snapshots stay per-LGU on the API, so the client composes them once,
   preserves each LGU's own severity thresholds, and caches the result.
========================== */

export type AtlasLayer = 'surface' | 'lst-pass' | 'hotspots' | 'canopy';

export const ATLAS_LAYERS: readonly AtlasLayer[] = [
    'surface',
    'lst-pass',
    'hotspots',
    'canopy',
];

export const DEFAULT_ATLAS_LAYER: AtlasLayer = 'surface';

export function parseAtlasLayer(value: string | null | undefined): AtlasLayer {
    return ATLAS_LAYERS.includes(value as AtlasLayer)
        ? (value as AtlasLayer)
        : DEFAULT_ATLAS_LAYER;
}

export interface AtlasCitySummary {
    name: CityName;
    slug: string;
    summary: HotspotSummary;
    periodStart: string;
    periodEnd: string;
    snapshotHash: string | null;
}

/** Normalized barangay row for cross-city search and hotspot dots. */
export interface AtlasBarangayIndex {
    city: CityName;
    slug: string;
    psgc: string;
    name: string;
    p90: number | null;
    severity: Severity | null;
    treeCoverPct: number;
    builtPct: number;
    confidence: 'low' | 'medium' | 'high';
    priority: boolean;
    driver: string;
    area: number;
}

export interface AtlasCoverageGap {
    name: CityName;
    slug: string;
    noData: number;
    total: number;
}

export interface NcrOverviewTotals {
    totalHotspots: number;
    totalBarangays: number;
    totalWithData: number;
    avgP90: number;
    avgCanopy: number;
    avgBuilt: number;
    severityCounts: {
        critical: number;
        high: number;
        moderate: number;
        low: number;
    };
    gaps: AtlasCoverageGap[];
}

export interface NcrOverview {
    cities: AtlasCitySummary[];
    barangays: AtlasBarangayIndex[];
    totals: NcrOverviewTotals;
    domains: {
        lst: [number, number];
        canopy: [number, number];
    };
    period: { start: string; end: string };
    /** False when city snapshots came from different 8-day windows. */
    periodsUniform: boolean;
}

function minMax(values: number[], fallback: [number, number]): [number, number] {
    const finite = values.filter((value) => Number.isFinite(value));
    if (!finite.length) return fallback;
    return [Math.min(...finite), Math.max(...finite)];
}

/**
 * Compose per-city snapshots into one NCR overview without pooling severity:
 * severity counts stay the sum of each city's own quantile classes.
 */
export function buildNcrOverview(
    entries: Array<{ city: CityName; snapshot: HotspotSnapshot }>,
): NcrOverview {
    const cities: AtlasCitySummary[] = [];
    const barangays: AtlasBarangayIndex[] = [];
    const severityCounts = { critical: 0, high: 0, moderate: 0, low: 0 };
    const gaps: AtlasCoverageGap[] = [];
    const periods = new Set<string>();

    let totalHotspots = 0;
    let totalBarangays = 0;
    let totalWithData = 0;
    let sumP90 = 0;
    let sumCanopy = 0;
    let sumBuilt = 0;
    let periodStart = '';
    let periodEnd = '';

    for (const { city, snapshot } of entries) {
        const slug = hotspotSlug(city);
        const meta = snapshot.meta;
        const summary = snapshot.summary;
        const start = meta.period_start;
        const end = meta.period_end;
        if (!periodStart || start < periodStart) periodStart = start;
        if (!periodEnd || end > periodEnd) periodEnd = end;
        periods.add(`${start}|${end}`);

        cities.push({
            name: city,
            slug,
            summary,
            periodStart: start,
            periodEnd: end,
            snapshotHash: meta.snapshot_hash ?? null,
        });

        totalHotspots += Number(summary.hotspot_count ?? 0);
        totalBarangays += Number(summary.barangay_count ?? 0);
        totalWithData += Number(summary.with_data_count ?? 0);
        sumP90 += Number(summary.mean_p90_c ?? 0);
        sumCanopy += Number(summary.canopy_mean_pct ?? 0);
        sumBuilt += Number(summary.built_mean_pct ?? 0);

        const counts = summary.severity_counts;
        if (counts) {
            severityCounts.critical += Number(counts.critical ?? 0);
            severityCounts.high += Number(counts.high ?? 0);
            severityCounts.moderate += Number(counts.moderate ?? 0);
            severityCounts.low += Number(counts.low ?? 0);
        }

        const noData = Math.max(
            0,
            Number(summary.barangay_count ?? 0) - Number(summary.with_data_count ?? 0),
        );
        if (noData > 0) {
            gaps.push({
                name: city,
                slug,
                noData,
                total: Number(summary.barangay_count ?? 0),
            });
        }

        for (const row of snapshot.barangays ?? []) {
            barangays.push({
                city,
                slug,
                psgc: String(row.psgc),
                name: row.name,
                p90: row.p90_lst,
                severity: row.severity,
                treeCoverPct: Number(row.tree_cover_pct ?? 0),
                builtPct: Number(row.built_pct ?? 0),
                confidence: row.sample_confidence ?? 'low',
                priority: Boolean(row.priority),
                driver: row.driver ?? '',
                area: Number(row.area ?? 0),
            });
        }
    }

    const cityCount = Math.max(1, entries.length);
    gaps.sort((a, b) => b.noData - a.noData || a.name.localeCompare(b.name));

    return {
        cities,
        barangays,
        totals: {
            totalHotspots,
            totalBarangays,
            totalWithData,
            avgP90: sumP90 / cityCount,
            avgCanopy: sumCanopy / cityCount,
            avgBuilt: sumBuilt / cityCount,
            severityCounts,
            gaps,
        },
        domains: {
            lst: minMax(
                entries.map(({ snapshot }) => Number(snapshot.summary.mean_p90_c)),
                [0, 1],
            ),
            canopy: minMax(
                entries.map(({ snapshot }) => Number(snapshot.summary.canopy_mean_pct)),
                [0, 1],
            ),
        },
        period: { start: periodStart, end: periodEnd },
        periodsUniform: periods.size <= 1,
    };
}

const CITY_BY_SLUG = new Map<string, CityName>(
    CITY_NAMES.map((city) => [hotspotSlug(city), city]),
);

export function citySlugFor(city: CityName): string {
    return hotspotSlug(city);
}

export function cityNameFromSlug(slug: string | null | undefined): CityName | null {
    if (!slug) return null;
    return CITY_BY_SLUG.get(slug) ?? null;
}

const snapshotPromises = new Map<CityName, Promise<HotspotSnapshot>>();
let overviewPromise: Promise<NcrOverview> | null = null;

/** Cached city snapshot loader shared by the overview and city inspector. */
export function loadAtlasSnapshot(city: CityName): Promise<HotspotSnapshot> {
    const existing = snapshotPromises.get(city);
    if (existing) return existing;
    const promise = api.getHotspotSnapshot(city);
    snapshotPromises.set(city, promise);
    promise.catch(() => {
        if (snapshotPromises.get(city) === promise) snapshotPromises.delete(city);
    });
    return promise;
}

/** Load all supported LGU snapshots once and compose the pilot overview. */
export function loadNcrOverview(): Promise<NcrOverview> {
    if (overviewPromise) return overviewPromise;
    const promise = Promise.all(
        CITY_NAMES.map(async (city) => ({
            city,
            snapshot: await loadAtlasSnapshot(city),
        })),
    ).then(buildNcrOverview);
    overviewPromise = promise;
    promise.catch(() => {
        if (overviewPromise === promise) overviewPromise = null;
    });
    return promise;
}
