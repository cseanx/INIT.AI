import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(relativePath: string): string {
    return readFileSync(resolve(process.cwd(), relativePath), 'utf8');
}

function walkFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const fullPath = join(directory, entry.name);
        return entry.isDirectory() ? walkFiles(fullPath) : [fullPath];
    });
}

describe('search and crawl metadata', () => {
    it('gives index.html a real description, canonical, robots, and social cards', () => {
        const html = read('index.html');
        const description =
            'INIT.AI helps Philippine LGUs map urban heat and canopy, plan mitigation, and publish Stellar-verifiable reports from NASA MODIS and ESA satellite data.';
        expect(html).toContain(`<meta name="description" content="${description}" />`);
        expect(html).toContain('<link rel="canonical" href="https://www.initai.site/" />');
        expect(html).toContain(
            '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />',
        );
        expect(html).toContain(`<meta property="og:description" content="${description}" />`);
        expect(html).toContain(`<meta name="twitter:description" content="${description}" />`);
        expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
        expect(html).not.toContain('Reloading usually fixes it');
    });

    it('embeds valid WebSite, WebApplication, and FAQ structured data', () => {
        const html = read('index.html');
        const match = html.match(
            /<script type="application\/ld\+json">\s*([\s\S]*?)<\/script>/,
        );
        expect(match).not.toBeNull();
        const data = JSON.parse(match?.[1] ?? '{}') as {
            '@graph': Array<{ '@type': string; mainEntity?: unknown[] }>;
        };
        const types = data['@graph'].map((node) => node['@type']);
        expect(types).toEqual(
            expect.arrayContaining(['WebSite', 'Organization', 'WebApplication', 'FAQPage']),
        );
        const faq = data['@graph'].find((node) => node['@type'] === 'FAQPage');
        expect(faq?.mainEntity).toHaveLength(6);
    });

    it('includes a crawlable static fallback with product links and FAQ content', () => {
        const html = read('index.html');
        expect(html).toContain('<div id="root">');
        expect(html).toContain('<h1>Urban heat intelligence for Philippine cities</h1>');
        expect(html).toContain('href="/verify"');
        expect(html).toContain('href="/login"');
        expect(html).toContain('href="/docs/"');
        expect(html).toContain('https://api.initai.site/docs');
        expect(html).toContain('Frequently asked questions');
        expect(html).toContain('NASA MODIS Aqua MYD11A2');
        expect(html).toContain('Oriental Mindoro');
    });

    it('publishes robots.txt, sitemap.xml, manifest, and llms.txt', () => {
        const robots = read('public/robots.txt');
        expect(robots).toContain('Allow: /');
        expect(robots).toContain('Disallow: /dashboard');
        expect(robots).toContain('Sitemap: https://www.initai.site/sitemap.xml');

        const sitemap = read('public/sitemap.xml');
        expect(sitemap).toContain('<loc>https://www.initai.site/</loc>');
        expect(sitemap).toContain('<loc>https://www.initai.site/verify</loc>');

        const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
            name: string;
            start_url: string;
            icons: unknown[];
        };
        expect(manifest.name).toContain('INIT.AI');
        expect(manifest.start_url).toBe('/');
        expect(manifest.icons.length).toBeGreaterThan(0);

        const llms = read('public/llms.txt');
        expect(llms).toContain('https://www.initai.site/verify');
        expect(llms).toContain('https://www.initai.site/docs/');
        expect(llms).toContain('Oriental Mindoro');
        expect(llms).toContain('does not prove scientific accuracy');
        expect(robots).toContain(
            'Sitemap: https://www.initai.site/docs/sitemap-index.xml',
        );

        for (const path of [
            'public/robots.txt',
            'public/sitemap.xml',
            'public/manifest.webmanifest',
            'public/llms.txt',
            'docs-site/public/robots.txt',
            'docs-site/public/llms.txt',
        ]) {
            expect(existsSync(resolve(process.cwd(), path))).toBe(true);
        }
    });

    it('publishes a docs-site robots file pointing at the main-domain docs sitemap', () => {
        const robots = read('docs-site/public/robots.txt');
        expect(robots).toContain(
            'Sitemap: https://www.initai.site/docs/sitemap-index.xml',
        );
        const docsLlms = read('docs-site/public/llms.txt');
        expect(docsLlms).toContain('https://www.initai.site/docs/getting-started/');
        expect(docsLlms).not.toContain('https://docs.initai.site');
    });

    it('serves the guide under /docs and redirects the legacy subdomain', () => {
        const astroConfig = read('docs-site/astro.config.mjs');
        expect(astroConfig).toContain("site: 'https://www.initai.site'");
        expect(astroConfig).toContain("base: '/docs'");

        const rootVercel = JSON.parse(read('vercel.json')) as {
            installCommand: string;
            buildCommand: string;
            redirects: Array<{ source: string; destination: string; permanent: boolean }>;
        };
        expect(rootVercel.installCommand).toContain('npm --prefix docs-site ci');
        expect(rootVercel.buildCommand).toContain('scripts/embed-docs.mjs');
        expect(rootVercel.redirects).toContainEqual({
            source: '/docs',
            destination: '/docs/',
            permanent: true,
        });

        const legacyVercel = JSON.parse(read('docs-site/vercel.json')) as {
            redirects: Array<{ source: string; destination: string; permanent: boolean }>;
        };
        expect(legacyVercel.redirects).toContainEqual({
            source: '/:path*',
            destination: 'https://www.initai.site/docs/:path*',
            permanent: true,
        });
    });

    it('keeps internal guide links under the /docs base path', () => {
        const docsRoot = resolve(process.cwd(), 'docs-site/src/content/docs');
        const files = walkFiles(docsRoot).filter((file) => /\.(md|mdx)$/.test(file));
        expect(files.length).toBeGreaterThan(0);

        for (const file of files) {
            const content = readFileSync(file, 'utf8');
            const rootRelative = [
                ...content.matchAll(/\]\((\/[^)\s]*)/g),
                ...content.matchAll(/\b(?:href|src)="(\/[^"]*)"/g),
            ].map((match) => match[1]);
            const unprefixed = rootRelative.filter((url) => !url.startsWith('/docs/'));
            expect(unprefixed, file).toEqual([]);
        }
    });
});
