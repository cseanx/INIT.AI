import type { FeatureCollection, Geometry } from 'geojson';
import {
    PILOT_REGION_ORDER,
    regionForCity,
    type PilotRegionId,
} from '../../contexts/CityContext';

export interface BarangayBoundaryProperties {
    adm4_psgc: number | string;
    adm4_en: string;
    city?: string;
    [key: string]: unknown;
}

export type BarangayBoundaries = FeatureCollection<
    Geometry,
    BarangayBoundaryProperties
>;

export interface BorderFeatureProperties extends BarangayBoundaryProperties {
    selected: boolean;
}

export type BorderFeatureCollection = FeatureCollection<
    Geometry,
    BorderFeatureProperties
>;

let allBoundariesPromise: Promise<BarangayBoundaries> | null = null;
const regionBoundaryPromises = new Map<PilotRegionId, Promise<BarangayBoundaries>>();
const cityBoundaryPromises = new Map<string, Promise<BarangayBoundaries>>();

const BOUNDARY_FILES: Record<PilotRegionId, string> = {
    ncr: '/geo/barangays-ncr.geojson',
    'oriental-mindoro': '/geo/barangays-oriental-mindoro.geojson',
};

async function fetchBoundaries(url: string): Promise<BarangayBoundaries> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Unable to load barangay boundaries (${response.status})`);
    }
    const data = (await response.json()) as BarangayBoundaries;
    if (
        !data ||
        data.type !== 'FeatureCollection' ||
        !Array.isArray(data.features)
    ) {
        throw new Error('Barangay boundaries were not a FeatureCollection');
    }
    return data;
}

/** One region's boundaries, so a single-city page never loads the other. */
function loadRegionBoundaries(region: PilotRegionId): Promise<BarangayBoundaries> {
    const existing = regionBoundaryPromises.get(region);
    if (existing) return existing;
    const promise = fetchBoundaries(BOUNDARY_FILES[region]);
    regionBoundaryPromises.set(region, promise);
    promise.catch(() => {
        regionBoundaryPromises.delete(region);
    });
    return promise;
}

/** Full pilot boundary collection (NCR + Oriental Mindoro), cached for the
 *  atlas overview and city/municipality slices. */
export function loadAllPilotBoundaries(): Promise<BarangayBoundaries> {
    if (!allBoundariesPromise) {
        allBoundariesPromise = Promise.all(
            PILOT_REGION_ORDER.map(loadRegionBoundaries),
        ).then((collections) => ({
            type: 'FeatureCollection',
            features: collections.flatMap((collection) => collection.features),
        }));
        allBoundariesPromise.catch(() => {
            allBoundariesPromise = null;
        });
    }
    return allBoundariesPromise;
}

/** Compatibility alias for callers using the former NCR-only loader. */
export const loadAllNcrBoundaries = loadAllPilotBoundaries;

/** Slice the cached pilot boundaries down to one city or municipality. */
export function barangayBoundariesForCity(
    all: BarangayBoundaries,
    city: string,
): BarangayBoundaries {
    return {
        type: 'FeatureCollection',
        features: all.features.filter(
            (feature) => (feature.properties.city ?? 'Quezon City') === city,
        ),
    };
}

/** Load PSA/NAMRIA boundaries for one pilot LGU (cached per area). */
export function loadBarangayBoundaries(city: string): Promise<BarangayBoundaries> {
    const existing = cityBoundaryPromises.get(city);
    if (existing) return existing;
    const promise = loadRegionBoundaries(regionForCity(city) ?? 'ncr').then((all) =>
        barangayBoundariesForCity(all, city),
    );
    cityBoundaryPromises.set(city, promise);
    promise.catch(() => {
        cityBoundaryPromises.delete(city);
    });
    return promise;
}

/** Give every boundary feature a stable id and a selected flag. */
export function borderFeatureCollection(
    boundaries: BarangayBoundaries | null,
    selectedName: string | null,
): BorderFeatureCollection {
    if (!boundaries) {
        return { type: 'FeatureCollection', features: [] };
    }

    return {
        type: 'FeatureCollection',
        features: boundaries.features.map((feature) => {
            const properties = feature.properties;
            const id = String(properties.adm4_psgc ?? properties.adm4_en ?? '');
            return {
                ...feature,
                id,
                properties: {
                    ...properties,
                    selected: properties.adm4_en === selectedName,
                },
            };
        }),
    };
}

/** Ray-casting point-in-ring test in lng/lat space. */
function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        const intersects =
            yi > lat !== yj > lat &&
            lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
        if (intersects) inside = !inside;
    }
    return inside;
}

function pointInGeometry(
    lng: number,
    lat: number,
    geometry: Geometry,
): boolean {
    const coordinates = (geometry as { coordinates?: unknown }).coordinates;
    if (!coordinates) return false;

    if (geometry.type === 'Polygon') {
        const rings = coordinates as number[][][];
        return (
            pointInRing(lng, lat, rings[0]) &&
            !rings.slice(1).some((hole) => pointInRing(lng, lat, hole))
        );
    }

    if (geometry.type === 'MultiPolygon') {
        const polygons = coordinates as number[][][][];
        return polygons.some(
            (rings) =>
                pointInRing(lng, lat, rings[0]) &&
                !rings.slice(1).some((hole) => pointInRing(lng, lat, hole)),
        );
    }

    return false;
}

/** Find the barangay polygon containing a map coordinate. */
export function barangayAt(
    boundaries: BarangayBoundaries | null,
    lng: number,
    lat: number,
): BarangayBoundaries['features'][number] | null {
    if (!boundaries) return null;
    for (const feature of boundaries.features) {
        if (pointInGeometry(lng, lat, feature.geometry)) {
            return feature;
        }
    }
    return null;
}
