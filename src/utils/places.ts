/* ==========================
   PLACES
   Search, browsing and on-device memory for the place selector. Places are
   identified by their 10-digit PSGC code, because names repeat: there are
   seven San Juans.
========================== */

import { normalizeAtlasText } from './atlas';

export interface Place {
    psgc: string;
    name: string;
    /** Null in Metro Manila and other places outside any province. */
    province: string | null;
    region: string;
}

/** Shape of public/data/places.json (see scripts/build-places.mjs). */
export interface PlacesFile {
    regions: string[];
    provinces: string[];
    places: Array<[psgc: string, name: string, province: number, region: number]>;
}

export function parsePlaces(file: PlacesFile): Place[] {
    return file.places.map(([psgc, name, province, region]) => ({
        psgc,
        name,
        province: province < 0 ? null : file.provinces[province],
        region: file.regions[region],
    }));
}

export function placeContext(place: Place): string {
    return place.province ? `${place.province} · ${place.region}` : place.region;
}

/** Every word must match the name, province or region. Covered places lead. */
export function searchPlaces(
    places: Place[],
    query: string,
    isCovered: (psgc: string) => boolean,
): Place[] {
    const term = normalizeAtlasText(query);
    const words = term.split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const rank = (place: Place) => {
        const name = normalizeAtlasText(place.name);
        const match = name === term ? 0 : name.startsWith(term) ? 1 : name.includes(term) ? 2 : 3;
        return (isCovered(place.psgc) ? 0 : 10) + match;
    };
    return places
        .filter((place) => {
            const haystack = normalizeAtlasText(
                `${place.name} ${place.province ?? ''} ${place.region}`,
            );
            return words.every((word) => haystack.includes(word));
        })
        .map((place) => ({ place, score: rank(place) }))
        .sort((a, b) => a.score - b.score || a.place.name.localeCompare(b.place.name))
        .map(({ place }) => place);
}

export interface BrowseView {
    region?: string;
    /** Null means the places outside any province. */
    province?: string | null;
}

export type BrowseLevel =
    | { kind: 'regions'; groups: Array<{ label: string; count: number; view: BrowseView }> }
    | {
          kind: 'provinces';
          heading: string;
          back: BrowseView;
          groups: Array<{ label: string; count: number; view: BrowseView }>;
      }
    | { kind: 'places'; heading: string; back: BrowseView; places: Place[] };

function countBy<T>(items: T[], key: (item: T) => string | null): Map<string | null, number> {
    const counts = new Map<string | null, number>();
    for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
    return counts;
}

/** Region, then province, then place. A lone province level is skipped. */
export function browsePlaces(places: Place[], view: BrowseView): BrowseLevel {
    if (!view.region) {
        return {
            kind: 'regions',
            groups: [...countBy(places, (p) => p.region)].map(([region, count]) => ({
                label: region as string,
                count,
                view: { region: region as string },
            })),
        };
    }
    const inRegion = places.filter((p) => p.region === view.region);
    const provinces = countBy(inRegion, (p) => p.province);
    if (view.province === undefined && provinces.size > 1) {
        return {
            kind: 'provinces',
            heading: view.region,
            back: {},
            groups: [...provinces]
                .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
                .map(([province, count]) => ({
                    label: province ?? 'Independent cities',
                    count,
                    view: { region: view.region, province },
                })),
        };
    }
    const province = view.province === undefined ? [...provinces.keys()][0] : view.province;
    const nested = provinces.size > 1;
    return {
        kind: 'places',
        heading: province ?? (nested ? 'Independent cities' : view.region),
        back: nested ? { region: view.region } : {},
        places: inRegion
            .filter((p) => p.province === province)
            .sort((a, b) => a.name.localeCompare(b.name)),
    };
}

const RECENTS_KEY = 'initai_recent_places_v1';
const DEFAULT_KEY = 'initai_default_place_v1';

function readStorage(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(key: string, value: string | null): void {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {
        /* storage unavailable - the choice lasts for this visit */
    }
}

export function loadRecentPlaces(): string[] {
    try {
        const parsed: unknown = JSON.parse(readStorage(RECENTS_KEY) ?? '[]');
        return Array.isArray(parsed)
            ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 3)
            : [];
    } catch {
        return [];
    }
}

export function rememberPlace(psgc: string): void {
    const next = [psgc, ...loadRecentPlaces().filter((item) => item !== psgc)].slice(0, 3);
    writeStorage(RECENTS_KEY, JSON.stringify(next));
}

export function loadDefaultPlace(): string | null {
    return readStorage(DEFAULT_KEY);
}

export function saveDefaultPlace(psgc: string | null): void {
    writeStorage(DEFAULT_KEY, psgc);
}
