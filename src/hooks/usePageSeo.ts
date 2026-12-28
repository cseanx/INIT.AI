import { useEffect } from 'react';

export const SITE_ORIGIN = 'https://www.initai.site';
export const DEFAULT_SEO_TITLE =
    'INIT.AI — Urban Heat Intelligence for Philippine Cities';
export const DEFAULT_SEO_DESCRIPTION =
    'INIT.AI helps Philippine LGUs map urban heat and canopy, plan mitigation, and publish Stellar-verifiable reports from NASA MODIS and ESA satellite data.';
export const INDEX_ROBOTS =
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex, follow';
export const PRIVATE_ROBOTS = 'noindex, nofollow';

function ensureMeta(
    attribute: 'name' | 'property',
    key: string,
): HTMLMetaElement {
    let element = document.head.querySelector<HTMLMetaElement>(
        `meta[${attribute}="${key}"]`,
    );
    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
    }
    return element;
}

function ensureCanonical(): HTMLLinkElement {
    let element = document.head.querySelector<HTMLLinkElement>(
        'link[rel="canonical"]',
    );
    if (!element) {
        element = document.createElement('link');
        element.rel = 'canonical';
        document.head.appendChild(element);
    }
    return element;
}

/** Update robots directives consistently for both general and Google crawlers. */
export function setPageRobots(content: string): void {
    ensureMeta('name', 'robots').setAttribute('content', content);
    ensureMeta('name', 'googlebot').setAttribute('content', content);
}

export interface PageSeoOptions {
    title: string;
    description?: string;
    /** Canonical path on the main site, e.g. `/` or `/verify`. */
    path?: string;
    robots?: string;
}

/**
 * Keeps public-route titles, descriptions, social cards, canonical URLs, and
 * robots directives in sync during client-side navigation. Static defaults in
 * index.html cover the initial HTML response before React mounts.
 */
export function usePageSeo({
    title,
    description = DEFAULT_SEO_DESCRIPTION,
    path = '/',
    robots = INDEX_ROBOTS,
}: PageSeoOptions): void {
    useEffect(() => {
        document.title = title;
        const url = `${SITE_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
        ensureMeta('name', 'description').setAttribute('content', description);
        setPageRobots(robots);
        ensureMeta('property', 'og:title').setAttribute('content', title);
        ensureMeta('property', 'og:description').setAttribute(
            'content',
            description,
        );
        ensureMeta('property', 'og:url').setAttribute('content', url);
        ensureMeta('name', 'twitter:title').setAttribute('content', title);
        ensureMeta('name', 'twitter:description').setAttribute(
            'content',
            description,
        );
        ensureCanonical().href = url;
    }, [title, description, path, robots]);
}
