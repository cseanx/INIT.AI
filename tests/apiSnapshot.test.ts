import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/services/api';
import type { HotspotSnapshot } from '../src/types';

function snapshot(hash: string, city = 'Quezon City'): HotspotSnapshot {
    return {
        meta: {
            city,
            period_start: '2026-12-03',
            period_end: '2026-12-10',
            generated_at: '2026-12-20T12:39:14+00:00',
            source: 'NASA MODIS Aqua MYD11A2',
            canopy_source: 'ESA WorldCover 2021',
            boundary_source: 'PSA/NAMRIA',
            method_version: 'ncr-8day-v1',
            valid_pixel_min_pct: 30,
            total_barangays: 1,
            hotspot_count: 0,
            no_data_count: 1,
            below_threshold_count: 0,
            snapshot_hash: hash,
        },
        summary: {
            summary_version: 'ncr-summary-v1',
            barangay_count: 1,
            with_data_count: 0,
            no_data_count: 1,
            hotspot_count: 0,
            mean_lst_c: 0,
            mean_p90_c: 0,
            median_p90_c: 0,
            canopy_mean_pct: 0,
            built_mean_pct: 0,
            tree_area_ha: 0,
            severity_counts: { critical: 0, high: 0, moderate: 0, low: 0 },
            land_cover: [],
            thresholds: {},
            previous: null,
            exposure: null,
            exposure_note: 'not available',
        },
        barangays: [],
        items: [],
        recommendations: [],
    };
}

function mockFetch(handler: (url: string) => Response) {
    const fn = vi.fn((input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        return Promise.resolve(handler(url));
    });
    vi.stubGlobal('fetch', fn);
    return fn;
}

function jsonOk(payload: unknown): Response {
    return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    });
}

const PINNED = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('api.getHotspotSnapshot pinned provenance', () => {
    it('passes snapshot_hash and returns the matching pinned snapshot', async () => {
        const fetchMock = mockFetch((url) => {
            if (url.includes('/api/hotspots/latest')) {
                return jsonOk({ ...snapshot(PINNED), meta: { ...snapshot(PINNED).meta, storage: 'database' } });
            }
            return new Response('', { status: 404 });
        });

        const result = await api.getHotspotSnapshot('Quezon City', PINNED);
        expect(result.meta.snapshot_hash).toBe(PINNED);
        expect(result.meta.storage).toBe('database');
        expect(String(fetchMock.mock.calls[0][0])).toContain(
            `snapshot_hash=${PINNED}`,
        );
    });

    it('rejects a newer snapshot from an older deployment instead of substituting it', async () => {
        const fetchMock = mockFetch((url) => {
            if (url.includes('/api/hotspots/latest')) {
                // Old backend ignores snapshot_hash and returns the newest snapshot.
                return jsonOk(snapshot(OTHER));
            }
            // Bundled snapshot is also newer than the pinned hash.
            return jsonOk(snapshot(OTHER));
        });

        await expect(api.getHotspotSnapshot('Quezon City', PINNED)).rejects.toThrow(
            /Pinned snapshot aaaaaaaaaaaa is not available/,
        );
        // Never accepts the mismatched API payload; it checks bundled fallback too.
        expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it('returns the bundled copy only when its snapshot_hash matches the pinned hash', async () => {
        mockFetch((url) => {
            if (url.includes('/api/hotspots/latest')) {
                return new Response('', { status: 404 });
            }
            return jsonOk(snapshot(PINNED));
        });

        const result = await api.getHotspotSnapshot('Quezon City', PINNED);
        expect(result.meta.snapshot_hash).toBe(PINNED);
        expect(result.meta.storage).toBe('bundled');
    });

    it('loads the latest snapshot when no snapshot hash is pinned', async () => {
        const fetchMock = mockFetch(() => jsonOk(snapshot(OTHER)));
        const result = await api.getHotspotSnapshot('Quezon City');
        expect(result.meta.snapshot_hash).toBe(OTHER);
        expect(String(fetchMock.mock.calls[0][0])).not.toContain('snapshot_hash');
    });

    it('deduplicates concurrent and repeated latest-snapshot requests per city', async () => {
        const fetchMock = mockFetch((url) => {
            if (url.includes('/api/hotspots/latest')) {
                return jsonOk(snapshot(OTHER, 'Manila'));
            }
            return new Response('', { status: 404 });
        });
        const [first, second] = await Promise.all([
            api.getHotspotSnapshot('Manila'),
            api.getHotspotSnapshot('Manila'),
        ]);
        const third = await api.getHotspotSnapshot('Manila');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(first).toBe(second);
        expect(third).toBe(first);
        expect(first.meta.city).toBe('Manila');
    });
});
