import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import { usePreferences } from '../preferences/PreferencesContext';
import Page from '../components/layout/Page';
import StatGrid from '../components/layout/StatGrid';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import Toast, { type ToastMessage } from '../components/common/Toast';
import StatCard from '../components/dashboard/StatCard';
import LandCoverDonut from '../components/canopy/LandCoverDonut';
import CanopyMap from '../components/canopy/CanopyMap';
import CanopyInspector from '../components/canopy/CanopyInspector';
import { SplitPanel } from '../components/common/LayoutPrimitives';
import {
    loadBarangayBoundaries,
    type BarangayBoundaries,
} from '../components/map/barangayBorders';
import { downloadCsvFile } from '../utils/reportExport';
import {
    availableCanopyYears,
    buildCanopyCsv,
    canopyCsvFilename,
    canopyYearLabel,
    compareCanopyYears,
    getCanopyValue,
} from '../utils/canopySeries';
import {
    formatCanopyChange,
    formatPopulation,
} from '../utils/decisionData';
import type { SnapshotBarangay, StatCardData } from '../types';

type SortKey = 'loss' | 'gain' | 'name' | 'high' | 'low';

const SELECT_CLASSES =
    'h-[40px] w-full cursor-pointer rounded-[10px] border border-white/10 bg-white/[.04] px-3 text-[12.5px] text-[#ddd] outline-none transition hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-white/35 sm:w-auto sm:max-w-[290px]';
const PRESET_CLASSES = (active: boolean) =>
    `inline-flex min-h-[36px] cursor-pointer items-center rounded-[9px] border px-3 text-[12px] font-medium transition duration-200 ${
        active
            ? 'border-mint/40 bg-mint/10 text-mint'
            : 'border-white/10 bg-white/[.04] text-[#bbb] hover:bg-white/8 hover:text-white'
    }`;
const SEGMENT_CLASSES = (active: boolean) =>
    `inline-flex min-h-[36px] cursor-pointer items-center rounded-[8px] px-3 text-[12px] font-semibold transition duration-200 ${
        active
            ? 'bg-gradient-to-r from-primary to-accent text-white shadow-[0_4px_14px_rgba(var(--accent-glow),.28)]'
            : 'text-[#999] hover:bg-white/[.06] hover:text-white'
    }`;
const EXPORT_BTN_CLASSES =
    'inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[12px] border border-white/[.14] bg-white/5 p-[9px_14px] text-[12.5px] font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-white/9';

function sortValue(
    row: SnapshotBarangay,
    baseYear: number,
    compareYear: number,
): number | null {
    const base = getCanopyValue(row, baseYear);
    const compare = getCanopyValue(row, compareYear);
    if (base == null || compare == null) return null;
    return Math.round((compare - base) * 10) / 10;
}

