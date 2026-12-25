import type { Geometry } from 'geojson';
import type { BarangayBoundaries } from '../components/map/barangayBorders';

/* ==========================
   REPORT FIGURE HELPERS
   Pure, framework-free helpers that turn pinned snapshot data and PSA/NAMRIA
   barangay boundaries into print-safe SVG paths and chart summaries.
========================== */

export const REPORT_MAP_WIDTH = 640;
export const REPORT_MAP_HEIGHT = 420;
const MAP_PADDING = 18;

export interface ProjectedBoundaryFeature {
    psgc: string;
    name: string;
    d: string;
}

export interface ProjectedCityMap {
    features: ProjectedBoundaryFeature[];
    width: number;
    height: number;
}

type Ring = number[][];

function polygonsOf(geometry: Geometry): Ring[][] {
    if (geometry.type === 'Polygon') {
        return [geometry.coordinates as unknown as Ring[]];
    }
    if (geometry.type === 'MultiPolygon') {
        return geometry.coordinates as unknown as Ring[][];
    }
    return [];
}

/** Project a city's barangay polygons into one SVG path per barangay. */
export function projectCityBoundaries(
    boundaries: BarangayBoundaries | null | undefined,
): ProjectedCityMap | null {
    if (!boundaries || boundaries.features.length === 0) return null;

    let minLng = Number.POSITIVE_INFINITY;
    let maxLng = Number.NEGATIVE_INFINITY;
    let minLat = Number.POSITIVE_INFINITY;
    let maxLat = Number.NEGATIVE_INFINITY;

    for (const feature of boundaries.features) {
        for (const polygon of polygonsOf(feature.geometry)) {
            for (const ring of polygon) {
                for (const coord of ring) {
                    const lng = Number(coord[0]);
                    const lat = Number(coord[1]);
                    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
                    if (lng < minLng) minLng = lng;
                    if (lng > maxLng) maxLng = lng;
                    if (lat < minLat) minLat = lat;
                    if (lat > maxLat) maxLat = lat;
                }
            }
        }
    }

    if (!Number.isFinite(minLng) || !Number.isFinite(minLat)) return null;

    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const cosLat = Math.cos((midLat * Math.PI) / 180);
    const projectedWidth = Math.max((maxLng - minLng) * cosLat, 1e-9);
    const projectedHeight = Math.max(maxLat - minLat, 1e-9);
    const scale = Math.min(
        (REPORT_MAP_WIDTH - MAP_PADDING * 2) / projectedWidth,
        (REPORT_MAP_HEIGHT - MAP_PADDING * 2) / projectedHeight,
    );

    const x = (lng: number) =>
        REPORT_MAP_WIDTH / 2 + (lng - midLng) * cosLat * scale;
    const y = (lat: number) => REPORT_MAP_HEIGHT / 2 - (lat - midLat) * scale;

    const features: ProjectedBoundaryFeature[] = [];
    for (const feature of boundaries.features) {
        const parts: string[] = [];
        for (const polygon of polygonsOf(feature.geometry)) {
            for (const ring of polygon) {
                if (!ring.length) continue;
                let segment = '';
                ring.forEach((coord, index) => {
                    const lng = Number(coord[0]);
                    const lat = Number(coord[1]);
                    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
                    segment += `${index === 0 ? 'M' : 'L'}${x(lng).toFixed(1)} ${y(lat).toFixed(1)}`;
                });
                if (segment) parts.push(`${segment}Z`);
            }
        }
        if (!parts.length) continue;
        features.push({
            psgc: String(feature.properties.adm4_psgc ?? ''),
            name: String(feature.properties.adm4_en ?? ''),
            d: parts.join(' '),
        });
    }

    if (!features.length) return null;
    return { features, width: REPORT_MAP_WIDTH, height: REPORT_MAP_HEIGHT };
}

export interface ScatterPoint {
    x: number;
    y: number;
}

export interface ScatterFit {
    r: number;
    slope: number;
    intercept: number;
    fit: [ScatterPoint, ScatterPoint];
}

/** Least-squares fit and Pearson r for the canopy-vs-heat scatter. */
export function scatterFit(points: ScatterPoint[]): ScatterFit | null {
    const usable = points.filter(
        (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
    );
    if (usable.length < 2) return null;

    const n = usable.length;
    const meanX = usable.reduce((sum, p) => sum + p.x, 0) / n;
    const meanY = usable.reduce((sum, p) => sum + p.y, 0) / n;
    let covariance = 0;
    let varianceX = 0;
    let varianceY = 0;
    for (const point of usable) {
        const dx = point.x - meanX;
        const dy = point.y - meanY;
        covariance += dx * dy;
        varianceX += dx * dx;
        varianceY += dy * dy;
    }
    if (varianceX === 0 || varianceY === 0) return null;

    const slope = covariance / varianceX;
    const intercept = meanY - slope * meanX;
    const xs = usable.map((point) => point.x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    return {
        r: covariance / Math.sqrt(varianceX * varianceY),
        slope,
        intercept,
        fit: [
            { x: minX, y: intercept + slope * minX },
            { x: maxX, y: intercept + slope * maxX },
        ],
    };
}
