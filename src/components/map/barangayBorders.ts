import type { FeatureCollection, Geometry } from 'geojson';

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
const cityBoundaryPromises = new Map<string, Promise<BarangayBoundaries>>();

/** Full NCR boundary collection, cached for the atlas overview and city slices. */
export function loadAllNcrBoundaries(): Promise<BarangayBoundaries> {
    if (!allBoundariesPromise) {
        allBoundariesPromise = fetch('/geo/barangays-ncr.geojson').then(
            async (response) => {
                if (!response.ok) {
                    throw new Error(
                        `Unable to load barangay boundaries (${response.status})`,
                    );
                }
                return (await response.json()) as BarangayBoundaries;
            },
        );
        allBoundariesPromise.catch(() => {
            allBoundariesPromise = null;
        });
    }
    return allBoundariesPromise;
}

/** Slice the cached NCR boundaries down to one city. */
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

/** Load PSA/NAMRIA boundaries for one NCR city (cached per city). */
export function loadBarangayBoundaries(city: string): Promise<BarangayBoundaries> {
    const existing = cityBoundaryPromises.get(city);
    if (existing) return existing;
    const promise = loadAllNcrBoundaries().then((all) =>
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
