import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CITY_NAMES } from '../src/contexts/CityContext';
import { buildNcrOverview, decodeAtlasOverview } from '../src/services/ncrAtlas';
import type { HotspotSnapshot } from '../src/types';
import { isSustainedJank } from '../src/utils/perfTier';

const ROW_FIELDS = [
    'psgc',
    'name',
    'p90_lst',
    'severity',
    'tree_cover_pct',
    'built_pct',
    'sample_confidence',
    'priority',
    'driver',
    'area',
    'population',
] as const;

/** Real bundled snapshots, keyed by city name. */
function bundledSnapshots(): Map<string, HotspotSnapshot> {
    const snapshots = new Map<string, HotspotSnapshot>();
    for (const dir of ['hotspots_ncr', 'hotspots_oriental_mindoro']) {
        const path = resolve(process.cwd(), 'public/data', dir);
        for (const file of readdirSync(path)) {
            if (!file.endsWith('.json')) continue;
            const snapshot = JSON.parse(
                readFileSync(resolve(path, file), 'utf8'),
            ) as HotspotSnapshot;
            if (snapshot.meta?.city) snapshots.set(snapshot.meta.city, snapshot);
        }
    }
    return snapshots;
}

function compactPayload(snapshots: Map<string, HotspotSnapshot>) {
    return {
        format: 'atlas-overview-v1',
        row_fields: [...ROW_FIELDS] as string[],
        cities: CITY_NAMES.map((city) => {
            const snapshot = snapshots.get(city)!;
            return {
                city: city as string,
                meta: {
                    period_start: snapshot.meta.period_start,
                    period_end: snapshot.meta.period_end,
                    snapshot_hash: snapshot.meta.snapshot_hash,
                },
                summary: snapshot.summary,
                rows: snapshot.barangays.map((row) =>
                    ROW_FIELDS.map((field) => row[field] ?? null),
                ),
            };
        }),
    };
}

describe('compact atlas overview', () => {
    const snapshots = bundledSnapshots();

    it('draws exactly the same overview as the full snapshots', () => {
        const entries = decodeAtlasOverview(
            JSON.parse(JSON.stringify(compactPayload(snapshots))),
        );
        expect(entries).not.toBeNull();
        expect(buildNcrOverview(entries!)).toEqual(
            buildNcrOverview(
                CITY_NAMES.map((city) => ({ city, snapshot: snapshots.get(city)! })),
            ),
        );
    });

    it('rejects payloads it cannot fully trust, so full snapshots load instead', () => {
        const missingCity = compactPayload(snapshots);
        missingCity.cities.pop();
        const reordered = compactPayload(snapshots);
        reordered.row_fields.reverse();

        expect(decodeAtlasOverview(null)).toBeNull();
        expect(decodeAtlasOverview([])).toBeNull();
        expect(decodeAtlasOverview({ format: 'atlas-overview-v2' })).toBeNull();
        expect(decodeAtlasOverview(missingCity)).toBeNull();
        expect(decodeAtlasOverview(reordered)).toBeNull();
    });
});

describe('single-city boundary loading', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.resetModules();
    });

    it('requests only the region the city belongs to', async () => {
        const urls: string[] = [];
        vi.stubGlobal('fetch', (url: string) => {
            urls.push(url);
            return Promise.resolve(
                new Response(JSON.stringify({ type: 'FeatureCollection', features: [] })),
            );
        });
        const { loadBarangayBoundaries } = await import(
            '../src/components/map/barangayBorders'
        );
        await loadBarangayBoundaries('Calapan City');
        expect(urls).toEqual(['/geo/barangays-oriental-mindoro.geojson']);
    });
});

describe('rendering tier measurement', () => {
    it('demotes sustained slow frames but not one long task', () => {
        expect(isSustainedJank(Array(40).fill(45))).toBe(true);
        expect(isSustainedJank([...Array(39).fill(16.7), 900])).toBe(false);
        expect(isSustainedJank(Array(10).fill(45))).toBe(false);
    });
});

describe('asset caching rules', () => {
    const config = JSON.parse(
        readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8'),
    ) as {
        rewrites: Array<{ source: string; destination: string }>;
        headers: Array<{ source: string; headers: Array<{ value: string }> }>;
    };
    const cacheFor = (path: string) =>
        config.headers.find(({ source }) => new RegExp(`^${source}$`).test(path))
            ?.headers[0].value;

    it('caches hashed bundles forever and nothing unhashed', () => {
        expect(cacheFor('/assets/index-FjJv4jyo.js')).toContain('immutable');
        expect(cacheFor('/assets/index-a_b-C1d2.css')).toContain('immutable');
        expect(cacheFor('/assets/maplibre-gl-worker.mjs')).toBeUndefined();
        expect(cacheFor('/assets/images/logo.svg')).not.toContain('immutable');
        expect(cacheFor('/data/hotspots_ncr/manila.json')).not.toContain('immutable');
        expect(cacheFor('/dashboard')).toBeUndefined();
    });

    it('never answers a missing bundle with the app HTML', () => {
        const [spa] = config.rewrites;
        const matches = (path: string) => new RegExp(`^${spa.source}$`).test(path);
        expect(matches('/assets/old-chunk1.js')).toBe(false);
        expect(matches('/dashboard')).toBe(true);
        expect(matches('/reports/new')).toBe(true);
    });
});
