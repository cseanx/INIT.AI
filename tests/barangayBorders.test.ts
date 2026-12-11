import { describe, expect, it } from 'vitest';
import {
    barangayAt,
    borderFeatureCollection,
    type BarangayBoundaries,
} from '../src/components/map/barangayBorders';

const boundaries: BarangayBoundaries = {
    type: 'FeatureCollection',
    features: [
        {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [121.0, 14.6] },
            properties: { adm4_psgc: 1381300001, adm4_en: 'Aurora' },
        },
        {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [121.1, 14.7] },
            properties: { adm4_psgc: 1381300002, adm4_en: 'Bagumbayan' },
        },
    ],
};

const square: BarangayBoundaries = {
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
            properties: { adm4_psgc: 1381300001, adm4_en: 'Aurora' },
        },
    ],
};

describe('barangay border features', () => {
    it('gives every polygon a stable id and one selected feature', () => {
        const collection = borderFeatureCollection(boundaries, 'Aurora');

        expect(collection.features.map((feature) => feature.id)).toEqual([
            '1381300001',
            '1381300002',
        ]);
        expect(collection.features[0].properties.selected).toBe(true);
        expect(collection.features[1].properties.selected).toBe(false);
    });

    it('returns an empty collection when boundaries are unavailable', () => {
        expect(borderFeatureCollection(null, 'Aurora').features).toEqual([]);
    });

    it('finds the barangay polygon containing a coordinate', () => {
        expect(
            barangayAt(square, 121.05, 14.65)?.properties.adm4_en,
        ).toBe('Aurora');
        expect(barangayAt(square, 121.2, 14.65)).toBeNull();
    });
});

