import type { FeatureCollection, Geometry } from 'geojson';
import {
    CITY_CONFIG,
    CITY_NAMES,
    citiesForRegion,
    type CityName,
    type PilotRegionId,
} from '../../contexts/CityContext';
import type { BarangayBoundaries } from './barangayBorders';

/* ==========================
   PILOT ATLAS GEOGRAPHY
   The Heat Map workspace needs LGU polygons for the overview and barangay
   representative points for cross-city hotspot dots.
========================== */

export interface NcrCityProperties {
    slug: string;
    name: string;
    adm3_psgc?: string | number;
    adm3_en?: string;
    [key: string]: unknown;
}

export type NcrCityBoundaries = FeatureCollection<Geometry, NcrCityProperties>;

const CITY_BOUNDARY_FILES = [
    '/geo/ncr-cities.geojson',
    '/geo/oriental-mindoro-cities.geojson',
] as const;

let cityBoundariesPromise: Promise<NcrCityBoundaries> | null = null;

/** Cached pilot LGU polygons (PSA/NAMRIA, PSGC 3Q 2026). */
export function loadPilotCityBoundaries(): Promise<NcrCityBoundaries> {
    if (cityBoundariesPromise) return cityBoundariesPromise;
    const request = Promise.all(
        CITY_BOUNDARY_FILES.map(async (url) => {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(
                    `Unable to load LGU boundaries (${response.status})`,
                );
            }
            const data: unknown = await response.json();
            const collection = data as Partial<NcrCityBoundaries> | null;
            if (
                !collection ||
                collection.type !== 'FeatureCollection' ||
                !Array.isArray(collection.features)
            ) {
                throw new Error(
                    'LGU boundaries were not a FeatureCollection',
                );
            }
            return collection as NcrCityBoundaries;
        }),
    ).then((collections) => ({
        type: 'FeatureCollection' as const,
        features: collections.flatMap((collection) => collection.features),
    }));
    cityBoundariesPromise = request;
    request.catch(() => {
        if (cityBoundariesPromise === request) cityBoundariesPromise = null;
    });
    return request;
}

/** Compatibility alias for callers using the former NCR-only loader. */
export const loadNcrCityBoundaries = loadPilotCityBoundaries;

function computeBounds(cities: CityName[]): [[number, number], [number, number]] {
    let west = Number.POSITIVE_INFINITY;
    let south = Number.POSITIVE_INFINITY;
    let east = Number.NEGATIVE_INFINITY;
    let north = Number.NEGATIVE_INFINITY;
    for (const city of cities) {
        const [[cityWest, citySouth], [cityEast, cityNorth]] = CITY_CONFIG[city].bounds;
        west = Math.min(west, cityWest);
        south = Math.min(south, citySouth);
        east = Math.max(east, cityEast);
        north = Math.max(north, cityNorth);
    }
    return [
        [west, south],
        [east, north],
    ];
}

/** Union of the 17 NCR LGU bounds, retained for existing callers/tests. */
export const NCR_BOUNDS = computeBounds(citiesForRegion('ncr'));

/** Union of the 15 Oriental Mindoro LGU bounds. */
export const ORIENTAL_MINDORO_BOUNDS = computeBounds(
    citiesForRegion('oriental-mindoro'),
);

/** Union of every supported pilot LGU, used for the overview camera fit. */
export const PILOT_BOUNDS = computeBounds(CITY_NAMES);

export function regionBounds(region: PilotRegionId): [[number, number], [number, number]] {
    return region === 'ncr' ? NCR_BOUNDS : ORIENTAL_MINDORO_BOUNDS;
}

/** Higher-priority LGU labels are placed first when preventing collisions. */
export const CITY_LABEL_PRIORITY: CityName[] = [
    'Quezon City',
    'Manila',
    'Caloocan',
    'Pasig',
    'Taguig',
    'Parañaque',
    'Valenzuela',
    'Las Piñas',
    'Muntinlupa',
    'Marikina',
    'Malabon',
    'Navotas',
    'Mandaluyong',
    'Pasay',
    'Makati',
    'San Juan',
    'Pateros',
    'Calapan City',
    'Naujan',
    'Pinamalayan',
    'Puerto Galera',
    'Bongabong',
    'Roxas',
    'Mansalay',
    'Bansud',
    'Bulalacao',
    'Victoria',
    'Socorro',
    'Pola',
    'Gloria',
    'Baco',
    'San Teodoro',
];

function collectPolygons(geometry: Geometry): number[][][][] {
    if (geometry.type === 'Polygon') return [geometry.coordinates];
    if (geometry.type === 'MultiPolygon') return geometry.coordinates;
    return [];
}

/**
 * Representative point for a barangay polygon: centre of the largest polygon's
 * bounding box. This is a stable dot-anchor, not a population centroid.
 */
export function geometryCenter(geometry: Geometry): [number, number] | null {
    let bestArea = -1;
    let bestCenter: [number, number] | null = null;
    for (const polygon of collectPolygons(geometry)) {
        const outer = polygon[0];
        if (!Array.isArray(outer) || !outer.length) continue;
        let west = Number.POSITIVE_INFINITY;
        let south = Number.POSITIVE_INFINITY;
        let east = Number.NEGATIVE_INFINITY;
        let north = Number.NEGATIVE_INFINITY;
        for (const coordinate of outer) {
            if (!Array.isArray(coordinate) || coordinate.length < 2) continue;
            const lng = Number(coordinate[0]);
            const lat = Number(coordinate[1]);
            if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
            west = Math.min(west, lng);
            east = Math.max(east, lng);
            south = Math.min(south, lat);
            north = Math.max(north, lat);
        }
        const area = (east - west) * (north - south);
        if (Number.isFinite(area) && area > bestArea) {
            bestArea = area;
            bestCenter = [(west + east) / 2, (south + north) / 2];
        }
    }
    return bestCenter;
}

/** Map of barangay PSGC → [lng, lat] representative point. */
export function buildBarangayCenters(
    boundaries: BarangayBoundaries | null | undefined,
    cityFilter?: CityName | null,
): Map<string, [number, number]> {
    const centers = new Map<string, [number, number]>();
    if (!boundaries) return centers;
    for (const feature of boundaries.features) {
        if (
            cityFilter &&
            (feature.properties.city ?? 'Quezon City') !== cityFilter
        ) {
            continue;
        }
        const key = String(feature.properties.adm4_psgc ?? '');
        if (!key) continue;
        const center = geometryCenter(feature.geometry);
        if (center) centers.set(key, center);
    }
    return centers;
}
