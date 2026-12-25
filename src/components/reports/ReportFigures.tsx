import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { BarangayBoundaries } from '../map/barangayBorders';
import type { HotspotSnapshot, ResolvedTheme, SnapshotBarangay } from '../../types';
import { usePreferences } from '../../preferences/PreferencesContext';
import { chartTheme } from '../../utils/chartTheme';
import {
    ATLAS_SEVERITY_COLOR,
    atlasColorForValue,
    atlasGradientCss,
    formatAtlasNumber,
    formatAtlasPeriod,
} from '../../utils/atlas';
import {
    projectCityBoundaries,
    scatterFit,
    type ProjectedCityMap,
} from '../../utils/reportFigures';

/* ==========================
   REPORT FIGURES
   Print-safe, theme-aware SVG figures from the report's pinned snapshot:
   city maps, severity mix, canopy/heat scatter, and top priority barangays.
========================== */

type MapMetric = 'lst' | 'canopy';
type SeverityKey = 'critical' | 'high' | 'moderate' | 'low';

const SEVERITY_ROWS: Array<{
    key: SeverityKey;
    label: string;
    color: string;
}> = [
    { key: 'critical', label: 'Critical', color: ATLAS_SEVERITY_COLOR.critical },
    { key: 'high', label: 'High', color: ATLAS_SEVERITY_COLOR.high },
    { key: 'moderate', label: 'Moderate', color: ATLAS_SEVERITY_COLOR.moderate },
    { key: 'low', label: 'Below threshold', color: ATLAS_SEVERITY_COLOR.low },
];

function isNumber(value: number | null | undefined): value is number {
    return value != null && Number.isFinite(value);
}

/** Measure a container's content width so SVG chart text stays legible on
 *  narrow screens instead of shrinking with a fixed desktop viewBox. */
function useContainerWidth<T extends HTMLElement>(fallback: number) {
    const ref = useRef<T | null>(null);
    const [width, setWidth] = useState(fallback);
    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const update = () => {
            const next = Math.round(element.clientWidth);
            if (next > 0) setWidth(next);
        };
        update();
        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', update);
            return () => window.removeEventListener('resize', update);
        }
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}

function valueDomain(values: number[], fallback: [number, number]): [number, number] {
    if (!values.length) return fallback;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const value of values) {
        if (value < min) min = value;
        if (value > max) max = value;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return fallback;
    if (min === max) return [min - 0.5, max + 0.5];
    return [min, max];
}

export function FigureNotice({ text }: { text: string }) {
    return (
        <div
            role="status"
            className="flex items-start gap-[10px] rounded-[12px] border border-dashed border-white/12 bg-white/[.02] p-[14px_16px] text-[12.5px] leading-relaxed text-[#999]"
        >
            <i
                className="fa-solid fa-circle-info mt-[2px] text-[12px]"
                aria-hidden="true"
            ></i>
            <span>{text}</span>
        </div>
    );
}

export function FiguresSkeleton({ variant }: { variant: 'maps' | 'charts' }) {
    if (variant === 'maps') {
        return (
            <div
                className="grid gap-5 md:grid-cols-2"
                aria-busy="true"
                aria-label="Loading map figures"
            >
                {[0, 1].map((index) => (
                    <div key={index} className="animate-pulse">
                        <div className="h-[14px] w-[38%] rounded-full bg-white/[.07]" />
                        <div className="mt-2 h-[10px] w-[24%] rounded-full bg-white/[.04]" />
                        <div className="mt-3 aspect-[16/10] rounded-[14px] border border-white/6 bg-white/[.03]" />
                        <div className="mt-3 h-[5px] w-full rounded-full bg-white/[.05]" />
                        <div className="mt-2 h-[10px] w-[62%] rounded-full bg-white/[.04]" />
                    </div>
                ))}
            </div>
        );
    }
    return (
        <div
            className="flex flex-col gap-5"
            aria-busy="true"
            aria-label="Loading chart figures"
        >
            <div className="animate-pulse">
                <div className="h-[14px] w-[30%] rounded-full bg-white/[.07]" />
                <div className="mt-3 h-[14px] w-full rounded-full bg-white/[.05]" />
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[0, 1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className="h-[12px] w-[70%] rounded-full bg-white/[.04]"
                        />
                    ))}
                </div>
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
                {[0, 1].map((index) => (
                    <div key={index} className="animate-pulse">
                        <div className="h-[14px] w-[46%] rounded-full bg-white/[.07]" />
                        <div className="mt-3 aspect-[16/10] rounded-[14px] border border-white/6 bg-white/[.03]" />
                    </div>
                ))}
            </div>
        </div>
    );
}

