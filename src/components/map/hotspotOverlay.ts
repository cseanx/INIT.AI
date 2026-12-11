import type { FeatureCollection, Geometry } from 'geojson';
import type { SnapshotBarangay } from '../../types';

export interface HotspotFeatureProperties {
    psgc: string;
    name: string;
    severity: 'critical' | 'high' | 'moderate' | 'low';
    p90: number | null;
    tree: number;
    built: number;
    valid: number;
    selected: boolean;
    has_data: boolean;
}

export type HotspotFeatureCollection = FeatureCollection<
    Geometry,
    HotspotFeatureProperties
>;

let boundaryPromise: Promise<FeatureCollection<Geometry, Record<string, unknown>>> | null =
    null;

/** Load the PSA/NAMRIA QC boundaries once for the map overlay. */
export function loadQcBarangayBoundaries(): Promise<
    FeatureCollection<Geometry, Record<string, unknown>>
> {
    if (!boundaryPromise) {
        boundaryPromise = fetch('/geo/barangays-qc.geojson').then(async (response) => {
            if (!response.ok) {
                throw new Error(`Unable to load barangay boundaries (${response.status})`);
            }
            return (await response.json()) as FeatureCollection<
                Geometry,
                Record<string, unknown>
            >;
        });
    }
    return boundaryPromise;
}

/**
 * Merge the latest snapshot readings into the boundary polygons so MapLibre
 * can color and query them without a second data source.
 */
export function mergeHotspotFeatures(
    boundaries: FeatureCollection<Geometry, Record<string, unknown>>,
    barangays: SnapshotBarangay[],
    selectedName: string | null,
): HotspotFeatureCollection {
    const byPsgc = new Map(barangays.map((barangay) => [barangay.psgc, barangay]));

    return {
        type: 'FeatureCollection',
        features: boundaries.features.map((feature) => {
            const psgc = String(feature.properties?.adm4_psgc ?? '');
            const record = byPsgc.get(psgc);
            const severity = record?.severity ?? 'low';
            const properties: HotspotFeatureProperties = {
                psgc,
                name: record?.name ?? String(feature.properties?.adm4_en ?? 'Barangay'),
                severity,
                p90: record?.p90_lst ?? null,
                tree: record?.tree_cover_pct ?? 0,
                built: record?.built_pct ?? 0,
                valid: record?.valid_pixels ?? 0,
                selected: record?.name === selectedName,
                has_data: record?.p90_lst != null,
            };
            return { ...feature, properties };
        }),
    };
}
