import {
    memo,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type PointerEvent,
} from 'react';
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
    canopyChangeScale,
    canopyCoverDomain,
    canopyCoverFill,
    canopyCoverGradient,
    canopyMissingFill,
    getCanopyValue,
} from '../../utils/canopySeries';
import { formatAtlasNumber } from '../../utils/atlas';

interface CanopyMapProps {
    snapshot: HotspotSnapshot;
    boundaries: BarangayBoundaries | null;
    boundariesLoading: boolean;
    boundariesError: boolean;
    onRetryBoundaries?: () => void;
    baseYear: number;
    compareYear: number;
    mode: 'cover' | 'change';
    years: number[];
    selectedPsgc: string | null;
    onSelect: (psgc: string) => void;
    resolvedTheme: ResolvedTheme;
}

const MAX_ZOOM = 6;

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

function pathCenter(d: string): [number, number] | null {
    const matches = d.match(/[ML](-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g);
    if (!matches?.length) return null;
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const match of matches) {
        const parts = match.slice(1).split(' ');
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
    return [(minX + maxX) / 2, (minY + maxY) / 2];
}

interface MapView {
    scale: number;
    tx: number;
    ty: number;
}

function clampView(view: MapView, width: number, height: number): MapView {
    const tx = Math.min(0, Math.max(width * (1 - view.scale), view.tx));
    const ty = Math.min(0, Math.max(height * (1 - view.scale), view.ty));
    return { ...view, tx, ty };
}

function CanopyMap({
    snapshot,
    boundaries,
    boundariesLoading,
    boundariesError,
    onRetryBoundaries,
    baseYear,
    compareYear,
    mode,
    years,
    selectedPsgc,
    onSelect,
    resolvedTheme,
}: CanopyMapProps) {
    const patternRaw = useId();
    const missingPatternId = `canopy-missing-${patternRaw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const svgRef = useRef<SVGSVGElement>(null);
    const pathRefs = useRef<Map<string, SVGPathElement>>(new Map());
    const dragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        originTx: number;
        originTy: number;
    } | null>(null);
    const [view, setView] = useState<MapView>({ scale: 1, tx: 0, ty: 0 });
    const [focusedPsgc, setFocusedPsgc] = useState<string | null>(null);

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
    const changeScale = useMemo(
        () => canopyChangeScale(snapshot.barangays, baseYear, compareYear),
        [snapshot, baseYear, compareYear],
    );
    const changeBound = changeScale.bound;

    useEffect(() => {
        setView({ scale: 1, tx: 0, ty: 0 });
        setFocusedPsgc(null);
    }, [snapshot.meta.city, boundaries]);

    const titleFor = (
        featureName: string,
        row: SnapshotBarangay | undefined,
    ): string => {
        if (mode === 'cover') {
            const value = row ? getCanopyValue(row, compareYear) : null;
            return value == null
                ? `${featureName} — no clear ${compareYear} proxy observation`
                : `${featureName} — ${value.toFixed(1)}% canopy proxy (${compareYear})`;
        }
        const change = changeBetween(row, baseYear, compareYear);
        if (change == null) {
            return `${featureName} — canopy proxy change unavailable`;
        }
        const sign = change > 0 ? '+' : change < 0 ? '−' : '';
        return `${featureName} — ${sign}${Math.abs(change).toFixed(1)} pp proxy change (${baseYear}→${compareYear})`;
    };

    const features = useMemo(() => {
        if (!projected) return [];
        return projected.features.map((feature) => {
            const row = rowsByPsgc.get(feature.psgc);
            const clickable = Boolean(feature.psgc && row);
            let missing = true;
            let fill = canopyMissingFill(resolvedTheme);
            if (mode === 'cover') {
                const value = row ? getCanopyValue(row, compareYear) : null;
                missing = value == null;
                fill = canopyCoverFill(value, coverDomain[1], resolvedTheme);
            } else {
                const change = changeBetween(row, baseYear, compareYear);
                missing = change == null;
                fill = canopyChangeFill(change, changeBound, resolvedTheme);
            }
            return {
                ...feature,
                row,
                clickable,
                missing,
                fill,
                label: titleFor(feature.name, row),
                center: pathCenter(feature.d),
            };
        });
    }, [
        projected,
        rowsByPsgc,
        mode,
        compareYear,
        baseYear,
        coverDomain,
        changeBound,
        resolvedTheme,
    ]);

    const clickableFeatures = useMemo(
        () => features.filter((feature) => feature.clickable),
        [features],
    );
    const tabbablePsgc = clickableFeatures.some(
        (feature) => feature.psgc === selectedPsgc,
    )
        ? selectedPsgc
        : (clickableFeatures[0]?.psgc ?? null);
    const selectedFeature = features.find(
        (feature) => feature.psgc === selectedPsgc,
    );
    const selectedName =
        selectedFeature?.name ??
        rowsByPsgc.get(String(selectedPsgc ?? ''))?.name ??
        null;

    if (boundariesLoading) {
        return (
            <div
                className="flex aspect-[16/10] w-full animate-pulse items-center justify-center border-y border-white/6 text-[12.5px] text-[#888]"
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
                className="flex flex-wrap items-center justify-between gap-3 border-y border-dashed border-white/12 py-8 text-[12.5px] leading-relaxed text-[#999]"
            >
                <span className="flex items-start gap-2">
                    <i
                        className="fa-solid fa-circle-info mt-[2px] text-[12px]"
                        aria-hidden="true"
                    ></i>
                    <span className="max-w-[52ch]">
                        Barangay boundary geometry could not be loaded, so the canopy
                        map is unavailable for {snapshot.meta.city}.
                    </span>
                </span>
                {onRetryBoundaries ? (
                    <button
                        type="button"
                        onClick={onRetryBoundaries}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-3 text-[12.5px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[36px]"
                    >
                        <i className="fa-solid fa-rotate-right text-[12px]" aria-hidden="true"></i>
                        Retry boundaries
                    </button>
                ) : null}
            </div>
        );
    }
    if (!projected || projected.features.length === 0) {
        return (
            <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 border-y border-dashed border-white/12 py-8 text-[12.5px] leading-relaxed text-[#999]"
            >
                <span className="flex items-start gap-2">
                    <i
                        className="fa-solid fa-circle-info mt-[2px] text-[12px]"
                        aria-hidden="true"
                    ></i>
                    <span className="max-w-[52ch]">
                        No real boundary geometry is available for {snapshot.meta.city},
                        so the canopy map is unavailable.
                    </span>
                </span>
                {onRetryBoundaries ? (
                    <button
                        type="button"
                        onClick={onRetryBoundaries}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-3 text-[12.5px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[36px]"
                    >
                        <i className="fa-solid fa-rotate-right text-[12px]" aria-hidden="true"></i>
                        Retry boundaries
                    </button>
                ) : null}
            </div>
        );
    }

    const outlineStroke = resolvedTheme === 'light' ? '#181a20' : '#ffffff';
    const focusStroke = resolvedTheme === 'light' ? '#b3123a' : '#ff2d55';
    const missingColor = canopyMissingFill(resolvedTheme);
    const hatchLine =
        resolvedTheme === 'light'
            ? 'rgba(24, 26, 32, 0.35)'
            : 'rgba(255, 255, 255, 0.38)';
    const ariaLabel =
        mode === 'cover'
            ? `Barangay canopy cover proxy map of ${snapshot.meta.city} for ${compareYear}. Use arrow keys to move between barangays and Enter to inspect. Hatched fills mean no clear observation.`
            : `Barangay canopy proxy change map of ${snapshot.meta.city} between ${baseYear} and ${compareYear}. Use arrow keys to move between barangays and Enter to inspect. Hatched fills mean no clear observation.`;

    const zoomAroundCenter = (factor: number) => {
        setView((current) => {
            const nextScale = Math.max(
                1,
                Math.min(MAX_ZOOM, current.scale * factor),
            );
            if (nextScale === current.scale) return current;
            const cx = projected.width / 2;
            const cy = projected.height / 2;
            const ratio = nextScale / current.scale;
            return clampView(
                {
                    scale: nextScale,
                    tx: cx - (cx - current.tx) * ratio,
                    ty: cy - (cy - current.ty) * ratio,
                },
                projected.width,
                projected.height,
            );
        });
    };

    const focusFeature = (psgc: string, select = true) => {
        if (select) onSelect(psgc);
        setFocusedPsgc(psgc);
        pathRefs.current.get(psgc)?.focus();
    };

    const handlePathKeyDown = (
        event: KeyboardEvent<SVGPathElement>,
        psgc: string,
    ) => {
        const index = clickableFeatures.findIndex(
            (feature) => feature.psgc === psgc,
        );
        if (index < 0) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect(psgc);
            return;
        }
        let nextIndex: number | null = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            nextIndex = (index + 1) % clickableFeatures.length;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            nextIndex =
                (index - 1 + clickableFeatures.length) %
                clickableFeatures.length;
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = clickableFeatures.length - 1;
        }
        if (nextIndex != null) {
            event.preventDefault();
            const next = clickableFeatures[nextIndex];
            if (next) focusFeature(next.psgc);
        }
    };

    const handleBackgroundPointerDown = (
        event: PointerEvent<SVGRectElement>,
    ) => {
        if (view.scale <= 1) return;
        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originTx: view.tx,
            originTy: view.ty,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const handleBackgroundPointerMove = (
        event: PointerEvent<SVGRectElement>,
    ) => {
        const drag = dragRef.current;
        const svg = svgRef.current;
        if (!drag || drag.pointerId !== event.pointerId || !svg) return;
        const rect = svg.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dx = ((event.clientX - drag.startX) * projected.width) / rect.width;
        const dy = ((event.clientY - drag.startY) * projected.height) / rect.height;
        setView(
            clampView(
                {
                    scale: view.scale,
                    tx: drag.originTx + dx,
                    ty: drag.originTy + dy,
                },
                projected.width,
                projected.height,
            ),
        );
    };

    const stopDragging = (event: PointerEvent<SVGRectElement>) => {
        if (dragRef.current?.pointerId === event.pointerId) {
            dragRef.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
            }
        }
    };

    const selectedCenter = selectedFeature?.center ?? null;
    let selectedLabel: { x: number; y: number; width: number } | null = null;
    if (selectedCenter && selectedName) {
        const x = view.tx + selectedCenter[0] * view.scale;
        const y = view.ty + selectedCenter[1] * view.scale;
        const width = Math.min(
            projected.width - 12,
            Math.max(84, selectedName.length * 6.8 + 24),
        );
        const labelX = Math.min(
            projected.width - width - 6,
            Math.max(6, x - width / 2),
        );
        const labelY = Math.min(
            projected.height - 30,
            Math.max(6, y - 12),
        );
        selectedLabel = { x: labelX, y: labelY, width };
    }

    const legendGradient =
        mode === 'cover'
            ? canopyCoverGradient(resolvedTheme)
            : canopyChangeGradient(changeBound, resolvedTheme);
    const legendTicks =
        mode === 'cover'
            ? ['0%', `${Math.round(coverDomain[1] / 2)}%`, `${coverDomain[1]}%`]
            : [
                  `−${formatAtlasNumber(changeBound)} pp`,
                  '0',
                  `+${formatAtlasNumber(changeBound)} pp`,
              ];
    return (
        <figure className="report-figure min-w-0">
            <div className="relative overflow-hidden bg-white/[.015]">
                <svg
                    ref={svgRef}
                    viewBox={`0 0 ${projected.width} ${projected.height}`}
                    role="group"
                    aria-label={ariaLabel}
                    className="block h-auto w-full select-none"
                    style={{ touchAction: view.scale > 1 ? 'none' : undefined }}
                >
                    <defs>
                        <pattern
                            id={missingPatternId}
                            width="6"
                            height="6"
                            patternUnits="userSpaceOnUse"
                            patternTransform="rotate(45)"
                        >
                            <rect width="6" height="6" fill={missingColor} />
                            <line
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="6"
                                stroke={hatchLine}
                                strokeWidth="1.5"
                            />
                        </pattern>
                    </defs>
                    <rect
                        data-map-bg="true"
                        x="0"
                        y="0"
                        width={projected.width}
                        height={projected.height}
                        fill="transparent"
                        className={view.scale > 1 ? 'cursor-grab' : undefined}
                        onPointerDown={handleBackgroundPointerDown}
                        onPointerMove={handleBackgroundPointerMove}
                        onPointerUp={stopDragging}
                        onPointerCancel={stopDragging}
                    />
                    <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
                        {features.map((feature) => {
                            const selected = feature.psgc === selectedPsgc;
                            return (
                                <path
                                    key={feature.psgc || feature.name}
                                    ref={(node) => {
                                        if (node && feature.clickable) {
                                            pathRefs.current.set(feature.psgc, node);
                                        } else if (!node) {
                                            pathRefs.current.delete(feature.psgc);
                                        }
                                    }}
                                    d={feature.d}
                                    fill={
                                        feature.missing
                                            ? `url(#${missingPatternId})`
                                            : feature.fill
                                    }
                                    fillRule="evenodd"
                                    stroke={
                                        resolvedTheme === 'light'
                                            ? 'rgba(18,24,34,.4)'
                                            : 'rgba(5,7,11,.6)'
                                    }
                                    strokeWidth="0.5"
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                    role={feature.clickable ? 'button' : undefined}
                                    tabIndex={
                                        feature.clickable
                                            ? feature.psgc === tabbablePsgc
                                                ? 0
                                                : -1
                                            : undefined
                                    }
                                    aria-label={
                                        feature.clickable ? feature.label : undefined
                                    }
                                    aria-pressed={
                                        feature.clickable ? selected : undefined
                                    }
                                    className={
                                        feature.clickable
                                            ? 'cursor-pointer transition-[opacity] duration-150 hover:opacity-80 focus:outline-none'
                                            : undefined
                                    }
                                    onClick={() => {
                                        if (feature.clickable) {
                                            onSelect(feature.psgc);
                                        }
                                    }}
                                    onFocus={() => {
                                        if (feature.clickable) {
                                            setFocusedPsgc(feature.psgc);
                                        }
                                    }}
                                    onBlur={() => {
                                        setFocusedPsgc((current) =>
                                            current === feature.psgc ? null : current,
                                        );
                                    }}
                                    onKeyDown={(event) => {
                                        if (feature.clickable) {
                                            handlePathKeyDown(event, feature.psgc);
                                        }
                                    }}
                                >
                                    <title>{feature.label}</title>
                                </path>
                            );
                        })}
                    </g>
                    {selectedPsgc ? (
                        <g aria-hidden="true">
                            {features
                                .filter((feature) => feature.psgc === selectedPsgc)
                                .map((feature) => (
                                    <path
                                        key={`selected-${feature.psgc}`}
                                        d={feature.d}
                                        fill="none"
                                        fillRule="evenodd"
                                        stroke={outlineStroke}
                                        strokeWidth="3.2"
                                        strokeLinejoin="round"
                                        vectorEffect="non-scaling-stroke"
                                        transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}
                                    />
                                ))}
                        </g>
                    ) : null}
                    {focusedPsgc && focusedPsgc !== selectedPsgc ? (
                        <g aria-hidden="true">
                            {features
                                .filter((feature) => feature.psgc === focusedPsgc)
                                .map((feature) => (
                                    <path
                                        key={`focused-${feature.psgc}`}
                                        d={feature.d}
                                        fill="none"
                                        fillRule="evenodd"
                                        stroke={focusStroke}
                                        strokeWidth="3"
                                        strokeLinejoin="round"
                                        vectorEffect="non-scaling-stroke"
                                        transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}
                                    />
                                ))}
                        </g>
                    ) : null}
                    {selectedLabel && selectedName ? (
                        <g
                            aria-hidden="true"
                            pointerEvents="none"
                            transform={`translate(${selectedLabel.x} ${selectedLabel.y})`}
                        >
                            <rect
                                width={selectedLabel.width}
                                height="24"
                                rx="6"
                                fill="rgba(8, 8, 10, 0.88)"
                                stroke="rgba(255, 255, 255, 0.28)"
                            />
                            <text
                                x={selectedLabel.width / 2}
                                y="16"
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="12"
                                fontWeight="600"
                                fontFamily="'Outfit', system-ui, sans-serif"
                            >
                                {selectedName}
                            </text>
                        </g>
                    ) : null}
                    {focusedPsgc && focusedPsgc === selectedPsgc ? (
                        <g aria-hidden="true">
                            {features
                                .filter((feature) => feature.psgc === focusedPsgc)
                                .map((feature) => (
                                    <path
                                        key={`focused-selected-${feature.psgc}`}
                                        d={feature.d}
                                        fill="none"
                                        fillRule="evenodd"
                                        stroke={focusStroke}
                                        strokeWidth="3"
                                        strokeLinejoin="round"
                                        vectorEffect="non-scaling-stroke"
                                        transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}
                                    />
                                ))}
                        </g>
                    ) : null}
                </svg>
                <div className="keep-dark absolute right-2 top-2 z-10 flex flex-col gap-1 rounded-[10px] border border-white/10 bg-[#0c0c0e]/90 p-1 backdrop-blur">
                    <button
                        type="button"
                        onClick={() => zoomAroundCenter(1.5)}
                        disabled={view.scale >= MAX_ZOOM}
                        aria-label="Zoom in map"
                        title="Zoom in"
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[8px] text-[13px] text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-default disabled:opacity-35 sm:h-9 sm:w-9"
                    >
                        <i className="fa-solid fa-plus" aria-hidden="true"></i>
                    </button>
                    <button
                        type="button"
                        onClick={() => zoomAroundCenter(1 / 1.5)}
                        disabled={view.scale <= 1}
                        aria-label="Zoom out map"
                        title="Zoom out"
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[8px] text-[13px] text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-default disabled:opacity-35 sm:h-9 sm:w-9"
                    >
                        <i className="fa-solid fa-minus" aria-hidden="true"></i>
                    </button>
                    <button
                        type="button"
                        onClick={() => setView({ scale: 1, tx: 0, ty: 0 })}
                        disabled={view.scale <= 1}
                        aria-label="Reset map zoom"
                        title="Reset view"
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[8px] text-[12px] text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-default disabled:opacity-35 sm:h-9 sm:w-9"
                    >
                        <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
                    </button>
                </div>
            </div>

            <figcaption className="mt-3">
                <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
                    <div className="min-w-[200px] flex-1">
                        <div className="flex items-center justify-between text-[12px] tabular-nums text-[#999]">
                            {legendTicks.map((tick) => (
                                <span key={tick}>{tick}</span>
                            ))}
                        </div>
                        <div
                            className="mt-1.5 h-[5px] rounded-full"
                            style={{ background: legendGradient }}
                            aria-hidden="true"
                        />
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[#999]">
                        <svg
                            width="24"
                            height="14"
                            viewBox="0 0 24 14"
                            className="shrink-0 overflow-hidden rounded-[3px] border border-white/15"
                            aria-hidden="true"
                        >
                            <rect width="24" height="14" fill={missingColor} />
                            {[-8, -2, 4, 10, 16, 22, 28].map((x) => (
                                <line
                                    key={x}
                                    x1={x}
                                    y1="14"
                                    x2={x + 10}
                                    y2="0"
                                    stroke={hatchLine}
                                    strokeWidth="2"
                                />
                            ))}
                        </svg>
                        No clear observation
                    </div>
                </div>
                <p className="mt-2 max-w-[52ch] text-[12px] leading-relaxed text-[#999] text-pretty">
                    {mode === 'cover'
                        ? `Canopy cover proxy · ${compareYear} · Sentinel-2 dry-season median.`
                        : `Proxy change ${baseYear}→${compareYear} in percentage points (red = lower proxy canopy, mint = higher). Colors scale to ±${formatAtlasNumber(changeBound)} pp (95th percentile${
                              changeScale.clippedCount > 0
                                  ? `; ${changeScale.clippedCount} barangay${changeScale.clippedCount === 1 ? '' : 's'} beyond clip to the end colors`
                                  : ''
                          }).`}{' '}
                    Click a barangay, or focus the map and use arrow keys then Enter, to
                    inspect its series.
                </p>
                <p className="sr-only" role="status" aria-live="polite">
                    {selectedName
                        ? `Selected barangay: ${selectedName}.`
                        : 'No barangay selected.'}
                </p>
            </figcaption>
        </figure>
    );
}

export default memo(CanopyMap);
