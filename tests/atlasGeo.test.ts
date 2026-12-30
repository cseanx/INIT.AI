import { describe, expect, it } from 'vitest';
import {
    buildBarangayCenters,
    geometryCenter,
    NCR_BOUNDS,
    ORIENTAL_MINDORO_BOUNDS,
    PILOT_BOUNDS,
} from '../src/components/map/atlasGeo';
import type { BarangayBoundaries } from '../src/components/map/barangayBorders';

describe('atlas geography helpers', () => {
    it('centres the largest polygon of a multi-part boundary', () => {
        const center = geometryCenter({
            type: 'MultiPolygon',
            coordinates: [
                [
                    [
                        [120, 14],
                        [120.2, 14],
                        [120.2, 14.2],
                        [120, 14.2],
                        [120, 14],
                    ],
                ],
                [
                    [
                        [121, 15],
                        [121.1, 15],
                        [121.1, 15.1],
                        [121, 15.1],
                        [121, 15],
                    ],
                ],
            ],
        });
        expect(center?.[0]).toBeCloseTo(120.1);
        expect(center?.[1]).toBeCloseTo(14.1);
    });

    it('indexes barangay centres by PSGC with an optional city filter', () => {
        const boundaries: BarangayBoundaries = {
            type: 'FeatureCollection',
            features: [
                {
                    type: 'Feature',
                    geometry: {
                        type: 'Polygon',
                        coordinates: [
                            [
                                [121.0, 14.6],
                                [121.1, 14.6],
                                [121.1, 14.7],
                                [121.0, 14.7],
                                [121.0, 14.6],
                            ],
                        ],
                    },
                    properties: {
                        adm4_psgc: 1381300001,
                        adm4_en: 'Aurora',
                        city: 'Quezon City',
                    },
                },
                {
                    type: 'Feature',
                    geometry: {
                        type: 'Polygon',
                        coordinates: [
                            [
                                [120.9, 14.5],
                                [121.0, 14.5],
                                [121.0, 14.6],
                                [120.9, 14.6],
                                [120.9, 14.5],
                            ],
                        ],
                    },
                    properties: {
                        adm4_psgc: 1380600001,
                        adm4_en: 'Barangay 1',
                        city: 'Manila',
                    },
                },
            ],
        };

        const all = buildBarangayCenters(boundaries);
        expect(all.get('1381300001')?.[0]).toBeCloseTo(121.05);
        expect(all.get('1380600001')?.[1]).toBeCloseTo(14.55);
        expect(buildBarangayCenters(boundaries, 'Manila').size).toBe(1);
    });

    it('derives NCR bounds from all 17 city configurations', () => {
        expect(NCR_BOUNDS[0][0]).toBeLessThan(NCR_BOUNDS[1][0]);
        expect(NCR_BOUNDS[0][1]).toBeLessThan(NCR_BOUNDS[1][1]);
    });

    it('derives Oriental Mindoro and combined pilot bounds', () => {
        expect(ORIENTAL_MINDORO_BOUNDS[0][0]).toBeLessThan(120.9);
        expect(ORIENTAL_MINDORO_BOUNDS[0][1]).toBeLessThan(12.4);
        expect(ORIENTAL_MINDORO_BOUNDS[1][0]).toBeGreaterThan(121.4);
        expect(ORIENTAL_MINDORO_BOUNDS[1][1]).toBeGreaterThan(13.4);
        expect(PILOT_BOUNDS[0][1]).toBeLessThanOrEqual(ORIENTAL_MINDORO_BOUNDS[0][1]);
        expect(PILOT_BOUNDS[1][1]).toBeGreaterThanOrEqual(NCR_BOUNDS[1][1]);
    });
});
