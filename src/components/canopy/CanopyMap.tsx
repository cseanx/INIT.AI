import { useMemo } from 'react';
import type { BarangayBoundaries } from '../map/barangayBorders';
import type {
    HotspotSnapshot,
    ResolvedTheme,
    SnapshotBarangay,
} from '../../types';
import { projectCityBoundaries } from '../../utils/reportFigures';
import {
    canopyChangeFill,
    canopyChangeGradient,
    canopyCoverDomain,
    canopyCoverFill,
    canopyCoverGradient,
    getCanopyValue,
} from '../../utils/canopySeries';
import { formatAtlasNumber } from '../../utils/atlas';

interface CanopyMapProps {
    snapshot: HotspotSnapshot;
    boundaries: BarangayBoundaries | null;
    boundariesLoading: boolean;
    boundariesError: boolean;
    baseYear: number;
    compareYear: number;
    mode: 'cover' | 'change';
    years: number[];
    selectedPsgc: string | null;
    onSelect: (psgc: string) => void;
    resolvedTheme: ResolvedTheme;
}

function changeBetween(
    row: SnapshotBarangay | undefined,
    baseYear: number,
    compareYear: number,
): number | null {
    if (!row) return null;
    const base = getCanopyValue(row, baseYear);
    const compare = getCanopyValue(row, compareYear);
    if (base == null || compare == null) return null;
    return Math.round((compare - base) * 10) / 10;
}

