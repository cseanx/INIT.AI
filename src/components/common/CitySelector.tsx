import { useEffect, useMemo, useRef, useState } from 'react';
import {
    CITY_CONFIG,
    CITY_NAMES,
    PILOT_REGION_ORDER,
    PILOT_REGIONS,
    useCity,
} from '../../contexts/CityContext';

const TRIGGER_CLASSES =
    'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] border border-white/8 bg-white/5 p-[10px] text-[12.5px] text-white transition-all duration-200 hover:bg-white/8 sm:gap-3 sm:rounded-[16px] sm:p-[14px_18px] sm:text-[13.5px] min-[900px]:min-h-0';

const MENU_CLASSES =
    'city-menu absolute right-0 top-full z-50 mt-2 flex max-h-[360px] min-w-[230px] flex-col gap-0.5 overflow-hidden rounded-[14px] border border-white/10 bg-[#101010]/95 p-[6px] shadow-[0_16px_40px_rgba(0,0,0,.55)] backdrop-blur-2xl';

const OPTION_CLASSES =
    'flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-between gap-3 rounded-[10px] p-[10px_12px] text-left text-[13px] text-[#ddd] transition duration-200 hover:bg-white/6 hover:text-white';

/** Glassmorphism city selector — reads/writes global CityContext for every pilot LGU. */
export default function CitySelector() {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const { selected, setSelected } = useCity();
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function onDocumentClick(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }
        function onKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                setOpen(false);
            }
        }
        document.addEventListener('click', onDocumentClick);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('click', onDocumentClick);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    useEffect(() => {
        if (!open) setQuery('');
    }, [open]);

    const filtered = useMemo(() => {
        const term = query.trim().toLowerCase();
        if (!term) return CITY_NAMES;
        return CITY_NAMES.filter((city) => city.toLowerCase().includes(term));
    }, [query]);

    const groups = useMemo(
        () =>
            PILOT_REGION_ORDER.map((region) => ({
                region,
                cities: filtered.filter(
                    (city) => CITY_CONFIG[city].region === region,
                ),
            })).filter((group) => group.cities.length > 0),
        [filtered],
    );

    return (
        <div className="relative" ref={ref}>
            <button
                id="cityFilter"
                type="button"
                className={TRIGGER_CLASSES}
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={`Location: ${selected}`}
            >
                <i className="fa-solid fa-city hidden text-[12px] text-accent sm:inline"></i>
                <span>{selected}</span>
                <i
                    className={`fa-solid fa-chevron-down text-xs text-[#888] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                ></i>
            </button>

            {open ? (
                <div
                    className={MENU_CLASSES}
                    role="listbox"
                    aria-label="Pilot cities and municipalities"
                >
                    <div className="relative mb-1 shrink-0">
                        <i
                            className="fa-solid fa-magnifying-glass pointer-events-none absolute left-[10px] top-1/2 -translate-y-1/2 text-[10px] text-[#777]"
                            aria-hidden="true"
                        ></i>
                        <input
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search city or municipality…"
                            aria-label="Search location"
                            autoFocus
                            className="min-h-11 w-full rounded-[10px] border border-white/8 bg-white/[.04] py-[8px] pl-[28px] pr-[8px] text-[12.5px] text-white outline-none placeholder:text-[#777] focus:border-primary"
                        />
                    </div>
                    <div className="flex min-h-0 flex-col gap-0.5 overflow-y-auto">
                        {groups.map(({ region, cities }) => (
                            <div
                                key={region}
                                role="group"
                                aria-label={PILOT_REGIONS[region].label}
                                className="flex flex-col gap-0.5"
                            >
                                <span
                                    role="presentation"
                                    className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[.08em] text-[#888]"
                                >
                                    {PILOT_REGIONS[region].label}
                                </span>
                                {cities.map((city) => {
                                    const isSelected = city === selected;
                                    return (
                                        <button
                                            key={city}
                                            type="button"
                                            role="option"
                                            aria-selected={isSelected}
                                            className={`${OPTION_CLASSES} ${isSelected ? 'text-white' : ''}`}
                                            onClick={() => {
                                                setSelected(city);
                                                setOpen(false);
                                            }}
                                        >
                                            <span>{city}</span>
                                            {isSelected ? (
                                                <i className="fa-solid fa-check text-xs text-accent"></i>
                                            ) : null}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                        {filtered.length === 0 ? (
                            <span className="px-3 py-2 text-[12px] text-[#888]">
                                No pilot LGU matches
                            </span>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
