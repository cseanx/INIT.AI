import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Boundary properties the app reads; the rest is survey metadata. */
const GEO_PROPERTIES = new Set([
    'adm3_psgc',
    'adm3_en',
    'adm4_psgc',
    'adm4_en',
    'city',
    'city_psgc',
    'name',
    'slug',
]);

/** Six decimals is about 10 cm; the sources carry fourteen. Shared borders
 *  hold identical source points, so both sides round to the same place. */
function roundCoordinates(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(roundCoordinates);
    return typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value;
}

export default defineConfig({
    optimizeDeps: {
        // maplibre-gl ships its worker as maplibre-gl-worker.mjs via dynamic import;
        // vite's dep optimizer tries to bundle node_modules/.vite/deps/maplibre-gl-worker.mjs
        // which doesn't exist and throws HMR "file does not exist". Exclude to keep
        // worker as external runtime asset (copied via writeBundle).
        exclude: ['maplibre-gl'],
    },
    worker: { format: 'es' },
    plugins: [
        react(),
        tailwindcss(),
        {
            // CLI scripts start with a Node shebang. Node strips it before
            // parsing; Vitest's module runner needs the same treatment.
            name: 'strip-script-shebang',
            enforce: 'pre',
            transform(code, id) {
                const path = id.replace(/\\/g, '/');
                if (path.endsWith('/scripts/verify-proof.mjs') && code.startsWith('#!')) {
                    return {
                        code: code.replace(/^#![^\r\n]*\r?\n/, ''),
                        map: null,
                    };
                }
                return null;
            },
        },
        // MapLibre resolves its worker at runtime via
        // new URL(`./maplibre-gl-worker${dev}.mjs`, import.meta.url) with a
        // computed name, so Vite's static asset analysis can't emit it.
        // The worker also imports its sibling maplibre-gl-shared.mjs —
        // both must sit next to the bundle chunk or the worker fails to
        // boot (style processing stalls silently, no layers ever load).
        // Ship lighter copies of public/geo. The source files stay untouched.
        {
            name: 'compact-geojson',
            writeBundle() {
                const dir = resolve('dist/geo');
                for (const file of readdirSync(dir)) {
                    if (!file.endsWith('.geojson')) continue;
                    const path = resolve(dir, file);
                    const data = JSON.parse(readFileSync(path, 'utf8'));
                    for (const feature of data.features) {
                        feature.geometry.coordinates = roundCoordinates(
                            feature.geometry.coordinates,
                        );
                        feature.properties = Object.fromEntries(
                            Object.entries(feature.properties).filter(([key]) =>
                                GEO_PROPERTIES.has(key),
                            ),
                        );
                    }
                    writeFileSync(path, JSON.stringify(data));
                }
            },
        },
        {
            name: 'maplibre-worker',
            writeBundle() {
                const dist = resolve('dist/assets');
                for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
                    copyFileSync(
                        resolve(`node_modules/maplibre-gl/dist/${file}`),
                        resolve(dist, file),
                    );
                }
            },
        },
    ],
    server: {
        proxy: {
            '/api': { target: 'http://localhost:8000', changeOrigin: true },
        },
    },
});