export default function CanopyMap({
    snapshot,
    boundaries,
    boundariesLoading,
    boundariesError,
    baseYear,
    compareYear,
    mode,
    years,
    selectedPsgc,
    onSelect,
    resolvedTheme,
}: CanopyMapProps) {
    const projected = useMemo(
        () => projectCityBoundaries(boundaries),
        [boundaries],
    );
    const rowsByPsgc = useMemo(
        () =>
            new Map(
                snapshot.barangays.map((row) => [String(row.psgc), row]),
            ),
        [snapshot],
    );
    const coverDomain = useMemo(
        () => canopyCoverDomain(snapshot.barangays, years),
        [snapshot, years],
    );
    const changeBound = useMemo(() => {
        let maxAbs = 0;
        for (const row of snapshot.barangays) {
            const change = changeBetween(row, baseYear, compareYear);
            if (change != null) maxAbs = Math.max(maxAbs, Math.abs(change));
        }
        return Math.max(
            2,
            Math.ceil((maxAbs + 0.2) / 2) * 2,
        );
    }, [snapshot, baseYear, compareYear]);

    const titleFor = (
        featureName: string,
        row: SnapshotBarangay | undefined,
    ): string => {
        if (mode === 'cover') {
            const value = row ? getCanopyValue(row, compareYear) : null;
            return value == null
                ? `${featureName} — no ${compareYear} proxy value`
                : `${featureName} — ${value.toFixed(1)}% canopy proxy (${compareYear})`;
        }
        const change = changeBetween(row, baseYear, compareYear);
        if (change == null) {
            return `${featureName} — canopy proxy change unavailable`;
        }
        const sign = change > 0 ? '+' : change < 0 ? '−' : '';
        return `${featureName} — ${sign}${Math.abs(change).toFixed(1)} pp proxy change (${baseYear}→${compareYear})`;
    };

    if (boundariesLoading) {
        return (
            <div
                className="flex aspect-[16/10] w-full animate-pulse items-center justify-center rounded-[14px] border border-white/6 bg-white/[.03] text-[12px] text-[#777]"
                aria-busy="true"
                aria-label="Loading barangay boundaries"
            >
                Loading {snapshot.meta.city} barangay boundaries…
            </div>
        );
    }
    if (boundariesError) {
        return (
            <div
                role="status"
                className="flex items-start gap-[10px] rounded-[12px] border border-dashed border-white/12 bg-white/[.02] p-[14px_16px] text-[12.5px] leading-relaxed text-[#999]"
            >
                <i
                    className="fa-solid fa-circle-info mt-[2px] text-[12px]"
                    aria-hidden="true"
                ></i>
                <span>
                    Barangay boundary geometry could not be loaded, so the canopy map
                    is unavailable for {snapshot.meta.city}.
                </span>
            </div>
        );
    }
    if (!projected || projected.features.length === 0) {
        return (
            <div
                role="status"
                className="flex items-start gap-[10px] rounded-[12px] border border-dashed border-white/12 bg-white/[.02] p-[14px_16px] text-[12.5px] leading-relaxed text-[#999]"
            >
                <i
                    className="fa-solid fa-circle-info mt-[2px] text-[12px]"
                    aria-hidden="true"
                ></i>
                <span>
                    No real boundary geometry is available for {snapshot.meta.city}, so
                    the canopy map is unavailable.
                </span>
            </div>
        );
    }

    const outlineStroke = resolvedTheme === 'light' ? '#181a20' : '#ffffff';
    const ariaLabel =
        mode === 'cover'
            ? `Barangay canopy cover proxy map of ${snapshot.meta.city} for ${compareYear}. Click a barangay to inspect its canopy series.`
            : `Barangay canopy change map of ${snapshot.meta.city} between ${baseYear} and ${compareYear}. Click a barangay to inspect its canopy series.`;

    return (
        <figure className="report-figure min-w-0">
            <div className="overflow-hidden rounded-[14px] border border-white/6 bg-white/[.02] p-2">
                <svg
                    viewBox={`0 0 ${projected.width} ${projected.height}`}
                    role="group"
                    aria-label={ariaLabel}
                    className="block h-auto w-full"
                >
                    <g>
                        {projected.features.map((feature) => {
                            const row = rowsByPsgc.get(feature.psgc);
                            let fill: string;
                            if (mode === 'cover') {
                                const value = row
                                    ? getCanopyValue(row, compareYear)
                                    : null;
                                fill = canopyCoverFill(
                                    value,
                                    coverDomain[1],
                                    resolvedTheme,
                                );
                            } else {
                                const change = changeBetween(
                                    row,
                                    baseYear,
                                    compareYear,
                                );
                                fill = canopyChangeFill(
                                    change,
                                    changeBound,
                                    resolvedTheme,
                                );
                            }
                            const clickable = Boolean(feature.psgc && row);
                            return (
                                <path
                                    key={feature.psgc || feature.name}
                                    d={feature.d}
                                    fill={fill}
                                    fillRule="evenodd"
                                    stroke={
                                        resolvedTheme === 'light'
                                            ? 'rgba(18,24,34,.4)'
                                            : 'rgba(5,7,11,.6)'
                                    }
                                    strokeWidth="0.5"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                    className={
                                        clickable
                                            ? 'cursor-pointer transition-[opacity] duration-150 hover:opacity-80'
                                            : undefined
                                    }
                                    onClick={() => {
                                        if (feature.psgc && row) {
                                            onSelect(feature.psgc);
                                        }
                                    }}
                                >
                                    <title>{titleFor(feature.name, row)}</title>
                                </path>
                            );
                        })}
                    </g>
                    {selectedPsgc ? (
                        <g aria-hidden="true">
                            {projected.features
                                .filter((feature) => feature.psgc === selectedPsgc)
                                .map((feature) => (
                                    <path
                                        key={`selected-${feature.psgc}`}
                                        d={feature.d}
                                        fill="none"
                                        fillRule="evenodd"
                                        stroke={outlineStroke}
                                        strokeWidth="2.2"
                                        strokeLinejoin="round"
                                        vectorEffect="non-scaling-stroke"
                                    />
                                ))}
                        </g>
                    ) : null}
                </svg>
            </div>

            <figcaption className="mt-3">
                {mode === 'cover' ? (
                    <>
                        <div className="flex items-center justify-between text-[10.5px] tabular-nums text-[#999]">
                            <span>0%</span>
                            <span>{Math.round(coverDomain[1] / 2)}%</span>
                            <span>{coverDomain[1]}%</span>
                        </div>
                        <div
                            className="mt-1.5 h-[5px] rounded-full"
                            style={{ background: canopyCoverGradient(resolvedTheme) }}
                            aria-hidden="true"
                        />
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                            Canopy cover proxy · {compareYear} · Sentinel-2 dry-season
                            median. Click any barangay to inspect its series.
                        </p>
                    </>
                ) : (
                    <>
                        <div className="flex items-center justify-between text-[10.5px] tabular-nums text-[#999]">
                            <span>−{formatAtlasNumber(changeBound)} pp</span>
                            <span>0</span>
                            <span>+{formatAtlasNumber(changeBound)} pp</span>
                        </div>
                        <div
                            className="mt-1.5 h-[5px] rounded-full"
                            style={{
                                background: canopyChangeGradient(
                                    changeBound,
                                    resolvedTheme,
                                ),
                            }}
                            aria-hidden="true"
                        />
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                            Proxy change {baseYear}→{compareYear} in percentage points
                            (red = lower proxy canopy, green = higher; screening
                            estimate). Click a barangay to inspect.
                        </p>
                    </>
                )}
            </figcaption>
        </figure>
    );
}