export default function Canopy() {
    const { selected: activeCity } = useCity();
    const { resolvedTheme } = usePreferences();
    const fetcher = useCallback(
        () => api.getHotspotSnapshot(activeCity),
        [activeCity],
    );
    const resource = useApiResource(fetcher);
    const snapshot = resource.data;
    const summary = snapshot?.summary ?? null;
    const series = summary?.canopy_series ?? null;

    const [baseYear, setBaseYear] = useState(2021);
    const [compareYear, setCompareYear] = useState(2026);
    const [mode, setMode] = useState<'cover' | 'change'>('change');
    const [selectedPsgc, setSelectedPsgc] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState<SortKey>('loss');
    const [boundaries, setBoundaries] = useState<BarangayBoundaries | null>(null);
    const [boundariesLoading, setBoundariesLoading] = useState(false);
    const [boundariesError, setBoundariesError] = useState(false);
    const [toast, setToast] = useState<ToastMessage | null>(null);

    const years = useMemo(
        () => (snapshot ? availableCanopyYears(snapshot) : []),
        [snapshot],
    );
    const minYear = years[0] ?? 2019;
    const maxYear = years[years.length - 1] ?? 2026;
    const safeBase = years.includes(baseYear)
        ? baseYear
        : (series?.baseline_year ?? minYear);
    const safeCompare = years.includes(compareYear)
        ? compareYear
        : (series?.latest_year ?? maxYear);

    useEffect(() => {
        if (!snapshot) return;
        const nextYears = availableCanopyYears(snapshot);
        if (!nextYears.length) return;
        const nextBase = snapshot.summary.canopy_series?.baseline_year ?? nextYears[0];
        const nextCompare =
            snapshot.summary.canopy_series?.latest_year ??
            nextYears[nextYears.length - 1];
        setBaseYear(nextBase);
        setCompareYear(nextCompare);
        setMode('change');
        setSelectedPsgc(null);
        setSearch('');
        setSortBy('loss');
    }, [snapshot]);

    useEffect(() => {
        let active = true;
        setBoundaries(null);
        setBoundariesError(false);
        setBoundariesLoading(true);
        loadBarangayBoundaries(activeCity)
            .then((data) => {
                if (active) setBoundaries(data);
            })
            .catch(() => {
                if (active) setBoundariesError(true);
            })
            .finally(() => {
                if (active) setBoundariesLoading(false);
            });
        return () => {
            active = false;
        };
    }, [activeCity]);

    useEffect(() => {
        if (!snapshot || selectedPsgc != null) return;
        const candidates = snapshot.barangays.filter((row) => {
            const base = getCanopyValue(row, safeBase);
            const compare = getCanopyValue(row, safeCompare);
            return base != null && compare != null;
        });
        candidates.sort((a, b) => {
            const aChange =
                (getCanopyValue(a, safeCompare) ?? 0) -
                (getCanopyValue(a, safeBase) ?? 0);
            const bChange =
                (getCanopyValue(b, safeCompare) ?? 0) -
                (getCanopyValue(b, safeBase) ?? 0);
            return aChange - bChange || b.tree_cover_pct - a.tree_cover_pct;
        });
        setSelectedPsgc(
            candidates[0]?.psgc ?? snapshot.barangays[0]?.psgc ?? null,
        );
    }, [snapshot, selectedPsgc, safeBase, safeCompare]);

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => setToast(null), 3200);
        return () => window.clearTimeout(timer);
    }, [toast]);

    const comparison = useMemo(
        () =>
            snapshot
                ? compareCanopyYears(snapshot.barangays, safeBase, safeCompare)
                : null,
        [snapshot, safeBase, safeCompare],
    );

    const selectedRow =
        snapshot?.barangays.find(
            (row) => String(row.psgc) === String(selectedPsgc),
        ) ?? null;

    const yearDetails = series?.year_details ?? [];
    const sceneMin = yearDetails.length
        ? Math.min(...yearDetails.map((detail) => detail.scenes))
        : null;
    const sceneMax = yearDetails.length
        ? Math.max(...yearDetails.map((detail) => detail.scenes))
        : null;

    const tableRows = useMemo(() => {
        if (!snapshot) return [];
        const term = search.trim().toLowerCase();
        const rows = snapshot.barangays
            .map((row) => ({
                row,
                base: getCanopyValue(row, safeBase),
                compare: getCanopyValue(row, safeCompare),
                change: sortValue(row, safeBase, safeCompare),
            }))
            .filter(({ row }) => !term || row.name.toLowerCase().includes(term));
        rows.sort((a, b) => {
            if (sortBy === 'name') {
                return a.row.name.localeCompare(b.row.name, undefined, {
                    numeric: true,
                });
            }
            if (sortBy === 'high' || sortBy === 'low') {
                const av = a.compare;
                const bv = b.compare;
                if (av == null && bv == null) return 0;
                if (av == null) return 1;
                if (bv == null) return -1;
                return sortBy === 'high' ? bv - av : av - bv;
            }
            const av = a.change;
            const bv = b.change;
            if (av == null && bv == null) {
                return a.row.name.localeCompare(b.row.name, undefined, {
                    numeric: true,
                });
            }
            if (av == null) return 1;
            if (bv == null) return -1;
            return sortBy === 'loss'
                ? av - bv || a.row.name.localeCompare(b.row.name, undefined, { numeric: true })
                : bv - av || a.row.name.localeCompare(b.row.name, undefined, { numeric: true });
        });
        return rows;
    }, [snapshot, search, sortBy, safeBase, safeCompare]);

    function applyPreset(preset: number | 'max') {
        if (preset === 'max') {
            setBaseYear(minYear);
            setCompareYear(maxYear);
            return;
        }
        const anchor = safeCompare;
        let nextBase = Math.max(minYear, anchor - preset);
        if (nextBase === anchor && nextBase > minYear) nextBase -= 1;
        setBaseYear(nextBase);
    }

    function nearestOtherYear(year: number): number {
        return (
            [...years]
                .filter((candidate) => candidate !== year)
                .sort(
                    (a, b) =>
                        Math.abs(a - year) - Math.abs(b - year) || a - b,
                )[0] ?? year
        );
    }

    function handleBaseChange(year: number) {
        setBaseYear(year);
        if (year === safeCompare) setCompareYear(nearestOtherYear(year));
    }

    function handleCompareChange(year: number) {
        setCompareYear(year);
        if (year === safeBase) setBaseYear(nearestOtherYear(year));
    }

    const activePreset: number | 'max' | null =
        safeBase === minYear && safeCompare === maxYear
            ? 'max'
            : [1, 3, 5].includes(safeCompare - safeBase)
              ? safeCompare - safeBase
              : null;

    function handleExportCsv() {
        if (!snapshot || !series) return;
        try {
            downloadCsvFile(
                canopyCsvFilename(
                    snapshot.meta.city,
                    safeBase,
                    safeCompare,
                ),
                buildCanopyCsv(snapshot, safeBase, safeCompare),
            );
            setToast({
                id: Date.now(),
                text: `Canopy CSV exported (${snapshot.barangays.length} barangays, ${safeBase}→${safeCompare}).`,
                tone: 'success',
            });
        } catch {
            setToast({
                id: Date.now(),
                text: 'Could not export the canopy CSV file.',
                tone: 'error',
            });
        }
    }

    const stats: StatCardData[] = [];
    if (snapshot && comparison && series) {
        const validation = series.validation;
        const change = comparison.changePp;
        stats.push(
            {
                icon: 'fa-leaf',
                tone: 'green',
                value:
                    comparison.compareMean != null
                        ? comparison.compareMean.toFixed(1)
                        : '—',
                valueSuffix: '%',
                label: `Canopy Proxy Cover · ${safeCompare}`,
                trendIcon:
                    change == null
                        ? 'fa-minus'
                        : change < 0
                          ? 'fa-arrow-trend-down'
                          : change > 0
                            ? 'fa-arrow-trend-up'
                            : 'fa-minus',
                trend:
                    change == null ? 'Unavailable' : formatCanopyChange(change),
                trendNote: change == null ? '' : `vs ${safeBase}`,
                trendTone:
                    change == null
                        ? 'neutral'
                        : change < 0
                          ? 'negative'
                          : change > 0
                            ? 'positive'
                            : 'neutral',
            },
            {
                icon: 'fa-arrows-left-right',
                tone:
                    change == null ? 'blue' : change < 0 ? 'red' : change > 0 ? 'green' : 'blue',
                value:
                    change == null
                        ? '—'
                        : formatCanopyChange(change).replace(' pp', ''),
                valueSuffix: change == null ? undefined : 'pp',
                label: `Proxy Change · ${safeBase}→${safeCompare}`,
                trendIcon: 'fa-layer-group',
                trend: `${comparison.losing} lower · ${comparison.gaining} higher`,
                trendNote: `${comparison.compared} barangays compared`,
                trendTone:
                    change == null
                        ? 'neutral'
                        : change < 0
                          ? 'negative'
                          : change > 0
                            ? 'positive'
                            : 'neutral',
            },
            {
                icon: 'fa-tree',
                tone: 'green',
                value:
                    comparison.compareMean != null
                        ? comparison.treeAreaHa.toLocaleString()
                        : '—',
                valueSuffix:
                    comparison.compareMean != null ? ' ha' : undefined,
                label: `Proxy Tree Area · ${safeCompare}`,
                trendIcon: 'fa-satellite',
                trend: `Jan–May ${safeCompare}`,
                trendNote: 'Sentinel-2 dry-season median',
                trendTone: 'neutral',
            },
            {
                icon: 'fa-clipboard-check',
                tone: 'blue',
                value:
                    validation.mae_pp != null
                        ? validation.mae_pp.toFixed(1)
                        : '—',
                valueSuffix: validation.mae_pp != null ? 'pp MAE' : undefined,
                label: `2021 Proxy Check · NCR`,
                trendIcon: 'fa-chart-line',
                trend:
                    validation.correlation != null
                        ? `r = ${validation.correlation.toFixed(2)}`
                        : 'Validation unavailable',
                trendNote: validation.valid_barangays
                    ? `${validation.valid_barangays.toLocaleString()} NCR barangays`
                    : '',
                trendTone: 'neutral',
            },
        );
    }

    return (
        <Page>
            {resource.error ? (
                <div className="mb-4 flex items-center gap-2 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] text-[#ffcf8a]">
                    <i className="fa-solid fa-triangle-exclamation text-[12px]"></i>
                    No real snapshot could be loaded. Canopy values are unavailable, not
                    estimated.
                </div>
            ) : null}

            {!snapshot && resource.loading ? (
                <Card>
                    <div className="py-12 text-center text-[13px] text-[#888]">
                        Loading the real {activeCity} canopy snapshot…
                    </div>
                </Card>
            ) : !snapshot ? (
                <Card>
                    <PanelHead title="Canopy Analysis" />
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-12 text-center">
                        <i className="fa-solid fa-satellite-dish text-[20px] text-[#777]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            Canopy values are unavailable for {activeCity}
                        </p>
                        <p className="max-w-[46ch] text-[12px] leading-[1.6] text-[#888]">
                            No real snapshot could be loaded for this city.
                        </p>
                    </div>
                </Card>
            ) : !series || years.length === 0 ? (
                <Card>
                    <PanelHead title="Canopy Analysis" />
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-12 text-center">
                        <i className="fa-solid fa-clock-rotate-left text-[20px] text-[#777]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            Annual canopy series is unavailable for this snapshot
                        </p>
                        <p className="max-w-[56ch] text-[12px] leading-[1.6] text-[#888]">
                            Reference canopy cover is {summary?.canopy_mean_pct.toFixed(1)}%
                            from ESA WorldCover 2021. Updated snapshots carry the
                            Sentinel-2 dry-season proxy series for 2019–2026; older
                            pinned snapshots do not, and nothing is estimated here.
                        </p>
                    </div>
                </Card>
            ) : (
                <>
                    <p className="mb-4 flex items-start gap-2 text-[12px] leading-[1.6] text-[#888]">
                        <i className="fa-solid fa-satellite mt-[2px] text-[11.5px] text-mint"></i>
                        <span>
                            Annual canopy proxy from Sentinel-2 L2A dry-season (Jan–May)
                            imagery, {series.resolution_m} m sampling, calibrated to ESA
                            WorldCover 2021 tree cover. Reference map remains WorldCover
                            2021; the two sources are not mixed in one statistic. Use the
                            year controls below to compare any two epochs from {minYear} to{' '}
                            {maxYear}.
                        </span>
                    </p>

                    <StatGrid columns={4}>
                        {stats.map((stat) => (
                            <StatCard key={stat.label} stat={stat} />
                        ))}
                    </StatGrid>

                    <Card>
                        <PanelHead
                            title="Canopy Explorer"
                            actions={
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-white/8 bg-white/5 p-[6px_12px] text-[11.5px] text-[#bbb]">
                                        {safeBase} → {safeCompare}
                                    </span>
                                    <span className="hidden rounded-full border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[6px_12px] text-[11.5px] text-[#ffb03a] sm:inline-flex">
                                        Sentinel-2 proxy
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleExportCsv}
                                        className={EXPORT_BTN_CLASSES}
                                    >
                                        <i
                                            className="fa-solid fa-file-csv text-[12px]"
                                            aria-hidden="true"
                                        ></i>
                                        Export CSV
                                    </button>
                                </div>
                            }
                        />

                        <div className="mb-4 flex flex-col gap-4 border-b border-white/6 pb-4">
                            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                                <label className="flex min-w-0 flex-col gap-1.5 text-[11px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Baseline year
                                    <select
                                        value={safeBase}
                                        onChange={(event) =>
                                            handleBaseChange(Number(event.target.value))
                                        }
                                        className={SELECT_CLASSES}
                                    >
                                        {years.map((year) => (
                                            <option key={year} value={year}>
                                                {canopyYearLabel(snapshot, year)}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="flex min-w-0 flex-col gap-1.5 text-[11px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Comparison year
                                    <select
                                        value={safeCompare}
                                        onChange={(event) =>
                                            handleCompareChange(Number(event.target.value))
                                        }
                                        className={SELECT_CLASSES}
                                    >
                                        {years.map((year) => (
                                            <option key={year} value={year}>
                                                {canopyYearLabel(snapshot, year)}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[11px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                        Quick range
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {[1, 3, 5].map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                aria-pressed={activePreset === preset}
                                                onClick={() => applyPreset(preset)}
                                                className={PRESET_CLASSES(
                                                    activePreset === preset,
                                                )}
                                            >
                                                {preset} yr
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            aria-pressed={activePreset === 'max'}
                                            onClick={() => applyPreset('max')}
                                            className={PRESET_CLASSES(
                                                activePreset === 'max',
                                            )}
                                        >
                                            Max
                                        </button>
                                    </div>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[11px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                        Map layer
                                    </span>
                                    <div
                                        role="group"
                                        aria-label="Map layer"
                                        className="inline-flex w-fit rounded-[10px] border border-white/10 bg-white/[.04] p-0.5"
                                    >
                                        <button
                                            type="button"
                                            aria-pressed={mode === 'cover'}
                                            onClick={() => setMode('cover')}
                                            className={SEGMENT_CLASSES(mode === 'cover')}
                                        >
                                            Cover · {safeCompare}
                                        </button>
                                        <button
                                            type="button"
                                            aria-pressed={mode === 'change'}
                                            onClick={() => setMode('change')}
                                            className={SEGMENT_CLASSES(mode === 'change')}
                                        >
                                            Change · {safeBase}→{safeCompare}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {comparison &&
                            (comparison.validBase < comparison.totalRows ||
                                comparison.validCompare < comparison.totalRows) ? (
                                <p className="flex items-start gap-2 rounded-[10px] border border-[#ffb03a]/20 bg-[#ffb03a]/[.06] px-3 py-2 text-[11.5px] leading-relaxed text-[#ffcf8a]">
                                    <i
                                        className="fa-solid fa-circle-info mt-[2px] text-[10.5px]"
                                        aria-hidden="true"
                                    ></i>
                                    <span>
                                        {comparison.totalRows - comparison.validCompare}{' '}
                                        barangays have no clear {safeCompare} proxy
                                        observation and{' '}
                                        {comparison.totalRows - comparison.validBase} have no{' '}
                                        {safeBase} observation. Missing values are shown
                                        as unavailable, never filled in.
                                    </span>
                                </p>
                            ) : null}

                            <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[#888]">
                                <i
                                    className="fa-solid fa-circle-info mt-[0.5px] text-[11px] text-accent"
                                    aria-hidden="true"
                                ></i>
                                <span>
                                    {series.note} The reference map remains ESA
                                    WorldCover 2021 v200 and is validated NCR-wide
                                    against the 2021 proxy (MAE{' '}
                                    {series.validation.mae_pp != null
                                        ? `${series.validation.mae_pp.toFixed(1)} pp`
                                        : '—'}
                                    {series.validation.correlation != null
                                        ? `, r = ${series.validation.correlation.toFixed(2)}`
                                        : ''}
                                    ).
                                </span>
                            </p>
                        </div>

                        <SplitPanel
                            left={
                                <div className="min-w-0">
                                    <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                        <h4 className="text-[12.5px] font-semibold text-white">
                                            {mode === 'cover'
                                                ? `Canopy cover proxy · ${safeCompare}`
                                                : `Canopy proxy change · ${safeBase}→${safeCompare}`}
                                        </h4>
                                        <span className="text-[10.5px] font-medium uppercase tracking-[.08em] text-[#888]">
                                            {snapshot.meta.city} · click a barangay
                                        </span>
                                    </div>
                                    <CanopyMap
                                        snapshot={snapshot}
                                        boundaries={boundaries}
                                        boundariesLoading={boundariesLoading}
                                        boundariesError={boundariesError}
                                        baseYear={safeBase}
                                        compareYear={safeCompare}
                                        mode={mode}
                                        years={years}
                                        selectedPsgc={selectedPsgc}
                                        onSelect={setSelectedPsgc}
                                        resolvedTheme={resolvedTheme}
                                    />
                                </div>
                            }
                            right={
                                <CanopyInspector
                                    snapshot={snapshot}
                                    row={selectedRow}
                                    years={years}
                                    baseYear={safeBase}
                                    compareYear={safeCompare}
                                />
                            }
                        />
                    </Card>

                    <Card>
                        <PanelHead
                            title={`Canopy by Barangay · ${safeBase}→${safeCompare}`}
                            actions={
                                <span className="rounded-full border border-white/8 bg-white/5 p-[6px_12px] text-[11.5px] text-[#999]">
                                    {comparison?.compared ?? 0} of{' '}
                                    {snapshot.barangays.length} compared
                                </span>
                            }
                        />

                        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="relative w-full sm:max-w-[320px]">
                                <i
                                    className="fa-solid fa-magnifying-glass pointer-events-none absolute left-[13px] top-1/2 -translate-y-1/2 text-[11.5px] text-[#888]"
                                    aria-hidden="true"
                                ></i>
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Search barangay…"
                                    aria-label="Search canopy table"
                                    className="w-full rounded-[10px] border border-white/10 bg-white/[.04] py-2.5 pl-[34px] pr-8 text-[13px] text-white outline-none placeholder:text-[#888] focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)]"
                                />
                                {search ? (
                                    <button
                                        type="button"
                                        onClick={() => setSearch('')}
                                        aria-label="Clear barangay search"
                                        className="absolute right-[7px] top-1/2 flex h-[26px] w-[26px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#bbb] transition hover:bg-white/10 hover:text-white"
                                    >
                                        <i
                                            className="fa-solid fa-xmark text-[11.5px]"
                                            aria-hidden="true"
                                        ></i>
                                    </button>
                                ) : null}
                            </div>
                            <label className="flex items-center gap-2 text-[11.5px] text-[#999]">
                                <span className="font-semibold uppercase tracking-[.08em]">
                                    Sort
                                </span>
                                <select
                                    value={sortBy}
                                    onChange={(event) =>
                                        setSortBy(event.target.value as SortKey)
                                    }
                                    aria-label="Sort canopy table"
                                    className="h-[36px] cursor-pointer rounded-[9px] border border-white/10 bg-white/[.04] px-2.5 text-[12px] text-[#ddd] outline-none transition hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-white/35"
                                >
                                    <option value="loss">Largest decrease</option>
                                    <option value="gain">Largest increase</option>
                                    <option value="high">Highest cover</option>
                                    <option value="low">Lowest cover</option>
                                    <option value="name">Name A–Z</option>
                                </select>
                            </label>
                        </div>

                        {tableRows.length === 0 ? (
                            <div className="rounded-[14px] border border-dashed border-white/10 bg-white/[.02] px-6 py-10 text-center text-[12.5px] text-[#888]">
                                No barangay matches “{search}”.
                            </div>
                        ) : (
                            <div className="inspector-scroll max-h-[480px] overflow-y-auto rounded-[14px] border border-white/6">
                                <div className="sticky top-0 z-10 hidden grid-cols-[minmax(0,1fr)_88px_88px_104px] items-center gap-x-3 border-b border-white/8 bg-white/[.04] px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[.08em] text-[#888] backdrop-blur-xl sm:grid">
                                    <span>Barangay</span>
                                    <span className="text-right">{safeBase}</span>
                                    <span className="text-right">{safeCompare}</span>
                                    <span className="text-right">Proxy change</span>
                                </div>
                                {tableRows.map(({ row, base, compare, change }) => {
                                    const selected =
                                        String(row.psgc) === String(selectedPsgc);
                                    const loss = change != null && change < 0;
                                    const gain = change != null && change > 0;
                                    const changeClass = loss
                                        ? 'text-[#ff5577]'
                                        : gain
                                          ? 'text-mint'
                                          : 'text-[#999]';
                                    return (
                                        <button
                                            key={row.psgc || row.name}
                                            type="button"
                                            onClick={() => setSelectedPsgc(row.psgc)}
                                            aria-pressed={selected}
                                            className={`flex w-full cursor-pointer items-center justify-between gap-3 border-b border-white/5 px-4 py-3 text-left text-[12px] transition duration-150 last:border-b-0 sm:grid sm:grid-cols-[minmax(0,1fr)_88px_88px_104px] sm:gap-x-3 ${
                                                selected
                                                    ? 'bg-white/[.07]'
                                                    : 'hover:bg-white/[.035]'
                                            }`}
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate font-medium text-[#ddd]">
                                                    {row.name}
                                                </span>
                                                <span className="block text-[10.5px] text-[#777] sm:hidden">
                                                    {base != null
                                                        ? `${base.toFixed(1)}% → `
                                                        : '— → '}
                                                    {compare != null
                                                        ? `${compare.toFixed(1)}%`
                                                        : '—'}
                                                    {row.p90_lst != null
                                                        ? ` · ${row.p90_lst.toFixed(1)}°C p90`
                                                        : ''}
                                                </span>
                                                <span className="hidden truncate text-[10.5px] text-[#777] sm:block">
                                                    {row.p90_lst != null
                                                        ? `${row.p90_lst.toFixed(1)}°C p90`
                                                        : 'No LST reading'}
                                                    {row.priority ? ' · Priority' : ''}
                                                    {row.population != null
                                                        ? ` · ${formatPopulation(row.population, { compact: true })} residents`
                                                        : ''}
                                                </span>
                                            </span>
                                            <span className="hidden text-right tabular-nums text-[#aaa] sm:block">
                                                {base != null
                                                    ? `${base.toFixed(1)}%`
                                                    : '—'}
                                            </span>
                                            <span className="hidden text-right tabular-nums text-[#ccc] sm:block">
                                                {compare != null
                                                    ? `${compare.toFixed(1)}%`
                                                    : '—'}
                                            </span>
                                            <strong
                                                className={`shrink-0 text-right tabular-nums ${changeClass}`}
                                            >
                                                {formatCanopyChange(change)}
                                            </strong>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        <p className="mt-3 flex items-start gap-2 border-t border-white/6 pt-3 text-[11.5px] leading-relaxed text-[#888]">
                            <i
                                className="fa-solid fa-circle-info mt-[1px] text-[11px] text-accent"
                                aria-hidden="true"
                            ></i>
                            <span>
                                Table ordered by the selected sort; change is comparison
                                minus baseline in percentage points. Missing proxy values
                                stay unavailable rather than being imputed. Reference
                                WorldCover 2021 cover is used for heat-priority logic and
                                is not part of this proxy table.
                            </span>
                        </p>
                    </Card>

                    <Card>
                        <PanelHead
                            title="Proxy Validation & Caveats"
                            actions={
                                <span className="rounded-full border border-white/8 bg-white/5 p-[6px_12px] text-[11.5px] text-[#999]">
                                    NCR-wide · 2021 check
                                </span>
                            }
                        />
                        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
                            <div className="min-w-0">
                                <h4 className="text-[11px] font-semibold uppercase tracking-[.09em] text-[#999]">
                                    Validation against ESA WorldCover 2021 v200
                                </h4>
                                <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[12px] border border-white/6 bg-white/[.08] sm:grid-cols-3">
                                    {[
                                        {
                                            label: 'Pixel F1',
                                            value:
                                                series.validation.f1 != null
                                                    ? series.validation.f1.toFixed(3)
                                                    : '—',
                                        },
                                        {
                                            label: 'Precision',
                                            value:
                                                series.validation.precision != null
                                                    ? series.validation.precision.toFixed(3)
                                                    : '—',
                                        },
                                        {
                                            label: 'Recall',
                                            value:
                                                series.validation.recall != null
                                                    ? series.validation.recall.toFixed(3)
                                                    : '—',
                                        },
                                        {
                                            label: 'Barangay MAE',
                                            value:
                                                series.validation.mae_pp != null
                                                    ? `${series.validation.mae_pp.toFixed(1)} pp`
                                                    : '—',
                                        },
                                        {
                                            label: 'Mean bias',
                                            value:
                                                series.validation.bias_pp != null
                                                    ? `${series.validation.bias_pp >= 0 ? '+' : '−'}${Math.abs(series.validation.bias_pp).toFixed(1)} pp`
                                                    : '—',
                                        },
                                        {
                                            label: 'Correlation',
                                            value:
                                                series.validation.correlation != null
                                                    ? `r = ${series.validation.correlation.toFixed(2)}`
                                                    : '—',
                                        },
                                    ].map((metric) => (
                                        <div
                                            key={metric.label}
                                            className="bg-white/[.02] px-3 py-2.5"
                                        >
                                            <dt className="text-[10px] font-medium uppercase tracking-[.07em] text-[#888]">
                                                {metric.label}
                                            </dt>
                                            <dd className="mt-0.5 text-[14px] font-semibold tabular-nums text-white">
                                                {metric.value}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                                <p className="mt-3 text-[11.5px] leading-relaxed text-[#888]">
                                    Pixel metrics compare the 2021 thresholded NDVI mask
                                    (NDVI ≥ {series.threshold.toFixed(2)}) against
                                    WorldCover tree pixels; barangay metrics compare 2021
                                    proxy and WorldCover tree-cover percentages across{' '}
                                    {series.validation.valid_barangays?.toLocaleString() ??
                                        '—'}{' '}
                                    NCR barangays.
                                </p>
                                {series.baseline_mean_pct != null &&
                                summary?.canopy_mean_pct != null ? (
                                    <p className="mt-2 text-[11.5px] leading-relaxed text-[#999]">
                                        In {activeCity}, the area-weighted 2021 proxy reads{' '}
                                        <strong className="font-semibold text-[#ddd]">
                                            {series.baseline_mean_pct.toFixed(1)}%
                                        </strong>{' '}
                                        against{' '}
                                        <strong className="font-semibold text-[#ddd]">
                                            {summary.canopy_mean_pct.toFixed(1)}%
                                        </strong>{' '}
                                        on the WorldCover 2021 reference map. The threshold
                                        favors tree recall over precision, so proxy levels can
                                        run above the reference: compare years within the
                                        proxy series and keep WorldCover 2021 as the
                                        reference map for heat-priority logic.
                                    </p>
                                ) : null}
                            </div>
                            <div className="min-w-0 lg:border-l lg:border-white/8 lg:pl-5">
                                <h4 className="text-[11px] font-semibold uppercase tracking-[.09em] text-[#999]">
                                    Annual observation coverage
                                </h4>
                                <ul className="mt-3 flex flex-wrap gap-1.5">
                                    {yearDetails.map((detail) => (
                                        <li
                                            key={detail.year}
                                            className="rounded-[9px] border border-white/8 bg-white/[.04] px-2.5 py-1.5 text-[11px] tabular-nums text-[#ccc]"
                                            title={`${detail.year}: ${detail.valid_barangays} of ${summary?.barangay_count ?? snapshot.barangays.length} barangays with a clear observation; ${detail.scenes} scenes; ${detail.season}`}
                                        >
                                            <span className="font-semibold text-white">
                                                {detail.year}
                                            </span>
                                            <span className="ml-1.5 text-[#888]">
                                                {detail.valid_barangays}/
                                                {summary?.barangay_count ??
                                                    snapshot.barangays.length}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-2 text-[11px] leading-relaxed text-[#777]">
                                    {sceneMin != null && sceneMax != null
                                        ? `${sceneMin === sceneMax ? sceneMin : `${sceneMin}–${sceneMax}`} Sentinel-2 L2A scenes per year · Jan–May median NDVI · ${series.resolution_m} m grid`
                                        : `Jan–May median NDVI · ${series.resolution_m} m grid`}
                                    . Barangay-years without a clear scene over the grid are
                                    left unavailable and never imputed.
                                </p>
                                <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-4 text-[11.5px] leading-relaxed text-[#999]">
                                    <li>
                                        These are screening estimates from Sentinel-2 dry-season
                                        imagery, not an official tree-cover census or verified
                                        tree loss.
                                    </li>
                                    <li>
                                        Year-to-year shifts include phenology, atmosphere, and
                                        cloud-mask noise; small differences should be read as
                                        signals for review, not confirmed change.
                                    </li>
                                    <li>
                                        WorldCover 2021 remains the static reference map for
                                        heat, hotspot, and priority metrics; the proxy series is
                                        reported separately.
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </Card>

                    {summary ? (
                        <Card>
                            <PanelHead
                                title="Land Cover Composition"
                                actions={
                                    <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                                        City-wide · ESA WorldCover 2021 reference
                                    </span>
                                }
                            />
                            <LandCoverDonut data={summary.land_cover} />
                            <p className="mt-4 flex items-start gap-2 border-t border-white/6 pt-3 text-[12px] leading-relaxed text-[#999]">
                                <i
                                    className="fa-solid fa-tree mt-[2px] text-[11px] text-accent"
                                    aria-hidden="true"
                                ></i>
                                <span>
                                    Built-up cover is {summary.built_mean_pct.toFixed(1)}% and
                                    reference tree cover is {summary.canopy_mean_pct.toFixed(1)}%
                                    across {activeCity} in ESA WorldCover 2021. The annual
                                    Sentinel-2 proxy series above is a separate monitoring
                                    estimate and is not mixed into this land-cover breakdown.
                                </span>
                            </p>
                        </Card>
                    ) : null}

                    <p className="mt-4 flex flex-wrap items-center gap-2 text-[11.5px] text-[#777]">
                        <i className="fa-solid fa-satellite text-[10.5px] text-mint"></i>
                        Canopy proxy snapshot {snapshot.meta.snapshot_hash?.slice(0, 12) ?? '—'} ·
                        Heat period {snapshot.meta.period_start} to {snapshot.meta.period_end} ·
                        Proxy series {minYear}–{maxYear} ·{' '}
                        <Link to="/mitigation" className="text-accent hover:underline">
                            Track mitigation
                        </Link>
                    </p>
                </>
            )}
            <Toast message={toast} />
        </Page>
    );
}
