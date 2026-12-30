import { useEffect, useMemo, useRef, useState } from 'react';
import type { NcrOverview } from '../../services/ncrAtlas';
import {
    ATLAS_SEVERITY_LABEL,
    atlasSeverityKey,
    formatAtlasInt,
    loadAtlasRecents,
    normalizeAtlasText,
} from '../../utils/atlas';

interface AtlasSearchProps {
    overview: NcrOverview;
    onSelectCity: (slug: string) => void;
    onSelectBarangay: (slug: string, psgc: string) => void;
}

interface CitySearchItem {
    kind: 'city';
    slug: string;
    name: string;
    haystack: string;
}

interface BarangaySearchItem {
    kind: 'barangay';
    slug: string;
    psgc: string;
    name: string;
    city: string;
    haystack: string;
    sub: string;
    val: string;
}

type SearchResult =
    | { kind: 'city'; slug: string; name: string; sub: string; val: string }
    | {
          kind: 'barangay';
          slug: string;
          psgc: string;
          name: string;
          sub: string;
          val: string;
      };

interface SearchSection {
    title: string;
    items: SearchResult[];
}

function resultForCity(city: NcrOverview['cities'][number]): SearchResult {
    const summary = city.summary;
    return {
        kind: 'city',
        slug: city.slug,
        name: city.name,
        sub: `${formatAtlasInt(summary.hotspot_count)} hotspots · ${formatAtlasInt(
            summary.with_data_count,
        )} of ${formatAtlasInt(summary.barangay_count)} barangays read`,
        val: `${summary.mean_p90_c.toFixed(1)}°C`,
    };
}

function matchRank(name: string, query: string): number {
    if (name === query) return 0;
    if (name.startsWith(query)) return 1;
    if (name.includes(query)) return 2;
    return 3;
}

function matchesTokens(haystack: string, tokens: string[]): boolean {
    return tokens.every((token) => haystack.includes(token));
}

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
    );
}

