import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
    CITY_CONFIG,
    CITY_NAMES,
    CITY_PSGC,
    PILOT_REGIONS,
    cityForPsgc,
    useCity,
    type CityName,
} from '../../contexts/CityContext';
import {
    browsePlaces,
    loadDefaultPlace,
    loadRecentPlaces,
    parsePlaces,
    placeContext,
    saveDefaultPlace,
    searchPlaces,
    type BrowseView,
    type Place,
    type PlacesFile,
} from '../../utils/places';

const SEARCH_LIMIT = 40;
const PANEL_WIDTH = 380;

const TRIGGER_CLASSES = {
    topbar: 'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] border border-white/8 bg-white/5 px-3 py-1.5 text-left text-white transition-colors duration-200 hover:bg-white/8 sm:gap-3 sm:rounded-[16px] sm:px-4 sm:py-2.5',
    field: 'flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-white/8 bg-white/[.04] px-[15px] py-2 text-left text-white transition-colors duration-200 hover:bg-white/8',
};

const PANEL_CLASSES =
    'city-menu absolute top-full z-50 mt-2 flex h-[420px] max-h-[60dvh] flex-col rounded-[16px] border border-white/10 bg-[#121214] p-2 text-left shadow-[0_16px_40px_rgba(0,0,0,.55)]';

const ROW_CLASSES =
    'flex min-h-11 w-full shrink-0 items-center gap-3 rounded-[10px] px-3 py-1.5 text-left text-[13px] text-[#ddd]';

/** Covered places, used until the nationwide list arrives (or if it cannot). */
const COVERED_PLACES: Place[] = CITY_NAMES.map((city) => ({
    psgc: CITY_PSGC[city],
    name: city,
    province: CITY_CONFIG[city].region === 'ncr' ? null : 'Oriental Mindoro',
    region: CITY_CONFIG[city].region === 'ncr' ? PILOT_REGIONS.ncr.label : 'MIMAROPA Region',
}));

let placesPromise: Promise<Place[]> | null = null;

function loadPlaces(): Promise<Place[]> {
    placesPromise ??= fetch('/data/places.json')
        .then((response) => {
            if (!response.ok) throw new Error(`places ${response.status}`);
            return response.json() as Promise<PlacesFile>;
        })
        .then(parsePlaces)
        .catch((error: unknown) => {
            placesPromise = null;
            throw error;
        });
    return placesPromise;
}

const isCovered = (psgc: string) => cityForPsgc(psgc) !== null;

interface Row {
    key: string;
    kind: 'place' | 'group' | 'back';
    label: string;
    detail?: string;
    meta?: string;
    selected?: boolean;
    disabled?: boolean;
    run: () => void;
}

interface Section {
    title?: string;
    rows: Row[];
}

interface PlacePickerProps {
    value: string;
    onSelect: (city: CityName) => void;
    variant?: 'topbar' | 'field';
    id?: string;
    label: string;
}

/**
 * Searchable place selector: recent places and region browsing by default,
 * nationwide search once something is typed.
 */
