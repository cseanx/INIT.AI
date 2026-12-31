/* Builds public/data/places.json, the nationwide list the place selector searches.
   Source: PSA Philippine Standard Geographic Code, read through the community
   mirror at psgc.billyjamesramos.com (PSA's own download blocks scripts).
   Re-run after a quarterly PSGC release: node scripts/build-places.mjs */
import { writeFileSync } from 'node:fs';

const BASE = 'https://psgc.billyjamesramos.com/api/v1';

async function all(path) {
    const rows = [];
    for (let page = 1; ; page += 1) {
        const response = await fetch(`${BASE}/${path}?limit=100&page=${page}`);
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        const body = await response.json();
        rows.push(...body.data);
        if (!body.meta.hasNextPage) return rows;
    }
}

const meta = (await (await fetch(`${BASE}/meta`)).json()).data;
const [regions, provinces, cities] = await Promise.all([
    all('regions'),
    all('provinces'),
    all('cities-municipalities'),
]);

const expected = meta.counts.cities + meta.counts.municipalities;
if (cities.length !== expected) {
    throw new Error(`Expected ${expected} cities and municipalities, got ${cities.length}`);
}

const isNcr = (code) => code.startsWith('13');
const regionIndex = new Map(regions.map((r, i) => [r.code.slice(0, 2), i]));
const provinceIndex = new Map(provinces.map((p, i) => [p.code, i]));

function placeName(row) {
    const bare = row.name.replace(/\s*\(.*\)/, '').trim();
    const city = bare.match(/^City of (.+)$/i)?.[1] ?? null;
    // Metro Manila places read "Makati", elsewhere "Calapan City".
    if (isNcr(row.code)) {
        const name = city ?? bare;
        return name === 'Quezon City' ? name : name.replace(/ City$/, '');
    }
    return city ? `${city} City` : bare;
}

const places = cities.map((row) => {
    // Highly urbanized cities have no province on paper; browse them where they sit.
    const province = row.geographicProvinceCode ?? row.provinceCode;
    return [
        row.code,
        placeName(row),
        isNcr(row.code) ? -1 : (provinceIndex.get(province) ?? -1),
        regionIndex.get(row.code.slice(0, 2)),
    ];
});

if (places.some((place) => place[3] === undefined)) throw new Error('A place has no region');

const output = {
    source: 'Philippine Statistics Authority, Philippine Standard Geographic Code',
    version: meta.version,
    regions: regions.map((r) => (isNcr(r.code) ? 'Metro Manila (NCR)' : r.name.trim())),
    provinces: provinces.map((p) => p.name.trim()),
    places,
};

writeFileSync(new URL('../public/data/places.json', import.meta.url), JSON.stringify(output));
console.log(`${meta.version}: ${places.length} places, ${output.provinces.length} provinces`);