/** Universal city + barangay search for the atlas top bar. */
export default function AtlasSearch({
    overview,
    onSelectCity,
    onSelectBarangay,
}: AtlasSearchProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const [recents, setRecents] = useState<string[]>(() => loadAtlasRecents());
    const wrapRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const shortcutLabel = useMemo(
        () =>
            /Mac|iPhone|iPad/.test(
                navigator.platform || navigator.userAgent || '',
            )
                ? '⌘K'
                : 'Ctrl K',
        [],
    );

    const cityIndex = useMemo<CitySearchItem[]>(
        () =>
            overview.cities.map((city) => ({
                kind: 'city',
                slug: city.slug,
                name: city.name,
                haystack: normalizeAtlasText(
                    `${city.name} ${city.slug.replace(/-/g, ' ')} pilot lgu`,
                ),
            })),
        [overview],
    );

    const barangayIndex = useMemo<BarangaySearchItem[]>(
        () =>
            overview.barangays.map((row) => {
                const severity = atlasSeverityKey(row.p90, row.severity);
                return {
                    kind: 'barangay',
                    slug: row.slug,
                    psgc: row.psgc,
                    name: row.name,
                    city: row.city,
                    haystack: normalizeAtlasText(
                        `${row.name} ${row.city} ${row.slug} ${row.psgc}`,
                    ),
                    sub: `${row.city} · ${ATLAS_SEVERITY_LABEL[severity]}`,
                    val: row.p90 != null ? `${row.p90.toFixed(1)}°` : 'No reading',
                };
            }),
        [overview],
    );

    const sections = useMemo<SearchSection[]>(() => {
        const q = normalizeAtlasText(query);
        const next: SearchSection[] = [];

        if (!q) {
            const known = new Set(cityIndex.map((city) => city.slug));
            const recentCities = recents
                .filter((slug) => known.has(slug))
                .map((slug) => cityIndex.find((city) => city.slug === slug))
                .filter((city): city is CitySearchItem => Boolean(city));
            if (recentCities.length) {
                next.push({
                    title: 'Jump back in',
                    items: recentCities.map((city) => {
                        const stat = overview.cities.find(
                            (item) => item.slug === city.slug,
                        );
                        return stat
                            ? resultForCity(stat)
                            : {
                                  kind: 'city',
                                  slug: city.slug,
                                  name: city.name,
                                  sub: '',
                                  val: '',
                              };
                    }),
                });
            }
            const recentSlugs = new Set(recentCities.map((city) => city.slug));
            const remaining = cityIndex
                .filter((city) => !recentSlugs.has(city.slug))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((city) => {
                    const stat = overview.cities.find(
                        (item) => item.slug === city.slug,
                    );
                    return stat
                        ? resultForCity(stat)
                        : {
                              kind: 'city' as const,
                              slug: city.slug,
                              name: city.name,
                              sub: '',
                              val: '',
                          };
                });
            if (remaining.length) {
                next.push({
                    title: recentCities.length
                    ? 'More LGUs'
                    : `All ${overview.cities.length} LGUs`,
                    items: remaining,
                });
            }
            return next;
        }

        const tokens = q.split(/\s+/).filter(Boolean);
        const cityHits = cityIndex
            .filter((city) => matchesTokens(city.haystack, tokens))
            .sort(
                (a, b) =>
                    matchRank(normalizeAtlasText(a.name), q) -
                        matchRank(normalizeAtlasText(b.name), q) ||
                    a.name.localeCompare(b.name),
            )
            .slice(0, 5);
        if (cityHits.length) {
            next.push({
                title: 'Cities',
                items: cityHits.map((city) => {
                    const stat = overview.cities.find(
                        (item) => item.slug === city.slug,
                    );
                    return stat
                        ? resultForCity(stat)
                        : {
                              kind: 'city' as const,
                              slug: city.slug,
                              name: city.name,
                              sub: '',
                              val: '',
                          };
                }),
            });
        }

        const allBarangays = barangayIndex
            .filter((row) => matchesTokens(row.haystack, tokens))
            .sort((a, b) => {
                const rankDiff =
                    matchRank(normalizeAtlasText(a.name), q) -
                    matchRank(normalizeAtlasText(b.name), q);
                if (rankDiff) return rankDiff;
                const aRow = overview.barangays.find(
                    (item) => item.psgc === a.psgc,
                );
                const bRow = overview.barangays.find(
                    (item) => item.psgc === b.psgc,
                );
                return (
                    (bRow?.p90 ?? -1) - (aRow?.p90 ?? -1) ||
                    a.city.localeCompare(b.city) ||
                    a.name.localeCompare(b.name, undefined, { numeric: true })
                );
            });
        const shown = allBarangays.slice(0, 24).map((row) => ({
            kind: 'barangay' as const,
            slug: row.slug,
            psgc: row.psgc,
            name: row.name,
            sub: row.sub,
            val: row.val,
        }));
        if (shown.length) {
            next.push({
                title:
                    allBarangays.length > shown.length
                        ? `Barangays · showing ${shown.length} of ${formatAtlasInt(allBarangays.length)}`
                        : 'Barangays',
                items: shown,
            });
        }
        return next;
    }, [cityIndex, barangayIndex, overview, query, recents]);

    const results = useMemo(
        () => sections.flatMap((section) => section.items),
        [sections],
    );

    useEffect(() => {
        if (!open) return;
        setActiveIndex(results.length ? 0 : -1);
    }, [open, query, recents, results.length]);

    function openSearch() {
        setRecents(loadAtlasRecents());
        setOpen(true);
    }

    function closeSearch() {
        setOpen(false);
        setActiveIndex(-1);
    }

    function focusSearch() {
        inputRef.current?.focus();
        inputRef.current?.select();
        if (!open) openSearch();
    }

    function chooseResult(result: SearchResult) {
        closeSearch();
        setQuery('');
        inputRef.current?.blur();
        if (result.kind === 'city') onSelectCity(result.slug);
        else onSelectBarangay(result.slug, result.psgc);
    }

    useEffect(() => {
        function onDocumentPointerDown(event: PointerEvent) {
            if (!open) return;
            if (!wrapRef.current?.contains(event.target as Node)) {
                closeSearch();
            }
        }

        function onDocumentKeyDown(event: KeyboardEvent) {
            const key = event.key.toLowerCase();
            if ((event.metaKey || event.ctrlKey) && key === 'k') {
                event.preventDefault();
                focusSearch();
                return;
            }
            if (key === '/' && !isEditableTarget(event.target)) {
                event.preventDefault();
                focusSearch();
                return;
            }
            if (key === 'escape' && open) {
                closeSearch();
            }
        }

        document.addEventListener('pointerdown', onDocumentPointerDown);
        document.addEventListener('keydown', onDocumentKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onDocumentPointerDown);
            document.removeEventListener('keydown', onDocumentKeyDown);
        };
        // Keyboard handlers only need the latest open state.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    let flatIndex = 0;

    return (
        <div className="atlas-search-wrap" ref={wrapRef}>
            <div
                className="atlas-search atlas-glass bento-card bento-card--border-glow"
                role="search"
            >
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        if (!open) openSearch();
                    }}
                    onFocus={() => {
                        if (!open) openSearch();
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                            event.preventDefault();
                            if (open) closeSearch();
                            else inputRef.current?.blur();
                            return;
                        }
                        if (event.key === 'Tab') {
                            closeSearch();
                            return;
                        }
                        if (event.key === 'ArrowDown') {
                            event.preventDefault();
                            if (!open) openSearch();
                            if (results.length) {
                                setActiveIndex((current) =>
                                    current < 0
                                        ? 0
                                        : (current + 1) % results.length,
                                );
                            }
                        } else if (event.key === 'ArrowUp') {
                            event.preventDefault();
                            if (!open) openSearch();
                            if (results.length) {
                                setActiveIndex((current) =>
                                    current <= 0
                                        ? results.length - 1
                                        : current - 1,
                                );
                            }
                        } else if (event.key === 'Enter') {
                            if (!open) return;
                            event.preventDefault();
                            const result =
                                results[activeIndex >= 0 ? activeIndex : 0];
                            if (result) chooseResult(result);
                        }
                    }}
                    placeholder="Search city or barangay…"
                    aria-label="Search city or barangay"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls="atlas-search-results"
                    aria-autocomplete="list"
                    aria-activedescendant={
                        open && activeIndex >= 0
                            ? `atlas-search-opt-${activeIndex}`
                            : undefined
                    }
                    autoComplete="off"
                    spellCheck={false}
                />
                <kbd>{shortcutLabel}</kbd>
            </div>

            {open ? (
                <div
                    id="atlas-search-results"
                    className="atlas-search-results"
                    role="listbox"
                    aria-label="Search results"
                >
                    {results.length ? (
                        sections.map((section) => (
                            <div key={section.title}>
                                <div className="atlas-res-section">
                                    {section.title}
                                </div>
                                {section.items.map((result) => {
                                    const index = flatIndex;
                                    flatIndex += 1;
                                    const active = index === activeIndex;
                                    return (
                                        <button
                                            key={`${result.kind}-${result.slug}-${result.kind === 'barangay' ? result.psgc : ''}`}
                                            id={`atlas-search-opt-${index}`}
                                            type="button"
                                            role="option"
                                            aria-selected={active}
                                            className={`atlas-res-item${active ? ' is-active' : ''}`}
                                            onPointerMove={() => {
                                                if (activeIndex !== index) {
                                                    setActiveIndex(index);
                                                }
                                            }}
                                            onClick={() => chooseResult(result)}
                                        >
                                            <span
                                                className="atlas-res-ic"
                                                aria-hidden="true"
                                            >
                                                <i
                                                    className={`fa-solid ${
                                                        result.kind === 'city'
                                                            ? 'fa-city'
                                                            : 'fa-location-dot'
                                                    }`}
                                                ></i>
                                            </span>
                                            <span className="atlas-res-copy">
                                                <strong>{result.name}</strong>
                                                <small>{result.sub}</small>
                                            </span>
                                            <span className="atlas-res-val">
                                                {result.val}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ))
                    ) : (
                        <div className="atlas-res-empty">
                            No city or barangay matches “{query.trim()}”.
                            <br />
                            <b>Try a barangay number or a city name.</b>
                        </div>
                    )}
                </div>
            ) : null}
        </div>
    );
}
