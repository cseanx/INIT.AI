import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CITY_CONFIG, CITY_NAMES, CITY_PSGC } from '../src/contexts/CityContext';
import {
    browsePlaces,
    loadDefaultPlace,
    loadRecentPlaces,
    parsePlaces,
    rememberPlace,
    saveDefaultPlace,
    searchPlaces,
} from '../src/utils/places';

const places = parsePlaces(
    JSON.parse(readFileSync('public/data/places.json', 'utf8')),
);
const covered = new Set<string>(Object.values(CITY_PSGC));
const isCovered = (psgc: string) => covered.has(psgc);

describe('place list', () => {
    it('gives every covered city its official code and name', () => {
        for (const city of CITY_NAMES) {
            const match = places.find((p) => p.psgc === CITY_PSGC[city]);
            expect(match?.name).toBe(city);
        }
        expect(CITY_NAMES).toHaveLength(Object.keys(CITY_CONFIG).length);
    });

    it('matches the codes in the snapshots', () => {
        const snapshot = JSON.parse(
            readFileSync('public/data/hotspots_oriental_mindoro/roxas.json', 'utf8'),
        );
        expect(CITY_PSGC.Roxas).toBe(snapshot.meta.city_psgc);
    });
});

describe('searchPlaces', () => {
    it('ignores accents', () => {
        expect(searchPlaces(places, 'las pinas', isCovered)[0].name).toBe('Las Piñas');
    });

    it('lists the covered San Juan first among its namesakes', () => {
        const hits = searchPlaces(places, 'san juan', isCovered);
        expect(hits.length).toBeGreaterThan(1);
        expect(hits[0].psgc).toBe(CITY_PSGC['San Juan']);
    });

    it('matches by province', () => {
        const hits = searchPlaces(places, 'calamba laguna', isCovered);
        expect(hits[0].province).toBe('Laguna');
    });

    it('returns nothing for a blank query', () => {
        expect(searchPlaces(places, '  ', isCovered)).toEqual([]);
    });
});

describe('browsePlaces', () => {
    const mine = places.filter((p) => isCovered(p.psgc));

    it('starts at regions', () => {
        const level = browsePlaces(mine, {});
        expect(level.kind).toBe('regions');
        expect(level.kind === 'regions' && level.groups.map((g) => g.count).sort()).toEqual([15, 17]);
    });

    it('skips a region with a single province', () => {
        const level = browsePlaces(mine, { region: 'MIMAROPA Region' });
        expect(level.kind).toBe('places');
        expect(level.kind === 'places' && level.heading).toBe('Oriental Mindoro');
    });

    it('offers provinces where a region has several', () => {
        expect(browsePlaces(places, { region: 'Region IV-A (CALABARZON)' }).kind).toBe('provinces');
    });
});

describe('remembered places', () => {
    beforeEach(() => {
        const store = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => void store.set(key, value),
            removeItem: (key: string) => void store.delete(key),
        });
    });

    it('keeps the three latest, newest first', () => {
        ['a', 'b', 'c', 'd', 'b'].forEach(rememberPlace);
        expect(loadRecentPlaces()).toEqual(['b', 'd', 'c']);
    });

    it('saves and clears the default', () => {
        saveDefaultPlace('a');
        expect(loadDefaultPlace()).toBe('a');
        saveDefaultPlace(null);
        expect(loadDefaultPlace()).toBeNull();
    });
});