function FigureProvenance({
    snapshot,
    unpinned,
}: {
    snapshot: HotspotSnapshot;
    unpinned: boolean;
}) {
    const hash = snapshot.meta.snapshot_hash;
    return (
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] leading-relaxed">
            {unpinned ? (
                <>
                    <span className="inline-flex items-center gap-[6px] rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-[9px] py-[3px] text-[#ffb03a]">
                        <i
                            className="fa-solid fa-triangle-exclamation text-[10px]"
                            aria-hidden="true"
                        ></i>
                        Unpinned report
                    </span>{' '}
                    <span className="text-[#999]">
                        Figures show the latest {snapshot.meta.city} snapshot (
                        {formatAtlasPeriod(
                            snapshot.meta.period_start,
                            snapshot.meta.period_end,
                        )}
                        {hash ? ` · ${hash.slice(0, 12)}` : ''}), not a pinned
                        version.
                    </span>
                </>
            ) : (
                <span className="inline-flex items-center gap-[6px] text-[#888]">
                    <i
                        className="fa-solid fa-satellite text-[10.5px] text-accent"
                        aria-hidden="true"
                    ></i>
                    Snapshot{' '}
                    {formatAtlasPeriod(
                        snapshot.meta.period_start,
                        snapshot.meta.period_end,
                    )}
                    {hash ? (
                        <>
                            {' '}
                            ·{' '}
                            <code className="font-mono text-[11px] text-[#aaa]">
                                {hash.slice(0, 12)}
                            </code>
                        </>
                    ) : null}
                </span>
            )}
        </div>
    );
}

interface MapFigureProps {
    metric: MapMetric;
    title: string;
    subtitle: string;
    city: string;
    snapshot: HotspotSnapshot;
    projected: ProjectedCityMap;
    rowsByPsgc: Map<string, SnapshotBarangay>;
    highlightNames: Set<string>;
    resolvedTheme: ResolvedTheme;
    patternId: string;
}

