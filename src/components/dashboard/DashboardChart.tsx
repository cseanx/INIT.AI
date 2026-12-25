import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import type { SnapshotBarangay } from '../../types';
import { baseChartOptions, chartTheme } from '../../utils/chartTheme';
import {
    correlationFit,
    describeCorrelation,
    scatterDomains,
} from '../../utils/dashboardInsights';
import { formatPopulation } from '../../utils/decisionData';
import { usePreferences } from '../../preferences/PreferencesContext';
import ChartCanvas from '../common/ChartCanvas';

function useCompactChart(): boolean {
    const [compact, setCompact] = useState(false);
    useEffect(() => {
        const media = window.matchMedia('(max-width: 639px)');
        const update = () => setCompact(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);
    return compact;
}

/** Tree-canopy reference % vs p90 surface temp scatter for the dashboard panel. */
export default function DashboardChart({ data }: { data: SnapshotBarangay[] }) {
    const { resolvedTheme } = usePreferences();
    const compact = useCompactChart();
    const [showTable, setShowTable] = useState(false);
    const stats = useMemo(() => correlationFit(data), [data]);
    const domains = useMemo(() => scatterDomains(data), [data]);
    const priorityCount = useMemo(
        () => data.filter((row) => row.priority).length,
        [data],
    );
    const lowCanopyCount = useMemo(
        () => data.filter((row) => row.tree_cover_pct <= 15).length,
        [data],
    );
    const lowCanopyPriority = useMemo(
        () =>
            data.filter((row) => row.tree_cover_pct <= 15 && row.priority).length,
        [data],
    );
    const tableRows = useMemo(
        () =>
            [...data].sort(
                (a, b) =>
                    (b.p90_lst ?? Number.NEGATIVE_INFINITY) -
                        (a.p90_lst ?? Number.NEGATIVE_INFINITY) ||
                    (b.population ?? -1) - (a.population ?? -1) ||
                    a.name.localeCompare(b.name),
            ),
        [data],
    );
    const correlationText = describeCorrelation(stats?.r ?? null);
    const ariaLabel = `Scatter plot of WorldCover 2021 reference tree canopy (%) against p90 daytime land-surface temperature (°C) across ${data.length} barangays. ${correlationText}${stats ? `, Pearson r = ${stats.r.toFixed(2)}` : ''}. Priority hotspots are outlined. Individual values are available in the data table below.`;

    const config = useMemo<ChartConfiguration>(() => {
        const th = chartTheme(resolvedTheme);
        const neutralBorder =
            resolvedTheme === 'light'
                ? 'rgba(255,255,255,.85)'
                : 'rgba(5,5,5,.55)';
        const priorityBorder = resolvedTheme === 'light' ? '#7d5a00' : '#ffd23f';
        return {
            type: 'scatter',
            data: {
                datasets: [
                    {
                        label: 'Barangays',
                        data: data.map((b) => ({ x: b.tree_cover_pct, y: b.p90_lst ?? 0 })),
                        backgroundColor: th.brand,
                        borderColor: data.map((b) =>
                            b.priority ? priorityBorder : neutralBorder,
                        ),
                        borderWidth: data.map((b) =>
                            b.priority ? (compact ? 1.5 : 2) : 1,
                        ),
                        pointRadius: data.map((b) =>
                            b.priority
                                ? compact
                                    ? 5
                                    : 6
                                : compact
                                  ? 3.4
                                  : 4.5,
                        ),
                        pointHoverRadius: compact ? 5.5 : 7,
                        pointHoverBorderWidth: 2,
                        pointHitRadius: 18,
                    },
                    ...(stats
                        ? [
                              {
                                  type: 'line' as const,
                                  label: 'Least-squares fit',
                                  data: stats.fit,
                                  borderColor:
                                      resolvedTheme === 'light'
                                          ? 'rgba(24,26,32,.48)'
                                          : 'rgba(255,255,255,.52)',
                                  borderWidth: 2,
                                  borderDash: [5, 4],
                                  pointRadius: 0,
                                  pointHoverRadius: 0,
                                  fill: false,
                                  tension: 0,
                              },
                          ]
                        : []),
                ],
            },
            options: {
                ...baseChartOptions({ stagger: false }),
                interaction: { mode: 'nearest', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: th.tooltipBg,
                        titleColor: th.tooltipTitle,
                        bodyColor: th.tooltipBody,
                        borderColor: th.tooltipBorder,
                        borderWidth: 1,
                        cornerRadius: 10,
                        padding: 10,
                        displayColors: false,
                        titleFont: { size: 12, weight: 600 },
                        bodyFont: { size: 12 },
                        // The fit line is an annotation, not a point to inspect.
                        filter: (item) => item.datasetIndex === 0,
                        callbacks: {
                            title: (items) =>
                                data[items[0]?.dataIndex ?? -1]?.name ?? '',
                            label: (ctx) => {
                                const row = data[ctx.dataIndex];
                                const lines = [
                                    `${(ctx.parsed.y ?? 0).toFixed(1)}°C p90 at ${Number(ctx.parsed.x).toFixed(1)}% tree canopy (2021 ref)`,
                                ];
                                if (row?.priority) lines.push('Priority hotspot');
                                if (row?.population != null) {
                                    lines.push(
                                        `${formatPopulation(row.population)} residents (WorldPop 2020 estimate)`,
                                    );
                                }
                                return lines;
                            },
                        },
                    },
                },
                scales: {
                    x: {
                        min: domains.x.min,
                        max: domains.x.max,
                        border: { display: false },
                        grid: { color: th.grid, drawTicks: false },
                        afterBuildTicks: (axis) => {
                            axis.ticks = domains.x.ticks.map((value) => ({ value }));
                        },
                        ticks: {
                            color: th.text,
                            padding: 8,
                            font: { size: 11.5 },
                        },
                        title: {
                            display: true,
                            text: 'Tree canopy 2021 ref (%)',
                            color: th.text,
                            padding: { top: 10 },
                            font: { size: 11.5 },
                        },
                    },
                    y: {
                        min: domains.y.min,
                        max: domains.y.max,
                        border: { display: false },
                        grid: { color: th.grid, drawTicks: false },
                        afterBuildTicks: (axis) => {
                            axis.ticks = domains.y.ticks.map((value) => ({ value }));
                        },
                        ticks: {
                            color: th.text,
                            padding: 8,
                            font: { size: 11.5 },
                        },
                        title: {
                            display: true,
                            text: 'p90 temp (°C) · 90th-pct pixel LST',
                            color: th.text,
                            padding: { bottom: 10 },
                            font: { size: 11.5 },
                        },
                    },
                },
            },
        };
    }, [compact, data, domains, resolvedTheme, stats]);

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col">
            <div className="relative min-h-[340px] flex-1 sm:min-h-[220px]">
                <ChartCanvas
                    id="dashMiniChart"
                    config={config}
                    ariaLabel={ariaLabel}
                    replayOnVisible={false}
                />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-white/6 pt-3 text-[12px]">
                <span className="text-[#999]">
                    {correlationText} across all {data.length} monitored barangays
                    {data.length > 0 ? (
                        <>
                            {' '}
                            · {lowCanopyCount} in the 0–15% canopy band
                            {lowCanopyPriority > 0
                                ? ` (${lowCanopyPriority} priority)`
                                : ''}
                        </>
                    ) : null}
                </span>
                <span className="flex items-center gap-3">
                    {priorityCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#999]">
                            <span
                                className={`inline-block h-[9px] w-[9px] rounded-full border-[1.5px] bg-primary ${
                                    resolvedTheme === 'light'
                                        ? 'border-[#7d5a00]'
                                        : 'border-[#ffd23f]'
                                }`}
                                aria-hidden="true"
                            ></span>
                            Priority hotspot
                        </span>
                    ) : null}
                    {stats ? (
                        <span
                            className="font-semibold tabular-nums text-[#aaa]"
                            title={`Pearson correlation across the ${data.length} barangays in this view. Correlation does not imply causation.`}
                        >
                            r = {stats.r < 0 ? '−' : ''}
                            {Math.abs(stats.r).toFixed(2)}
                        </span>
                    ) : null}
                </span>
            </div>
            <button
                type="button"
                aria-expanded={showTable}
                aria-controls="dashboard-scatter-table"
                onClick={() => setShowTable((value) => !value)}
                className="mt-2 inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2 border-none bg-transparent p-0 text-[12.5px] font-semibold text-[#999] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
                <i
                    className={`fa-solid fa-chevron-${showTable ? 'down' : 'right'} text-[10px]`}
                    aria-hidden="true"
                ></i>
                {showTable ? 'Hide data table' : 'View data table'}
            </button>
            {showTable ? (
                <div
                    id="dashboard-scatter-table"
                    role="region"
                    aria-label="Scatter data table"
                    tabIndex={0}
                    className="mt-2 max-h-[260px] overflow-auto rounded-[12px] border border-white/8 bg-white/[.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                    <table className="w-full border-collapse text-left text-[12px] tabular-nums">
                        <caption className="sr-only">
                            Barangay tree canopy (WorldCover 2021 reference),
                            p90 surface temperature, priority flag, and residents.
                        </caption>
                        <thead>
                            <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-normal text-[#999] sm:text-[11px] sm:tracking-[.06em]">
                                <th
                                    scope="col"
                                    className="px-1.5 py-2 align-bottom font-medium sm:px-3"
                                >
                                    Barangay
                                </th>
                                <th
                                    scope="col"
                                    className="px-1.5 py-2 text-right align-bottom font-medium sm:px-3"
                                >
                                    Canopy 2021 ref (%)
                                </th>
                                <th
                                    scope="col"
                                    className="px-1.5 py-2 text-right align-bottom font-medium sm:px-3"
                                >
                                    p90 temp (°C)
                                </th>
                                <th
                                    scope="col"
                                    className="px-1.5 py-2 align-bottom font-medium sm:px-3"
                                >
                                    Priority
                                </th>
                                <th
                                    scope="col"
                                    className="px-1.5 py-2 text-right align-bottom font-medium sm:px-3"
                                >
                                    Residents
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {tableRows.map((row) => (
                                <tr
                                    key={row.psgc || row.name}
                                    className="border-b border-white/6 text-[#ccc] last:border-b-0"
                                >
                                    <th
                                        scope="row"
                                        className="px-1.5 py-2 text-left font-medium text-white sm:px-3"
                                    >
                                        {row.name}
                                    </th>
                                    <td className="px-1.5 py-2 text-right sm:px-3">
                                        {row.tree_cover_pct.toFixed(1)}%
                                    </td>
                                    <td className="px-1.5 py-2 text-right sm:px-3">
                                        {row.p90_lst != null
                                            ? `${row.p90_lst.toFixed(1)}°C`
                                            : '—'}
                                    </td>
                                    <td className="px-1.5 py-2 sm:px-3">
                                        {row.priority ? 'Yes' : 'No'}
                                    </td>
                                    <td className="px-1.5 py-2 text-right sm:px-3">
                                        {row.population != null
                                            ? formatPopulation(row.population)
                                            : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : null}
        </div>
    );
}
