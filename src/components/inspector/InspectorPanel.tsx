import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { useCity } from '../../contexts/CityContext';
import { formatCanopyChange, formatPopulation } from '../../utils/decisionData';
import { SEVERITY_DOTS } from '../../utils/toneClasses';

/* ==========================
   INSPECTOR PANEL — real barangay dossier beside the heat map.
   Every environmental number comes from the latest hotspot snapshot.
   Values the pilot does not have (air temperature, humidity, hourly LST)
   are shown as unavailable, never invented.
========================== */

function SectionTitle({
    icon,
    children,
    action,
}: {
    icon: string;
    children: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div className="mb-[12px] flex items-center justify-between gap-3">
            <h4 className="flex min-w-0 items-center gap-[7px] text-[11.5px] font-semibold uppercase tracking-[.12em] text-[#999]">
                <i className={`fa-solid ${icon} text-[11.5px] text-[#777]`} aria-hidden="true"></i>
                {children}
            </h4>
            {action}
        </div>
    );
}

function Condition({
    icon,
    value,
    label,
    tone = 'neutral',
}: {
    icon: string;
    value: string;
    label: string;
    tone?: 'neutral' | 'sky' | 'gold';
}) {
    const toneClass = { neutral: 'text-[#888]', sky: 'text-sky', gold: 'text-gold' }[tone];
    return (
        <div className="min-w-0 px-[12px] py-[10px]">
            <div className="flex items-center gap-[6px]">
                <i className={`fa-solid ${icon} text-[11px] ${toneClass}`} aria-hidden="true"></i>
                <span className="text-[13.5px] font-semibold leading-none tabular-nums">{value}</span>
            </div>
            <span className="mt-[6px] block truncate text-[11.5px] text-[#888]">{label}</span>
        </div>
    );
}

function MetricBar({
    label,
    value,
    unit,
    verdict,
    tone,
}: {
    label: string;
    value: number;
    unit: string;
    verdict: string;
    tone: 'red' | 'orange' | 'green';
}) {
    const barColor = {
        red: 'bg-[#ff2d55]',
        orange: 'bg-[#ff8c42]',
        green: 'bg-mint',
    }[tone];
    const verdictColor = {
        red: 'text-[#ff5577]',
        orange: 'text-orange',
        green: 'text-mint',
    }[tone];
    return (
        <div>
            <div className="mb-[7px] flex items-baseline justify-between gap-3">
                <span className="min-w-0 text-[13px] text-[#ccc]">{label}</span>
                <span className="flex shrink-0 items-baseline gap-[7px] text-[13px] font-semibold tabular-nums">
                    {value}
                    {unit}
                    <span
                        className={`text-[10.5px] font-semibold uppercase tracking-[.06em] ${verdictColor}`}
                    >
                        {verdict}
                    </span>
                </span>
            </div>
            <div className="h-[5px] overflow-hidden rounded-full bg-white/8">
                <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
                ></div>
            </div>
        </div>
    );
}

const PRIMARY_BTN_CLASSES =
    'flex h-[42px] w-full cursor-pointer items-center justify-center gap-[7px] whitespace-nowrap rounded-[11px] border-none bg-gradient-to-r from-primary to-accent px-[10px] text-[12px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)]';
const SECONDARY_BTN_CLASSES =
    'flex h-[42px] w-full cursor-pointer items-center justify-center gap-[7px] whitespace-nowrap rounded-[11px] border border-white/[.14] bg-white/5 px-[10px] text-[12px] font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-white/9';

interface InspectorPanelProps {
    /** Controlled selection from the heat-map border layer. */
    selectedName?: string | null;
    /** Called when the inspector changes the selected barangay. */
    onSelect?: (name: string) => void;
}