function MapFigure({
    metric,
    title,
    subtitle,
    city,
    snapshot,
    projected,
    rowsByPsgc,
    highlightNames,
    resolvedTheme,
    patternId,
}: MapFigureProps) {
    const values = snapshot.barangays
        .map((row) => (metric === 'lst' ? row.p90_lst : row.tree_cover_pct))
        .filter(isNumber);
    const domain: [number, number] =
        metric === 'lst'
            ? valueDomain(values, [30, 40])
            : [0, Math.max(40, Math.ceil((values.length ? Math.max(...values) : 40) / 10) * 10)];
    const highlightFeatures = projected.features.filter(
        (feature) => highlightNames.has(feature.name.trim().toLowerCase()),
    );
    const noDataFill = `url(#${patternId}-nodata)`;
    const stroke = resolvedTheme === 'light' ? 'rgba(18,24,34,.45)' : 'rgba(5,7,11,.55)';
    const highlightStroke = resolvedTheme === 'light' ? '#181a20' : '#ffffff';

    function valueFor(row: SnapshotBarangay | undefined): number | null {
        if (!row) return null;
        return metric === 'lst' ? row.p90_lst : row.tree_cover_pct;
    }

    function fillFor(value: number | null): string {
        if (value == null || !Number.isFinite(value)) return noDataFill;
        return atlasColorForValue(metric, value, domain);
    }

    function titleFor(featureName: string, row: SnapshotBarangay | undefined): string {
        const value = valueFor(row);
        if (metric === 'lst') {
            return value == null
                ? `${featureName} — no clear-sky reading`
                : `${featureName} — ${value.toFixed(1)}°C p90${row?.severity ? ` · ${row.severity}` : ' · below threshold'}`;
        }
        return value == null
            ? `${featureName} — canopy unavailable`
            : `${featureName} — ${formatAtlasNumber(value)}% tree cover`;
    }

    const legendMin = metric === 'lst' ? `${domain[0].toFixed(1)}°` : `${domain[0]}%`;
    const legendMax = metric === 'lst' ? `${domain[1].toFixed(1)}°` : `${domain[1]}%`;
    const legendMid =
        metric === 'lst'
            ? `${((domain[0] + domain[1]) / 2).toFixed(1)}°`
            : `${Math.round((domain[0] + domain[1]) / 2)}%`;
    const summary =
        metric === 'lst'
            ? `City mean ${snapshot.summary.mean_p90_c.toFixed(1)}°C p90 · ${snapshot.summary.with_data_count} of ${snapshot.summary.barangay_count} barangays with a clear-sky reading.`
            : `City mean ${snapshot.summary.canopy_mean_pct.toFixed(1)}% tree cover · ${snapshot.summary.built_mean_pct.toFixed(1)}% built-up (ESA WorldCover 2021).`;
    const ariaLabel =
        metric === 'lst'
            ? `Barangay surface heat map of ${city}: p90 land-surface temperature from ${domain[0].toFixed(1)} to ${domain[1].toFixed(1)} degrees Celsius.`
            : `Barangay tree-cover map of ${city}: canopy cover from ${domain[0]}% to ${domain[1]}%.`;

    return (
        <figure className="report-figure min-w-0">
            <figcaption className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h5 className="text-[12.5px] font-semibold text-white">{title}</h5>
                <span className="text-[10.5px] font-medium uppercase tracking-[.08em] text-[#888]">
                    {subtitle}
                </span>
            </figcaption>
            <div className="overflow-hidden rounded-[14px] border border-white/6 bg-white/[.02] p-2">
                <svg
                    viewBox={`0 0 ${projected.width} ${projected.height}`}
                    role="img"
                    aria-label={ariaLabel}
                    className="report-map-svg block h-auto w-full"
                >
                    <title>{`${title} — ${city}`}</title>
                    <defs>
                        <pattern
                            id={`${patternId}-nodata`}
                            width="7"
                            height="7"
                            patternUnits="userSpaceOnUse"
                            patternTransform="rotate(45)"
                        >
                            <rect
                                width="7"
                                height="7"
                                fill={resolvedTheme === 'light' ? '#e2e5ea' : '#242832'}
                            />
                            <line
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="7"
                                stroke={resolvedTheme === 'light' ? '#c6cad3' : '#363b47'}
                                strokeWidth="2"
                            />
                        </pattern>
                    </defs>
                    <g>
                        {projected.features.map((feature) => {
                            const row = rowsByPsgc.get(feature.psgc);
                            const value = valueFor(row);
                            return (
                                <path
                                    key={feature.psgc || feature.name}
                                    d={feature.d}
                                    fill={fillFor(value)}
                                    fillRule="evenodd"
                                    stroke={stroke}
                                    strokeWidth="0.55"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                >
                                    <title>{titleFor(feature.name, row)}</title>
                                </path>
                            );
                        })}
                    </g>
                    {highlightFeatures.length ? (
                        <g aria-hidden="true">
                            {highlightFeatures.map((feature) => (
                                <path
                                    key={`outline-${feature.psgc || feature.name}`}
                                    className="report-map-highlight"
                                    d={feature.d}
                                    fill="none"
                                    fillRule="evenodd"
                                    stroke={highlightStroke}
                                    strokeWidth="1.6"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                />
                            ))}
                        </g>
                    ) : null}
                </svg>
            </div>
            <div className="mt-3">
                <div className="flex items-center justify-between text-[10.5px] tabular-nums text-[#999]">
                    <span>{legendMin}</span>
                    <span>{legendMid}</span>
                    <span>{legendMax}</span>
                </div>
                <div
                    className="mt-1.5 h-[5px] rounded-full"
                    style={{ background: atlasGradientCss(metric) }}
                    aria-hidden="true"
                />
                <p className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                    {summary}
                    {metric === 'lst' && snapshot.summary.no_data_count > 0 ? (
                        <> Grey pattern marks {snapshot.summary.no_data_count} barangays with no clear-sky reading.</>
                    ) : null}
                </p>
            </div>
        </figure>
    );
}

