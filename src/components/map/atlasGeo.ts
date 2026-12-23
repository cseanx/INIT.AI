import type { FeatureCollection, Geometry } from 'geojson';
import { CITY_CONFIG, CITY_NAMES, type CityName } from '../../contexts/CityContext';
import type { BarangayBoundaries } from './barangayBorders';

/* ==========================
   NCR ATLAS GEOGRAPHY
   The Heat Map workspace needs city polygons for the regional overview and
   barangay representative points for cross-city hotspot dots.
========================== */

export interface NcrCityProperties {
    slug: string;
    name: string;
    adm3_psgc?: string | number;
    adm3_en?: string;
    [key: string]: unknown;
}

export type NcrCityBoundaries = FeatureCollection<Geometry, NcrCityProperties>;

let cityBoundariesPromise: Promise<NcrCityBoundaries> | null = null;

/** Cached NCR city/municipality polygons (PSA/NAMRIA, PSGC 3Q 2026). */
export function loadNcrCityBoundaries(): Promise<NcrCityBoundaries> {
    if (cityBoundariesPromise) return cityBoundariesPromise;
    const request = fetch('/geo/ncr-cities.geojson').then(async (response) => {
        if (!response.ok) {
            throw new Error(`Unable to load NCR city boundaries (${response.status})`);
        }
        const data: unknown = await response.json();
        const collection = data as Partial<NcrCityBoundaries> | null;
        if (
            !collection ||
            collection.type !== 'FeatureCollection' ||
            !Array.isArray(collection.features)
        ) {
            throw new Error('NCR city boundaries were not a FeatureCollection');
        }
        return collection as NcrCityBoundaries;
    });
    cityBoundariesPromise = request;
    request.catch(() => {
        if (cityBoundariesPromise === request) cityBoundariesPromise = null;
    });
    return request;
}

function computeNcrBounds(): [[number, number], [number, number]] {
    let west = Number.POSITIVE_INFINITY;
    let south = Number.POSITIVE_INFINITY;
    let east = Number.NEGATIVE_INFINITY;
    let north = Number.NEGATIVE_INFINITY;
    for (const city of CITY_NAMES) {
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

/** Union of the 17 NCR city bounds, used for the overview camera fit. */
export const NCR_BOUNDS = computeNcrBounds();

/** Higher-priority city labels are placed first when preventing collisions. */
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