export default function InspectorPanel({
    selectedName,
    onSelect,
}: InspectorPanelProps = {}) {
    const { selected: city } = useCity();
    const navigate = useNavigate();
    const fetcher = useCallback(() => api.getHotspotSnapshot(city), [city]);
    const resource = useApiResource(fetcher);
    const snapshot = resource.data;
    const [internalSelected, setInternalSelected] = useState<string | null>(null);
    const selected = selectedName ?? internalSelected;
    const choose = onSelect ?? setInternalSelected;

    useEffect(() => {
        if (!snapshot || selectedName != null) return;
        setInternalSelected((current) => {
            if (current && snapshot.barangays.some((b) => b.name === current)) {
                return current;
            }
            return snapshot.items[0]?.name ?? snapshot.barangays[0]?.name ?? null;
        });
    }, [snapshot, selectedName]);

    const selectedBarangay =
        snapshot?.barangays.find((b) => b.name === selected) ?? null;
    const recommendations =
        snapshot?.recommendations.filter(
            (rec) => rec.barangay === selectedBarangay?.name,
        ) ?? [];
    const risk =
        selectedBarangay?.severity === 'critical'
            ? { label: 'Extreme caution', className: 'bg-[#ff2d55]/15 text-[#ff5577]' }
            : selectedBarangay?.severity === 'high'
              ? { label: 'High heat', className: 'bg-[#ff8c42]/15 text-orange' }
              : selectedBarangay?.severity === 'moderate'
                ? { label: 'Moderate heat', className: 'bg-[#ffd23f]/12 text-gold' }
                : { label: 'Below hotspot threshold', className: 'bg-white/8 text-[#aaa]' };

    return (
        <aside
            aria-labelledby="inspector-title"
            className="relative flex h-full min-h-0 w-full flex-col"
        >
            <div className="flex h-[48px] shrink-0 items-center justify-between gap-3 border-b border-white/8 px-[18px] min-[1100px]:h-[60px]">
                <div className="flex min-w-0 items-center gap-[8px]">
                    <h2 id="inspector-title" className="text-[13px] font-semibold">
                        Inspector
                    </h2>
                    <span className="shrink-0 rounded-full border border-white/10 bg-white/[.04] px-[8px] py-[2px] text-[10px] font-semibold uppercase tracking-[.07em] text-[#999]">
                        Satellite hotspot
                    </span>
                </div>
            </div>

            <div
                id="inspector-body"
                className="inspector-scroll flex min-h-0 flex-1 select-text flex-col overflow-y-auto px-[18px] pb-[18px] pt-[16px] max-[1099px]:overflow-visible min-[700px]:max-[1099px]:grid min-[700px]:max-[1099px]:grid-cols-2 min-[700px]:max-[1099px]:gap-x-[20px]"
            >
                {resource.error ? (
                    <div className="flex flex-col items-center gap-2 py-12 text-center">
                        <i className="fa-solid fa-triangle-exclamation text-[22px] text-[#ffb03a]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            No real snapshot available
                        </p>
                        <p className="max-w-[34ch] text-[12px] leading-[1.6] text-[#888]">
                            Inspector values are unavailable, not estimated.
                        </p>
                    </div>
                ) : resource.loading || !snapshot || !selectedBarangay ? (
                    <div className="py-10 text-center text-[13px] text-[#888]">
                        Loading the real hotspot snapshot…
                    </div>
                ) : (
                    <>
                        <section
                            className="min-[700px]:max-[1099px]:col-span-2"
                            aria-labelledby="inspector-area"
                        >
                            <div className="flex items-start justify-between gap-[12px]">
                                <div className="min-w-0">
                                    <h3
                                        id="inspector-area"
                                        className="text-[15px] font-semibold leading-tight"
                                    >
                                        {selectedBarangay.name}
                                    </h3>
                                    <p className="mt-[3px] text-[12px] text-[#888]">
                                        {city} · {snapshot.meta.period_start} to{' '}
                                        {snapshot.meta.period_end}
                                    </p>
                                </div>
                                <span
                                    className={`mt-[1px] shrink-0 rounded-full px-[9px] py-[4px] text-[10px] font-bold uppercase tracking-[.07em] ${risk.className}`}
                                >
                                    {risk.label}
                                </span>
                            </div>

                            <div className="mt-[15px] flex flex-wrap items-end gap-x-[20px] gap-y-[10px]">
                                <div>
                                    <div className="flex items-baseline gap-[5px]">
                                        <span className="font-mono text-[40px] font-bold leading-none tracking-[-.02em] tabular-nums">
                                            {selectedBarangay.p90_lst != null
                                                ? selectedBarangay.p90_lst.toFixed(1)
                                                : '—'}
                                        </span>
                                        <span className="text-[20px] font-semibold leading-none text-[#ccc]">
                                            °C
                                        </span>
                                    </div>
                                    <span className="mt-[7px] block text-[11px] text-[#888]">
                                        p90 surface temperature
                                    </span>
                                </div>
                                <div className="pb-[2px]">
                                    <span className="text-[15px] font-semibold tabular-nums text-[#ccc]">
                                        {selectedBarangay.valid_pixel_pct.toFixed(0)}%
                                    </span>
                                    <span className="mt-[6px] block text-[11px] text-[#888]">
                                        clear-sky pixels
                                    </span>
                                </div>
                            </div>

                            <p className="mt-[13px] flex items-start gap-[6px] text-[11.5px] leading-snug text-[#888]">
                                <i
                                    className="fa-solid fa-satellite mt-[2px] text-[10px]"
                                    aria-hidden="true"
                                ></i>
                                <span>
                                    MODIS 1 km p90 · {selectedBarangay.valid_pixels} valid
                                    pixel{selectedBarangay.valid_pixels === 1 ? '' : 's'} ·{' '}
                                    {selectedBarangay.sample_confidence} sample ·{' '}
                                    <span className="text-[#aaa]">not a sensor reading</span>
                                </span>
                            </p>
                        </section>

                        <div className="mt-[14px] grid grid-cols-3 divide-x divide-white/6 rounded-[12px] border border-white/6 bg-white/[.03] min-[700px]:max-[1099px]:col-span-2">
                            <Condition
                                icon="fa-tree"
                                value={`${Math.round(selectedBarangay.tree_cover_pct)}%`}
                                label="Tree cover 2021"
                                tone="sky"
                            />
                            <Condition
                                icon="fa-building"
                                value={`${Math.round(selectedBarangay.built_pct)}%`}
                                label="Built-up"
                                tone="gold"
                            />
                            <Condition
                                icon="fa-temperature-half"
                                value={
                                    selectedBarangay.trend == null
                                        ? '—'
                                        : `${selectedBarangay.trend >= 0 ? '+' : '−'}${Math.abs(selectedBarangay.trend).toFixed(1)}°C`
                                }
                                label="vs previous 8-day"
                            />
                        </div>

                        <section className="mt-[18px] min-w-0 border-t border-white/8 pt-[15px]">
                            <SectionTitle icon="fa-temperature-half">
                                Hourly surface temperature
                            </SectionTitle>
                            <div className="flex h-[104px] flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed border-white/10 bg-white/[.02] px-4 text-center">
                                <p className="text-[12.5px] font-semibold text-[#ccc]">
                                    Not available
                                </p>
                                <p className="text-[11.5px] leading-[1.5] text-[#888]">
                                    This pilot uses an 8-day composite, not an hourly time
                                    series.
                                </p>
                            </div>
                        </section>

                        <section className="mt-[18px] min-w-0 border-t border-white/8 pt-[15px]">
                            <SectionTitle icon="fa-map-location-dot">
                                Key drivers
                            </SectionTitle>
                            <div className="flex flex-col gap-[13px]">
                                <MetricBar
                                    label="Tree canopy coverage (2021 ref)"
                                    value={selectedBarangay.tree_cover_pct}
                                    unit="%"
                                    verdict={
                                        selectedBarangay.tree_cover_pct < 18
                                            ? 'Low'
                                            : selectedBarangay.tree_cover_pct < 30
                                              ? 'Moderate'
                                              : 'High'
                                    }
                                    tone={
                                        selectedBarangay.tree_cover_pct < 18
                                            ? 'red'
                                            : selectedBarangay.tree_cover_pct < 30
                                              ? 'orange'
                                              : 'green'
                                    }
                                />
                                <MetricBar
                                    label="Impervious surface"
                                    value={selectedBarangay.built_pct}
                                    unit="%"
                                    verdict={
                                        selectedBarangay.built_pct >= 70
                                            ? 'High'
                                            : selectedBarangay.built_pct >= 40
                                              ? 'Moderate'
                                              : 'Low'
                                    }
                                    tone={
                                        selectedBarangay.built_pct >= 70
                                            ? 'red'
                                            : selectedBarangay.built_pct >= 40
                                              ? 'orange'
                                              : 'green'
                                    }
                                />
                                <div className="flex items-center justify-between gap-3 border-t border-white/6 pt-[11px]">
                                    <span className="flex min-w-0 items-center gap-[7px] text-[12.5px] text-[#aaa]">
                                        <i
                                            className="fa-solid fa-people-group text-[11px] text-sky"
                                            aria-hidden="true"
                                        ></i>
                                        Residents exposed
                                    </span>
                                    <span
                                        className="shrink-0 text-[12px] font-medium tabular-nums text-[#ccc]"
                                        title="WorldPop 2020 estimate; area-based, not a health-risk estimate"
                                    >
                                        {selectedBarangay.population != null
                                            ? formatPopulation(selectedBarangay.population)
                                            : 'Unavailable'}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-3 border-t border-white/6 pt-[11px]">
                                    <span className="flex min-w-0 items-center gap-[7px] text-[12.5px] text-[#aaa]">
                                        <i
                                            className="fa-solid fa-satellite text-[11px] text-mint"
                                            aria-hidden="true"
                                        ></i>
                                        Canopy proxy {snapshot.summary.canopy_series?.baseline_year ?? 2021}→
                                        {String(
                                            snapshot.summary.canopy_series?.latest_year ?? 2026,
                                        ).slice(2)}
                                    </span>
                                    <span
                                        className="shrink-0 text-[12px] font-medium tabular-nums text-[#ccc]"
                                        title="Sentinel-2 dry-season canopy proxy (2021 baseline to latest year); screening estimate, not verified loss or gain"
                                    >
                                        {formatCanopyChange(
                                            selectedBarangay.canopy_proxy_change_pp,
                                        )}
                                    </span>
                                </div>
                            </div>
                        </section>

                        <section className="mt-[18px] min-w-0 border-t border-white/8 pt-[15px]">
                            <SectionTitle icon="fa-lightbulb">
                                Recommended actions
                            </SectionTitle>
                            {recommendations.length > 0 ? (
                                <div className="flex flex-col gap-[11px]">
                                    {recommendations.map((rec) => (
                                        <div key={rec.id} className="flex items-start gap-[10px]">
                                            <span className="mt-[1px] flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] bg-white/[.05] text-[11px] text-[#ccc]">
                                                <i
                                                    className={`fa-solid ${
                                                        rec.category === 'tree-canopy'
                                                            ? 'fa-tree'
                                                            : 'fa-building'
                                                    }`}
                                                    aria-hidden="true"
                                                ></i>
                                            </span>
                                            <div className="min-w-0">
                                                <strong className="block text-[13px] font-medium leading-[1.45]">
                                                    {rec.action}
                                                </strong>
                                                <small className="mt-[3px] block text-[11.5px] leading-[1.5] text-[#888]">
                                                    {rec.note}
                                                </small>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-[12px] leading-[1.6] text-[#888]">
                                    No rule-based recommendation for this barangay in the
                                    current snapshot.
                                </p>
                            )}
                        </section>

                        <section className="mt-[18px] min-w-0 border-t border-white/8 pt-[15px]">
                            <SectionTitle
                                icon="fa-fire-flame-curved"
                                action={
                                    <Link
                                        to="/hotspots"
                                        className="text-[12px] font-medium text-[#888] transition hover:text-white"
                                    >
                                        View all
                                    </Link>
                                }
                            >
                                Top hotspots
                            </SectionTitle>
                            <ul className="-mx-[8px] flex flex-col">
                                {snapshot.items.slice(0, 5).map((hotspot, i) => (
                                    <li key={hotspot.name}>
                                        <button
                                            type="button"
                                            title={`Inspect ${hotspot.name}`}
                                            aria-label={`Inspect ${hotspot.name}`}
                                            onClick={() => choose(hotspot.name)}
                                            className={`group flex w-full cursor-pointer items-center gap-[9px] rounded-[8px] px-[8px] py-[6px] text-left transition duration-200 hover:bg-white/[.04] ${
                                                hotspot.name === selectedBarangay.name
                                                    ? 'bg-white/[.05]'
                                                    : ''
                                            }`}
                                        >
                                            <span className="w-[11px] shrink-0 text-[11px] font-semibold tabular-nums text-[#888]">
                                                {i + 1}
                                            </span>
                                            <span
                                                className={`h-[6px] w-[6px] shrink-0 rounded-full ${SEVERITY_DOTS[hotspot.severity]}`}
                                            ></span>
                                            <span className="min-w-0 flex-1 truncate text-[13px] text-[#ccc]">
                                                {hotspot.name}
                                            </span>
                                            <span className="shrink-0 text-[13px] font-semibold tabular-nums">
                                                {hotspot.temp.toFixed(1)}°
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <section className="mt-[18px] min-w-0 border-t border-white/8 pt-[15px]">
                            <SectionTitle icon="fa-list">
                                Inspect another barangay
                            </SectionTitle>
                            <select
                                aria-label="Inspect another barangay"
                                value={selectedBarangay.name}
                                onChange={(event) => choose(event.target.value)}
                                className="h-[38px] w-full cursor-pointer rounded-[10px] border border-white/10 bg-white/[.04] px-3 text-[12.5px] text-[#ddd] outline-none transition hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-white/35"
                            >
                                {snapshot.barangays
                                    .filter((b) => b.p90_lst != null)
                                    .sort((a, b) => (b.p90_lst ?? 0) - (a.p90_lst ?? 0))
                                    .map((b) => (
                                        <option key={b.name} value={b.name}>
                                            {b.name} · {(b.p90_lst ?? 0).toFixed(1)}°C
                                        </option>
                                    ))}
                            </select>
                        </section>
                    </>
                )}
            </div>

            <div className="shrink-0 border-t border-white/8 bg-white/[.03] p-[12px]">
                <div className="grid grid-cols-2 gap-[8px]">
                    <button
                        type="button"
                        onClick={() => navigate('/reports/new')}
                        className={PRIMARY_BTN_CLASSES}
                    >
                        <i className="fa-solid fa-file-lines" aria-hidden="true"></i>
                        Generate Heat Report
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate('/mitigation')}
                        className={SECONDARY_BTN_CLASSES}
                    >
                        <i className="fa-solid fa-bullseye" aria-hidden="true"></i>
                        View Mitigation Plan
                    </button>
                </div>
            </div>
        </aside>
    );
}