export function ReportMaps({
    city,
    snapshot,
    boundaries,
    highlightedAreas = [],
    loading,
    unavailableReason,
    unpinned = false,
}: {
    city: string;
    snapshot: HotspotSnapshot | null;
    boundaries: BarangayBoundaries | null;
    highlightedAreas?: string[];
    loading: boolean;
    unavailableReason?: string | null;
    unpinned?: boolean;
}) {
    const patternId = useId();
    const { resolvedTheme } = usePreferences();
    const projected = useMemo(
        () => projectCityBoundaries(boundaries),
        [boundaries],
    );
    const rowsByPsgc = useMemo(
        () =>
            new Map(
                (snapshot?.barangays ?? []).map((row) => [String(row.psgc), row]),
            ),
        [snapshot],
    );
    const highlightNames = useMemo(
        () =>
            new Set(
                highlightedAreas
                    .map((name) => name.trim().toLowerCase())
                    .filter(Boolean),
            ),
        [highlightedAreas],
    );

    if (loading) return <FiguresSkeleton variant="maps" />;
    if (unavailableReason || !snapshot || !projected) {
        return (
            <FigureNotice
                text={
                    unavailableReason ??
                    `Map figures are unavailable for ${city}; no real boundary geometry was loaded.`
                }
            />
        );
    }

    return (
        <div>
            <FigureProvenance snapshot={snapshot} unpinned={unpinned} />
            <div className="report-map-grid grid gap-5 md:grid-cols-2">
                <MapFigure
                    metric="lst"
                    title="Surface heat"
                    subtitle="P90 land-surface temperature · °C"
                    city={city}
                    snapshot={snapshot}
                    projected={projected}
                    rowsByPsgc={rowsByPsgc}
                    highlightNames={highlightNames}
                    resolvedTheme={resolvedTheme}
                    patternId={`${patternId}-heat`}
                />
                <MapFigure
                    metric="canopy"
                    title="Tree canopy (2021 ref)"
                    subtitle="WorldCover 2021 tree cover · % of land"
                    city={city}
                    snapshot={snapshot}
                    projected={projected}
                    rowsByPsgc={rowsByPsgc}
                    highlightNames={highlightNames}
                    resolvedTheme={resolvedTheme}
                    patternId={`${patternId}-canopy`}
                />
            </div>
            <p className="mt-4 text-[11.5px] leading-relaxed text-[#999]">
                1 km satellite pixels summarized to PSA/NAMRIA barangay polygons
                (indicative boundaries). These are zonal satellite readings, not
                barangay-level sensors.
                {highlightNames.size > 0
                    ? ' Outlined barangays are the report’s selected focus areas.'
                    : ''}
            </p>
        </div>
    );
}