export function PlacePicker({ value, onSelect, variant = 'topbar', id, label }: PlacePickerProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [view, setView] = useState<BrowseView>({});
    const [active, setActive] = useState(0);
    const [places, setPlaces] = useState<Place[]>(COVERED_PLACES);
    const [defaultPsgc, setDefaultPsgc] = useState(loadDefaultPlace);
    const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listId = useId();

    const current = COVERED_PLACES.find((place) => place.name === value);

    function openPanel() {
        const rect = triggerRef.current?.getBoundingClientRect();
        if (rect) {
            // Keep the panel inside the viewport wherever the trigger sits.
            const width = Math.min(
                variant === 'field' ? Math.max(rect.width, 320) : PANEL_WIDTH,
                window.innerWidth - 24,
            );
            const preferred = variant === 'field' ? rect.left : rect.right - width;
            const left = Math.min(Math.max(12, preferred), window.innerWidth - 12 - width);
            setPanelStyle({ width, left: left - rect.left });
        }
        setQuery('');
        setView({});
        setActive(0);
        setDefaultPsgc(loadDefaultPlace());
        setOpen(true);
        void loadPlaces().then(setPlaces, () => {
            /* covered places stay available */
        });
    }

    function closePanel(restoreFocus = true) {
        setOpen(false);
        if (restoreFocus) triggerRef.current?.focus();
    }

    useEffect(() => {
        if (!open) return;
        inputRef.current?.focus();
        function onPointerDown(event: PointerEvent) {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        }
        document.addEventListener('pointerdown', onPointerDown);
        return () => document.removeEventListener('pointerdown', onPointerDown);
    }, [open]);

    function placeRow(place: Place, prefix: string, showContext: boolean): Row {
        const city = cityForPsgc(place.psgc);
        const selected = city === value;
        return {
            key: `${prefix}-${place.psgc}`,
            kind: 'place',
            label: place.name,
            detail: showContext ? placeContext(place) : undefined,
            meta: city ? undefined : 'Not covered yet',
            selected,
            disabled: !city,
            run: () => {
                if (!city) return;
                onSelect(city);
                closePanel();
            },
        };
    }

    const goTo = (next: BrowseView) => () => {
        setView(next);
        setActive(0);
        inputRef.current?.focus();
    };

    const covered = useMemo(() => places.filter((place) => isCovered(place.psgc)), [places]);
    const hits = useMemo(() => searchPlaces(places, query, isCovered), [places, query]);
    const searching = query.trim().length > 0;

    const sections: Section[] = [];
    let status = '';
    if (open && searching) {
        const count = hits.length;
        status = !count
            ? 'No place matches. Check the spelling or browse by region.'
            : count > SEARCH_LIMIT
              ? `Showing ${SEARCH_LIMIT} of ${count} matches`
              : `${count} ${count === 1 ? 'match' : 'matches'}`;
        sections.push({
            title: status,
            rows: hits.slice(0, SEARCH_LIMIT).map((place) => placeRow(place, 'hit', true)),
        });
    } else if (open) {
        const level = browsePlaces(covered, view);
        if (level.kind === 'regions') {
            const recent = loadRecentPlaces()
                .map((psgc) => covered.find((place) => place.psgc === psgc))
                .filter((place): place is Place => !!place);
            if (current && !recent.some((place) => place.psgc === current.psgc)) {
                recent.unshift(covered.find((p) => p.psgc === current.psgc) ?? current);
            }
            sections.push({
                title: 'Recent',
                rows: recent.slice(0, 3).map((place) => placeRow(place, 'recent', true)),
            });
        } else {
            sections.push({
                rows: [
                    {
                        key: 'back',
                        kind: 'back',
                        label: level.back.region ?? 'All regions',
                        run: goTo(level.back),
                    },
                ],
            });
        }
        if (level.kind === 'places') {
            sections.push({
                title: level.heading,
                rows: level.places.map((place) => placeRow(place, 'place', false)),
            });
        } else {
            sections.push({
                title: level.kind === 'regions' ? 'Browse by region' : level.heading,
                rows: level.groups.map((group) => ({
                    key: group.label,
                    kind: 'group',
                    label: group.label,
                    meta: `${group.count} ${group.count === 1 ? 'place' : 'places'}`,
                    run: goTo(group.view),
                })),
            });
        }
    }

    const rows = sections.flatMap((section) => section.rows);
    const activeIndex = Math.min(active, rows.length - 1);

    useEffect(() => {
        if (!open) return;
        document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
    }, [open, activeIndex, listId]);

    const isDefault = !!current && defaultPsgc === current.psgc;
    let index = 0;

    return (
        <div
            className="relative min-w-0"
            ref={rootRef}
            onBlur={(event) => {
                if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget)) {
                    setOpen(false);
                }
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape' && open) {
                    event.preventDefault();
                    event.stopPropagation();
                    closePanel();
                }
            }}
        >
            <button
                ref={triggerRef}
                id={id}
                type="button"
                className={TRIGGER_CLASSES[variant]}
                onClick={() => (open ? closePanel() : openPanel())}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={`${label}: ${value || 'none selected'}`}
            >
                <i
                    className="fa-solid fa-city hidden text-[12px] text-accent sm:inline"
                    aria-hidden="true"
                ></i>
                <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[13px] font-semibold leading-tight">
                        {value || 'Select a place'}
                    </span>
                    {current ? (
                        <span className="truncate text-[11px] leading-tight text-[#999]">
                            {current.province ?? current.region}
                        </span>
                    ) : null}
                </span>
                <i
                    className={`fa-solid fa-chevron-down text-xs text-[#888] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                ></i>
            </button>

            {open ? (
                <div className={PANEL_CLASSES} style={panelStyle} role="dialog" aria-label={label}>
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setActive(0);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'ArrowDown' && rows.length) {
                                event.preventDefault();
                                setActive((activeIndex + 1) % rows.length);
                            } else if (event.key === 'ArrowUp' && rows.length) {
                                event.preventDefault();
                                setActive((activeIndex - 1 + rows.length) % rows.length);
                            } else if (event.key === 'Enter') {
                                event.preventDefault();
                                rows[activeIndex]?.run();
                            }
                        }}
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={listId}
                        aria-autocomplete="list"
                        aria-activedescendant={rows.length ? `${listId}-${activeIndex}` : undefined}
                        aria-label="Search city, town or province"
                        placeholder="Search city, town or province"
                        autoComplete="off"
                        spellCheck={false}
                        className="min-h-11 w-full shrink-0 rounded-[12px] border border-white/10 bg-white/[.04] px-3 text-[13px] text-white outline-none placeholder:text-[#999]"
                    />
                    <span className="sr-only" role="status">
                        {status}
                    </span>
                    <div id={listId} role="listbox" aria-label="Places" className="mt-1 min-h-0 flex-1 overflow-y-auto">
                        {sections.map((section, sectionIndex) => (
                            <div key={section.title ?? sectionIndex} role="group" aria-label={section.title}>
                                {section.title ? (
                                    <div role="presentation" className="px-3 pb-1 pt-2.5 text-[12px] font-semibold text-[#999]">
                                        {section.title}
                                    </div>
                                ) : null}
                                {section.rows.map((row) => {
                                    const position = index++;
                                    return (
                                        <button
                                            key={row.key}
                                            id={`${listId}-${position}`}
                                            type="button"
                                            role="option"
                                            tabIndex={-1}
                                            aria-selected={!!row.selected}
                                            aria-disabled={row.disabled}
                                            onPointerMove={() => setActive(position)}
                                            onClick={row.run}
                                            className={`${ROW_CLASSES} ${row.disabled ? 'cursor-default' : 'cursor-pointer'} ${row.selected ? 'is-chosen' : position === activeIndex ? 'bg-white/8' : ''}`}
                                        >
                                            {row.kind === 'back' ? (
                                                <i className="fa-solid fa-arrow-left text-[11px]" aria-hidden="true"></i>
                                            ) : null}
                                            <span className="flex min-w-0 flex-1 flex-col">
                                                <span className={`truncate ${row.disabled ? 'text-[#999]' : 'font-semibold'}`}>
                                                    {row.label}
                                                </span>
                                                {row.detail ? (
                                                    <span className="truncate text-[12px] text-[#999]">{row.detail}</span>
                                                ) : null}
                                            </span>
                                            {row.meta ? (
                                                <span className="shrink-0 text-[12px] text-[#999]">{row.meta}</span>
                                            ) : null}
                                            {row.selected ? (
                                                <i className="fa-solid fa-check text-xs text-accent" aria-hidden="true"></i>
                                            ) : null}
                                            {row.kind === 'group' ? (
                                                <i className="fa-solid fa-chevron-right text-[10px] text-[#999]" aria-hidden="true"></i>
                                            ) : null}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                        {searching && !hits.length ? (
                            <p className="px-3 py-1 text-[12px] text-[#999]">Try a shorter name.</p>
                        ) : null}
                    </div>
                    {variant === 'topbar' && current ? (
                        <button
                            type="button"
                            aria-pressed={isDefault}
                            onClick={() => {
                                const next = isDefault ? null : current.psgc;
                                saveDefaultPlace(next);
                                setDefaultPsgc(next);
                            }}
                            className="mt-1 flex min-h-11 w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-[10px] border-t border-white/10 px-3 text-left text-[12.5px] text-[#ddd] hover:bg-white/6"
                        >
                            <i
                                className={`${isDefault ? 'fa-solid text-accent' : 'fa-regular'} fa-star`}
                                aria-hidden="true"
                            ></i>
                            <span className="truncate">
                                {isDefault ? `${current.name} opens by default` : `Always open ${current.name} first`}
                            </span>
                        </button>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

/** Top bar selector bound to the global city. */
export default function CitySelector() {
    const { selected, setSelected } = useCity();
    return <PlacePicker id="cityFilter" label="Location" value={selected} onSelect={setSelected} />;
}