function SeverityDistribution({ snapshot }: { snapshot: HotspotSnapshot }) {
    const counts = snapshot.summary.severity_counts;
    const total = Math.max(
        1,
        counts.critical + counts.high + counts.moderate + counts.low,
    );
    const thresholds = snapshot.summary.thresholds ?? snapshot.meta.thresholds ?? {};
    const copies = [
        ['Critical', thresholds.critical_p90_c],
        ['High', thresholds.high_p90_c],
        ['Moderate', thresholds.moderate_p90_c],
    ].filter((entry): entry is [string, number] => typeof entry[1] === 'number');
    const previous = snapshot.summary.previous;
    const hotspotDelta = previous
        ? snapshot.summary.hotspot_count - previous.hotspot_count
        : null;
    const meanDelta = previous
        ? snapshot.summary.mean_p90_c - previous.mean_p90_c
        : null;

    return (
        <figure className="report-figure min-w-0">
            <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h5 className="text-[12.5px] font-semibold text-white">
                    Severity distribution
                </h5>
                <span className="text-[10.5px] font-medium uppercase tracking-[.08em] text-[#888]">
                    {snapshot.summary.with_data_count} barangays with readings
                </span>
            </figcaption>
            <div
                className="flex h-[14px] w-full overflow-hidden rounded-full bg-white/[.06]"
                role="img"
                aria-label={`City-relative severity mix: ${counts.critical} critical, ${counts.high} high, ${counts.moderate} moderate, ${counts.low} below threshold.`}
            >
                {SEVERITY_ROWS.filter((row) => counts[row.key] > 0).map((row) => (
                    <span
                        key={row.key}
                        style={{
                            width: `${(counts[row.key] / total) * 100}%`,
                            background: row.color,
                        }}
                        title={`${row.label}: ${counts[row.key]}`}
                    />
                ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-4">
                {SEVERITY_ROWS.map((row) => {
                    const count = counts[row.key];
                    const pct = Math.round((count / total) * 100);
                    return (
                        <li
                            key={row.key}
                            className="flex items-baseline gap-2 text-[12px]"
                        >
                            <span
                                className="h-[7px] w-[7px] shrink-0 rounded-full"
                                style={{ background: row.color }}
                                aria-hidden="true"
                            ></span>
                            <span className="min-w-0 truncate text-[#bbb]">
                                {row.label}
                            </span>
                            <strong className="ml-auto tabular-nums text-white">
                                {count}
                            </strong>
                            <span className="w-[34px] text-right tabular-nums text-[11px] text-[#888]">
                                {pct}%
                            </span>
                        </li>
                    );
                })}
            </ul>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/6 pt-2.5 text-[11.5px] leading-relaxed text-[#888]">
                {copies.length ? (
                    <span>
                        City p90 thresholds:{' '}
                        {copies.map(([label, value]) => `${label} ≥ ${value.toFixed(1)}°C`).join(' · ')}.
                    </span>
                ) : null}
                {previous ? (
                    <span>
                        vs previous 8-day (
                        {formatAtlasPeriod(
                            previous.period_start,
                            previous.period_end,
                        )}
                        ): hotspots{' '}
                        {hotspotDelta != null && hotspotDelta >= 0 ? '+' : ''}
                        {hotspotDelta},
                        mean p90{' '}
                        {meanDelta != null && meanDelta >= 0 ? '+' : ''}
                        {meanDelta != null ? meanDelta.toFixed(1) : '—'}°C.
                    </span>
                ) : null}
            </div>
        </figure>
    );
}

function CanopyHeatScatter({
    snapshot,
    resolvedTheme,
}: {
    snapshot: HotspotSnapshot;
    resolvedTheme: ResolvedTheme;
}) {
    const [chartRef, measuredWidth] = useContainerWidth<HTMLDivElement>(560);
    const clipId = useId();
    const th = chartTheme(resolvedTheme);
    const data = useMemo(
        () =>
            snapshot.barangays.filter(
                (row) => isNumber(row.p90_lst) && Number.isFinite(row.tree_cover_pct),
            ),
        [snapshot],
    );
    const points = data.map((row) => ({
        x: row.tree_cover_pct,
        y: row.p90_lst as number,
        row,
    }));
    const fit = useMemo(
        () =>
            scatterFit(
                data.map((row) => ({
                    x: row.tree_cover_pct,
                    y: row.p90_lst as number,
                })),
            ),
        [data],
    );
    const width = Math.max(250, Math.min(560, measuredWidth));
    const compact = width < 420;
    const height = compact ? 250 : 340;
    const margin = compact
        ? { top: 12, right: 10, bottom: 36, left: 42 }
        : { top: 14, right: 16, bottom: 42, left: 48 };
    const plotW = width - margin.left - margin.right;
    const plotH = height - margin.top - margin.bottom;
    const tickFont = compact ? 10 : 10.5;
    const axisFont = compact ? 10.5 : 11;
    const pointRadius = compact ? 2.5 : 3.1;

    const xMax = Math.max(
        40,
        Math.ceil((points.reduce((m, p) => Math.max(m, p.x), 0) || 40) / 10) * 10,
    );
    const ys = points.map((p) => p.y);
    const [rawMinY, rawMaxY] = valueDomain(ys, [30, 40]);
    const yPad = Math.max(0.15, (rawMaxY - rawMinY) * 0.06);
    const yMin = Math.floor((rawMinY - yPad) * 10) / 10;
    const yMax = Math.ceil((rawMaxY + yPad) * 10) / 10;
    const xTicks = Array.from(
        { length: Math.floor(xMax / (xMax <= 40 ? 10 : 20)) + 1 },
        (_, i) => i * (xMax <= 40 ? 10 : 20),
    );
    const yTickCount = compact ? 4 : 5;
    const yTicks = Array.from(
        { length: yTickCount },
        (_, i) => yMin + ((yMax - yMin) * i) / (yTickCount - 1),
    );
    const sx = (x: number) => margin.left + (x / xMax) * plotW;
    const sy = (y: number) => margin.top + (1 - (y - yMin) / Math.max(yMax - yMin, 0.1)) * plotH;
    const fitStart = fit ? { x: sx(fit.fit[0].x), y: sy(fit.fit[0].y) } : null;
    const fitEnd = fit ? { x: sx(fit.fit[1].x), y: sy(fit.fit[1].y) } : null;

    return (
        <figure className="report-figure min-w-0">
            <figcaption className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h5 className="text-[12.5px] font-semibold text-white">
                    Tree canopy (2021 ref) vs surface heat
                </h5>
                <span className="text-[10.5px] font-medium uppercase tracking-[.08em] text-[#888]">
                    n = {data.length} barangays
                </span>
            </figcaption>
            <div className="overflow-hidden rounded-[14px] border border-white/6 bg-white/[.02] p-2">
                <div ref={chartRef} className="w-full">
                    <svg
                        viewBox={`0 0 ${width} ${height}`}
                        role="img"
                        aria-label={`Scatter plot of tree cover versus p90 surface temperature across ${data.length} barangays${fit ? `, Pearson correlation ${fit.r.toFixed(2)}` : ''}.`}
                        className="block h-auto w-full"
                    >
                        <defs>
                            <clipPath id={`${clipId}-plot`}>
                                <rect
                                    x={margin.left}
                                    y={margin.top}
                                    width={plotW}
                                    height={plotH}
                                />
                            </clipPath>
                        </defs>
                        {yTicks.map((tick) => (
                            <g key={`y-${tick}`}>
                                <line
                                    className="report-grid-line"
                                    x1={margin.left}
                                    x2={width - margin.right}
                                    y1={sy(tick)}
                                    y2={sy(tick)}
                                    stroke={th.grid}
                                    strokeWidth="1"
                                />
                                <text
                                    className="report-axis-text"
                                    x={margin.left - (compact ? 7 : 9)}
                                    y={sy(tick) + 3.5}
                                    textAnchor="end"
                                    fontSize={tickFont}
                                    fill={th.text}
                                    fontFamily='"Outfit", system-ui, sans-serif'
                                >
                                    {formatAtlasNumber(tick, 1)}
                                </text>
                            </g>
                        ))}
                        {xTicks.map((tick) => (
                            <g key={`x-${tick}`}>
                                <line
                                    className="report-grid-line"
                                    x1={sx(tick)}
                                    x2={sx(tick)}
                                    y1={margin.top}
                                    y2={height - margin.bottom}
                                    stroke={th.grid}
                                    strokeWidth="1"
                                />
                                <text
                                    className="report-axis-text"
                                    x={sx(tick)}
                                    y={height - margin.bottom + (compact ? 15 : 17)}
                                    textAnchor="middle"
                                    fontSize={tickFont}
                                    fill={th.text}
                                    fontFamily='"Outfit", system-ui, sans-serif'
                                >
                                    {tick}%
                                </text>
                            </g>
                        ))}
                        <text
                            className="report-axis-text"
                            x={margin.left + plotW / 2}
                            y={height - (compact ? 6 : 8)}
                            textAnchor="middle"
                            fontSize={axisFont}
                            fill={th.text}
                            fontFamily='"Outfit", system-ui, sans-serif'
                        >
                            Tree canopy 2021 ref (%)
                        </text>
                        <text
                            className="report-axis-text"
                            x={compact ? 11 : 13}
                            y={margin.top + plotH / 2}
                            textAnchor="middle"
                            fontSize={axisFont}
                            fill={th.text}
                            fontFamily='"Outfit", system-ui, sans-serif'
                            transform={`rotate(-90 ${compact ? 11 : 13} ${margin.top + plotH / 2})`}
                        >
                            p90 surface temperature (°C)
                        </text>
                        {fitStart && fitEnd ? (
                            <line
                                className="report-fit-line"
                                x1={fitStart.x}
                                y1={fitStart.y}
                                x2={fitEnd.x}
                                y2={fitEnd.y}
                                stroke={th.fit}
                                strokeWidth="1.5"
                                strokeDasharray="4 4"
                                clipPath={`url(#${clipId}-plot)`}
                            />
                        ) : null}
                        <g>
                            {points.map(({ x, y, row }) => (
                                <circle
                                    key={`${row.psgc}-${row.name}`}
                                    cx={sx(x)}
                                    cy={sy(y)}
                                    r={pointRadius}
                                    fill={
                                        row.severity
                                            ? ATLAS_SEVERITY_COLOR[row.severity]
                                            : ATLAS_SEVERITY_COLOR.low
                                    }
                                    fillOpacity="0.9"
                                    stroke={
                                        resolvedTheme === 'light'
                                            ? 'rgba(255,255,255,.8)'
                                            : 'rgba(5,5,8,.55)'
                                    }
                                    strokeWidth={compact ? 0.6 : 0.7}
                                >
                                    <title>
                                        {`${row.name} — ${y.toFixed(1)}°C p90 · ${formatAtlasNumber(x)}% canopy`}
                                    </title>
                                </circle>
                            ))}
                        </g>
                    </svg>
                </div>
            </div>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#999]">
                {fit
                    ? `Pearson r = ${fit.r < 0 ? '−' : '+'}${Math.abs(fit.r).toFixed(2)} across ${data.length} barangays with a valid reading. Dashed line is the least-squares fit; points use city-relative severity colors.`
                    : 'Not enough paired readings to fit a canopy–heat relationship for this snapshot.'}
            </p>
        </figure>
    );
}

function TopPriorityBars({ snapshot, resolvedTheme }: { snapshot: HotspotSnapshot; resolvedTheme: ResolvedTheme }) {
    const priorityRows = useMemo(
        () =>
            snapshot.barangays
                .filter((row) => row.priority && isNumber(row.p90_lst))
                .sort(
                    (a, b) =>
                        (b.p90_lst as number) - (a.p90_lst as number) ||
                        a.name.localeCompare(b.name, undefined, { numeric: true }),
                )
                .slice(0, 5),
        [snapshot],
    );
    const domain = useMemo(
        () =>
            valueDomain(
                snapshot.barangays
                    .map((row) => row.p90_lst)
                    .filter(isNumber),
                [30, 40],
            ),
        [snapshot],
    );
    const span = Math.max(domain[1] - domain[0], 0.1);
    const textMuted = resolvedTheme === 'light' ? '#5a5f69' : '#888';

    return (
        <figure className="report-figure min-w-0">
            <figcaption className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h5 className="text-[12.5px] font-semibold text-white">
                    Top priority barangays
                </h5>
                <span className="text-[10.5px] font-medium uppercase tracking-[.08em] text-[#888]">
                    Ranked by p90 LST
                </span>
            </figcaption>
            {priorityRows.length ? (
                <ol className="flex flex-col gap-3.5">
                    {priorityRows.map((row, index) => {
                        const p90 = row.p90_lst as number;
                        const width = Math.max(
                            10,
                            Math.round(((p90 - domain[0]) / span) * 100),
                        );
                        const color = row.severity
                            ? ATLAS_SEVERITY_COLOR[row.severity]
                            : ATLAS_SEVERITY_COLOR.low;
                        return (
                            <li key={row.psgc}>
                                <div className="flex items-baseline gap-2">
                                    <span
                                        className="w-[18px] shrink-0 text-[10.5px] font-semibold tabular-nums"
                                        style={{ color: textMuted }}
                                    >
                                        {String(index + 1).padStart(2, '0')}
                                    </span>
                                    <strong className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-white">
                                        {row.name}
                                    </strong>
                                    <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-white">
                                        {p90.toFixed(1)}°C
                                    </span>
                                </div>
                                <div className="ml-[26px] mt-1.5 flex items-center gap-2">
                                    <div className="report-bar-track h-[5px] flex-1 overflow-hidden rounded-full bg-white/[.06]">
                                        <div
                                            className="h-full rounded-full"
                                            style={{
                                                width: `${width}%`,
                                                background: color,
                                            }}
                                        />
                                    </div>
                                </div>
                                <p
                                    className="ml-[26px] mt-1 truncate text-[11px]"
                                    style={{ color: textMuted }}
                                    title={row.driver}
                                >
                                    {row.driver}
                                </p>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <FigureNotice text="No priority hotspots are flagged in this snapshot." />
            )}
            <p className="mt-4 text-[11.5px] leading-relaxed text-[#999]">
                Bars are scaled to the city’s p90 range ({domain[0].toFixed(1)}°C
                to {domain[1].toFixed(1)}°C). Severity is relative to this city’s
                own distribution.
            </p>
        </figure>
    );
}

export function ReportCharts({
    snapshot,
    loading,
    unavailableReason,
    unpinned = false,
}: {
    snapshot: HotspotSnapshot | null;
    loading: boolean;
    unavailableReason?: string | null;
    unpinned?: boolean;
}) {
    const { resolvedTheme } = usePreferences();

    if (loading) return <FiguresSkeleton variant="charts" />;
    if (unavailableReason || !snapshot) {
        return (
            <FigureNotice
                text={
                    unavailableReason ??
                    'Chart figures are unavailable because no real snapshot was loaded.'
                }
            />
        );
    }

    return (
        <div>
            <FigureProvenance snapshot={snapshot} unpinned={unpinned} />
            <div className="flex flex-col gap-6">
                <SeverityDistribution snapshot={snapshot} />
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
                    <CanopyHeatScatter
                        snapshot={snapshot}
                        resolvedTheme={resolvedTheme}
                    />
                    <TopPriorityBars
                        snapshot={snapshot}
                        resolvedTheme={resolvedTheme}
                    />
                </div>
            </div>
            <p className="mt-4 text-[11.5px] leading-relaxed text-[#999]">
                {unpinned
                    ? `Charts reflect the latest ${snapshot.meta.city} snapshot shown above; the report's saved metrics are unchanged.`
                    : `Charts derive from the same ${snapshot.meta.city} snapshot as the report metrics.`}{' '}
                Severity is relative to this city’s quantile thresholds, not an
                absolute danger standard.
            </p>
        </div>
    );
}
