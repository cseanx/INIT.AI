import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Link } from 'react-router-dom';
import { api, hotspotSlug } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import { usePreferences } from '../preferences/PreferencesContext';
import Page from '../components/layout/Page';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import { CanopySkeleton } from '../components/common/Skeleton';
import Toast, { type ToastMessage } from '../components/common/Toast';
import InfoPopover from '../components/common/InfoPopover';
import CanopyMap from '../components/canopy/CanopyMap';
import CanopyInspector from '../components/canopy/CanopyInspector';
import CanopyMetricStrip from '../components/canopy/CanopyMetricStrip';
import CanopyValidationCard from '../components/canopy/CanopyValidationCard';
import CanopyLandCoverCard from '../components/canopy/CanopyLandCoverCard';
import { SplitPanel } from '../components/common/LayoutPrimitives';
import {
    loadBarangayBoundaries,
    type BarangayBoundaries,
} from '../components/map/barangayBorders';
import { downloadCsvFile } from '../utils/reportExport';
import {
    applyCanopyPreset,
    availableCanopyYears,
    buildCanopyCsv,
    canopyCsvFilename,
    canopyYearLabel,
    compareCanopyYears,
    getCanopyValue,
    selectCanopyBaseYear,
    selectCanopyCompareYear,
    type CanopyYearPreset,
} from '../utils/canopySeries';
import {
    formatCanopyChange,
    formatPopulation,
} from '../utils/decisionData';
import type { SnapshotBarangay, StatCardData } from '../types';

type SortKey = 'loss' | 'gain' | 'name' | 'high' | 'low';
type TableFilter =
    | 'all'
    | 'priority'
    | 'losing'
    | 'gaining'
    | 'unchanged'
    | 'unavailable';

const PAGE_SIZE = 15;
const FOCUS_RING =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-0';
const SELECT_CLASSES = `min-h-[44px] w-full cursor-pointer rounded-[10px] border border-white/10 bg-white/[.04] px-3 py-2 text-[13px] text-[#ddd] outline-none transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[40px] sm:w-auto sm:max-w-[290px]`;
const PRESET_CLASSES = (active: boolean) =>
    `inline-flex min-h-[44px] cursor-pointer items-center rounded-[9px] border px-3 text-[12.5px] font-medium transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[36px] ${
        active
            ? 'border-mint/40 bg-mint/5 text-mint'
            : 'border-white/10 bg-white/[.04] text-[#bbb] hover:bg-white/8 hover:text-white'
    }`;
const SEGMENT_CLASSES = (active: boolean) =>
    `inline-flex min-h-[44px] cursor-pointer items-center rounded-[8px] px-3 text-[12.5px] font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[36px] ${
        active
            ? 'border border-mint/40 bg-mint/5 text-mint'
            : 'border border-white/10 bg-white/[.04] text-[#bbb] hover:bg-white/8 hover:text-white'
    }`;
const EXPORT_BTN_CLASSES = `inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-white/[.14] bg-white/5 p-[9px_14px] text-[12.5px] font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-white/9 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:hover:bg-white/5 sm:min-h-[40px] ${FOCUS_RING}`;
const SMALL_ACTION_CLASSES = `inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[9px] border border-white/12 bg-white/[.04] px-3 text-[12px] font-medium text-[#ddd] transition hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[34px] ${FOCUS_RING}`;

const SORT_LABELS: Record<SortKey, string> = {
    loss: 'Largest decrease',
    gain: 'Largest increase',
    high: 'Highest cover',
    low: 'Lowest cover',
    name: 'Name A–Z',
};

const FILTER_LABELS: Record<TableFilter, string> = {
    all: 'All barangays',
    priority: 'Priority areas',
    losing: 'Losing canopy proxy',
    gaining: 'Gaining canopy proxy',
    unchanged: 'No change',
    unavailable: 'Unavailable comparison',
};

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
    const [activePreset, setActivePreset] = useState<CanopyYearPreset | null>(null);
    const [mode, setMode] = useState<'cover' | 'change'>('change');
    const [selectedPsgc, setSelectedPsgc] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const deferredSearch = useDeferredValue(search);
    const [filter, setFilter] = useState<TableFilter>('all');
    const [sortBy, setSortBy] = useState<SortKey>('loss');
    const [page, setPage] = useState(1);
    const [boundaries, setBoundaries] = useState<BarangayBoundaries | null>(null);
    const [boundariesLoading, setBoundariesLoading] = useState(false);
    const [boundariesError, setBoundariesError] = useState(false);
    const [boundariesReloadKey, setBoundariesReloadKey] = useState(0);
    const [toast, setToast] = useState<ToastMessage | null>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const rowRefs = useRef(new Map<string, HTMLTableRowElement>());
    const pendingRevealRef = useRef(false);
    const [revealTick, setRevealTick] = useState(0);
    const lastSnapshotKeyRef = useRef<string | null>(null);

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
        const snapshotKey = `${snapshot.meta.city}:${
            snapshot.meta.snapshot_hash ?? snapshot.meta.generated_at
        }`;
        if (lastSnapshotKeyRef.current === snapshotKey) return;
        lastSnapshotKeyRef.current = snapshotKey;
        const nextYears = availableCanopyYears(snapshot);
        if (!nextYears.length) return;
        const nextBase =
            snapshot.summary.canopy_series?.baseline_year ?? nextYears[0];
        const nextCompare =
            snapshot.summary.canopy_series?.latest_year ??
            nextYears[nextYears.length - 1];
        setBaseYear(nextBase);
        setCompareYear(nextCompare);
        const nextMin = nextYears[0];
        const nextMax = nextYears[nextYears.length - 1];
        const span = nextCompare - nextBase;
        setActivePreset(
            nextBase === nextMin && nextCompare === nextMax
                ? 'max'
                : span === 1 || span === 3 || span === 5
                  ? span
                  : null,
        );
        setMode('change');
        setSelectedPsgc(null);
        setSearch('');
        setFilter('all');
        setSortBy('loss');
        setPage(1);
        pendingRevealRef.current = false;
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
    }, [activeCity, boundariesReloadKey]);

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

    const tableRows = useMemo(() => {
        if (!snapshot) return [];
        const term = deferredSearch.trim().toLowerCase();
        const rows = snapshot.barangays
            .map((row) => ({
                row,
                base: getCanopyValue(row, safeBase),
                compare: getCanopyValue(row, safeCompare),
                change: sortValue(row, safeBase, safeCompare),
            }))
            .filter(({ row, change }) => {
                const matchesTerm =
                    !term ||
                    row.name.toLowerCase().includes(term) ||
                    String(row.psgc).includes(term);
                if (!matchesTerm) return false;
                if (filter === 'priority') return row.priority;
                if (filter === 'losing') return change != null && change < 0;
                if (filter === 'gaining') return change != null && change > 0;
                if (filter === 'unchanged') return change === 0;
                if (filter === 'unavailable') return change == null;
                return true;
            });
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
                ? av - bv ||
                      a.row.name.localeCompare(b.row.name, undefined, {
                          numeric: true,
                      })
                : bv - av ||
                      a.row.name.localeCompare(b.row.name, undefined, {
                          numeric: true,
                      });
        });
        return rows;
    }, [snapshot, deferredSearch, filter, sortBy, safeBase, safeCompare]);

    const pageCount = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
    const safePage = Math.min(page, pageCount);
    const tableRowsRef = useRef(tableRows);
    const safePageRef = useRef(safePage);
    tableRowsRef.current = tableRows;
    safePageRef.current = safePage;
    const pagedRows = tableRows.slice(
        (safePage - 1) * PAGE_SIZE,
        safePage * PAGE_SIZE,
    );
    const selectedIndex = tableRows.findIndex(
        (item) => String(item.row.psgc) === String(selectedPsgc),
    );
    const selectedInTable = selectedIndex >= 0;
    const selectedPage =
        selectedInTable ? Math.floor(selectedIndex / PAGE_SIZE) + 1 : null;
    const selectedHiddenByFilter =
        Boolean(selectedRow) &&
        !selectedInTable &&
        (deferredSearch.trim() !== '' || filter !== 'all');
    const selectedOffPage =
        Boolean(selectedRow) &&
        selectedInTable &&
        selectedPage != null &&
        selectedPage !== safePage;

    useEffect(() => {
        if (page > pageCount) setPage(pageCount);
    }, [page, pageCount]);

    useEffect(() => {
        if (!pendingRevealRef.current) return;
        pendingRevealRef.current = false;
        if (!selectedPsgc) return;
        const rowElement = rowRefs.current.get(String(selectedPsgc));
        if (rowElement) {
            rowElement.scrollIntoView({ block: 'nearest' });
        }
    }, [selectedPsgc, safePage, revealTick, tableRows]);

    function handlePreset(preset: CanopyYearPreset) {
        const pair = applyCanopyPreset(years, preset, safeCompare);
        setBaseYear(pair.baseYear);
        setCompareYear(pair.compareYear);
        setActivePreset(preset);
    }

    function handleBaseChange(year: number) {
        const pair = selectCanopyBaseYear(years, year, safeCompare);
        setBaseYear(pair.baseYear);
        setCompareYear(pair.compareYear);
        setActivePreset(null);
    }

    function handleCompareChange(year: number) {
        const pair = selectCanopyCompareYear(years, safeBase, year);
        setBaseYear(pair.baseYear);
        setCompareYear(pair.compareYear);
        setActivePreset(null);
    }

    const handleMapSelect = useCallback((psgc: string) => {
        setSelectedPsgc(psgc);
        pendingRevealRef.current = true;
        setRevealTick((tick) => tick + 1);
        const index = tableRowsRef.current.findIndex(
            (item) => String(item.row.psgc) === String(psgc),
        );
        if (index >= 0) {
            const targetPage = Math.floor(index / PAGE_SIZE) + 1;
            if (targetPage !== safePageRef.current) setPage(targetPage);
        }
    }, []);

    const handleRetryBoundaries = useCallback(() => {
        setBoundariesReloadKey((key) => key + 1);
    }, []);

    function clearTableFilters() {
        setSearch('');
        setFilter('all');
        setPage(1);
        window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }

    function goToPage(nextPage: number) {
        setPage(Math.max(1, Math.min(pageCount, nextPage)));
    }

    function handleExportCsv() {
        if (!snapshot || !series) return;
        try {
            const orderedRows = tableRows.map(({ row }) => row);
            downloadCsvFile(
                canopyCsvFilename(
                    snapshot.meta.city,
                    safeBase,
                    safeCompare,
                ),
                buildCanopyCsv(snapshot, safeBase, safeCompare, {
                    barangays: orderedRows,
                }),
            );
            setToast({
                id: Date.now(),
                text: `Canopy CSV exported (${orderedRows.length} barangay${orderedRows.length === 1 ? '' : 's'}, ${safeBase}→${safeCompare}${orderedRows.length !== snapshot.barangays.length ? ', current view' : ''}).`,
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

    const stats = useMemo<StatCardData[]>(() => {
        if (!snapshot || !comparison || !series) return [];
        const validation = series.validation;
        const change = comparison.changePp;
        return [
            {
                icon: 'fa-leaf',
                tone: 'green',
                value:
                    comparison.compareMean != null
                        ? comparison.compareMean.toFixed(1)
                        : '—',
                valueSuffix: '%',
                label: `Canopy proxy cover · ${safeCompare}`,
                info: `Area-weighted mean of barangay Sentinel-2 dry-season canopy proxy estimates for ${safeCompare}. Screening estimate, not an official tree-cover census.`,
                trendIcon: 'fa-satellite',
                trend: `Jan–May ${safeCompare} dry season`,
                trendNote: 'Sentinel-2 median',
                trendTone: 'neutral',
            },
            {
                icon: 'fa-arrows-left-right',
                tone:
                    change == null
                        ? 'blue'
                        : change < 0
                          ? 'red'
                          : change > 0
                            ? 'green'
                            : 'blue',
                value:
                    change == null
                        ? '—'
                        : formatCanopyChange(change).replace(' pp', ''),
                valueSuffix: change == null ? undefined : 'pp',
                label: `Proxy change · ${safeBase}→${safeCompare}`,
                info: `Change in area-weighted mean canopy proxy from ${safeBase} to ${safeCompare}, in percentage points (pp). Lower, higher, and unchanged counts are among the ${comparison.compared} barangays with both years observed.`,
                trendIcon: 'fa-layer-group',
                trend: `${comparison.losing} lower · ${comparison.gaining} higher · ${comparison.stable} unchanged`,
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
                label: `Proxy tree area · ${safeCompare}`,
                info: `Estimated canopy area = sum of each barangay's land area × its ${safeCompare} canopy proxy percentage. Screening estimate, not a tree inventory.`,
                trendIcon: 'fa-satellite',
                trend: `Jan–May ${safeCompare}`,
                trendNote: 'area-weighted canopy area',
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
                label: '2021 proxy check',
                info: `Validation of the 2021 Sentinel-2 proxy against ESA WorldCover 2021 tree cover for the active pilot area. MAE = mean absolute error in percentage points (pp); r = correlation. This checks the proxy against the reference map, not year-to-year change.`,
                trendIcon: 'fa-chart-line',
                trend:
                    validation.correlation != null
                        ? `r = ${validation.correlation.toFixed(2)}`
                        : 'Validation unavailable',
                trendNote: validation.valid_barangays
                    ? `${validation.valid_barangays.toLocaleString()} barangays`
                    : '',
                trendTone: 'neutral',
            },
        ];
    }, [snapshot, comparison, series, safeBase, safeCompare]);

    const mitigationHref = `/mitigation?city=${encodeURIComponent(hotspotSlug(activeCity))}${
        selectedRow ? `&barangay=${encodeURIComponent(selectedRow.psgc)}` : ''
    }`;

    return (
        <Page>
            {!snapshot ? (
                resource.loading ? (
                    <Card>
                        <CanopySkeleton
                            label={`Loading the real ${activeCity} canopy snapshot`}
                        />
                    </Card>
                ) : (
                    <Card>
                        <PanelHead level={2} title="Canopy Analysis" />
                        <div className="flex flex-col items-center gap-2 border-y border-dashed border-white/10 py-10 text-center">
                            <i
                                className="fa-solid fa-satellite-dish text-[20px] text-[#888]"
                                aria-hidden="true"
                            ></i>
                            <p className="text-[13px] font-semibold text-[#ddd]">
                                {resource.error
                                    ? `The real ${activeCity} canopy snapshot could not be loaded`
                                    : `Canopy values are unavailable for ${activeCity}`}
                            </p>
                            <p className="max-w-[52ch] text-[12.5px] leading-[1.6] text-[#999]">
                                {resource.error
                                    ? 'No values were estimated. Retry loading the snapshot; your city selection stays in place.'
                                    : 'No real snapshot could be loaded for this city.'}
                            </p>
                            <button
                                type="button"
                                onClick={resource.reload}
                                className={`mt-1 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-white/10 sm:min-h-[36px] ${FOCUS_RING}`}
                            >
                                <i
                                    className="fa-solid fa-rotate-right text-[12px]"
                                    aria-hidden="true"
                                ></i>
                                Retry snapshot
                            </button>
                        </div>
                    </Card>
                )
            ) : !series || years.length === 0 ? (
                <Card>
                    <PanelHead level={2} title="Canopy Analysis" />
                    <div className="flex flex-col items-center gap-2 border-y border-dashed border-white/10 py-10 text-center">
                        <i
                            className="fa-solid fa-clock-rotate-left text-[20px] text-[#888]"
                            aria-hidden="true"
                        ></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            Annual canopy series is unavailable for this snapshot
                        </p>
                        <p className="max-w-[52ch] text-[12.5px] leading-[1.6] text-[#999]">
                            Reference canopy cover is{' '}
                            {summary?.canopy_mean_pct.toFixed(1)}% from ESA WorldCover
                            2021. Updated snapshots carry the Sentinel-2 dry-season
                            proxy series for 2019–2026; older pinned snapshots do not,
                            and nothing is estimated here.
                        </p>
                        <button
                            type="button"
                            onClick={resource.reload}
                            className={`mt-1 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border border-white/15 bg-white/5 px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-white/10 sm:min-h-[36px] ${FOCUS_RING}`}
                        >
                            <i
                                className="fa-solid fa-rotate-right text-[12px]"
                                aria-hidden="true"
                            ></i>
                            Retry snapshot
                        </button>
                    </div>
                </Card>
            ) : (
                <>
                    <Card>
                        <PanelHead
                            level={2}
                            title="Canopy Explorer"
                            actions={
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-[12px] text-[#bbb]">
                                        {safeBase} → {safeCompare} ·{' '}
                                        {safeCompare - safeBase} yr span
                                    </span>
                                    <InfoPopover
                                        label="About the canopy proxy"
                                        title="Canopy proxy"
                                        triggerText="Sentinel-2 proxy"
                                    >
                                        Sentinel-2 L2A dry-season (Jan–May) annual
                                        median NDVI, thresholded and calibrated to ESA
                                        WorldCover 2021 tree cover at{' '}
                                        {series.resolution_m} m. Screening estimate; the
                                        WorldCover 2021 reference map stays separate.
                                        Missing barangay-years stay unavailable. Use the
                                        controls to compare any two years {minYear}–
                                        {maxYear}.
                                    </InfoPopover>
                                    <button
                                        type="button"
                                        onClick={handleExportCsv}
                                        disabled={tableRows.length === 0}
                                        aria-label="Export current filtered table as CSV"
                                        title={
                                            tableRows.length === 0
                                                ? 'No rows to export'
                                                : `Export ${tableRows.length} filtered and sorted barangay rows`
                                        }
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

                        <CanopyMetricStrip stats={stats} />

                        <div className="mt-4 flex flex-col gap-4 border-b border-white/8 pb-4">
                            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                                <label className="flex min-w-0 flex-1 basis-[160px] flex-col gap-1.5 text-[12px] font-semibold uppercase tracking-[.07em] text-[#999] sm:flex-none sm:basis-auto">
                                    Baseline year
                                    <select
                                        value={safeBase}
                                        onChange={(event) =>
                                            handleBaseChange(Number(event.target.value))
                                        }
                                        className={SELECT_CLASSES}
                                    >
                                        {years.map((year) => (
                                            <option
                                                key={year}
                                                value={year}
                                                disabled={year === maxYear}
                                            >
                                                {canopyYearLabel(snapshot, year)}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="flex min-w-0 flex-1 basis-[160px] flex-col gap-1.5 text-[12px] font-semibold uppercase tracking-[.07em] text-[#999] sm:flex-none sm:basis-auto">
                                    Comparison year
                                    <select
                                        value={safeCompare}
                                        onChange={(event) =>
                                            handleCompareChange(Number(event.target.value))
                                        }
                                        className={SELECT_CLASSES}
                                    >
                                        {years.map((year) => (
                                            <option
                                                key={year}
                                                value={year}
                                                disabled={year === minYear}
                                            >
                                                {canopyYearLabel(snapshot, year)}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                                        Quick range
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {([1, 3, 5] as const).map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                aria-pressed={activePreset === preset}
                                                onClick={() => handlePreset(preset)}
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
                                            onClick={() => handlePreset('max')}
                                            className={PRESET_CLASSES(
                                                activePreset === 'max',
                                            )}
                                        >
                                            Max
                                        </button>
                                    </div>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                                        Map layer
                                    </span>
                                    <div
                                        role="group"
                                        aria-label="Map layer"
                                        className="inline-flex w-fit items-center gap-1"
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
                                <p className="flex max-w-[52ch] items-start gap-2 border-t border-white/6 pt-3 text-[12px] leading-relaxed text-[#ccc]">
                                    <i
                                        className="fa-solid fa-circle-info mt-[2px] text-[12px] text-[#999]"
                                        aria-hidden="true"
                                    ></i>
                                    <span>
                                        {comparison.totalRows - comparison.validCompare}{' '}
                                        barangays have no clear {safeCompare} observation
                                        and{' '}
                                        {comparison.totalRows - comparison.validBase} have
                                        no {safeBase} observation.
                                    </span>
                                </p>
                            ) : null}
                        </div>

                        <SplitPanel
                            left={
                                <div className="min-w-0">
                                    <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                        <h3 className="text-[13px] font-semibold text-white">
                                            {mode === 'cover'
                                                ? `Canopy cover proxy · ${safeCompare}`
                                                : `Canopy proxy change · ${safeBase}→${safeCompare}`}
                                        </h3>
                                        <span className="text-[12px] font-medium text-[#999]">
                                            {snapshot.meta.city}
                                            {selectedRow
                                                ? ` · Selected: ${selectedRow.name}`
                                                : ' · No barangay selected'}
                                        </span>
                                    </div>
                                    <CanopyMap
                                        snapshot={snapshot}
                                        boundaries={boundaries}
                                        boundariesLoading={boundariesLoading}
                                        boundariesError={boundariesError}
                                        onRetryBoundaries={handleRetryBoundaries}
                                        baseYear={safeBase}
                                        compareYear={safeCompare}
                                        mode={mode}
                                        years={years}
                                        selectedPsgc={selectedPsgc}
                                        onSelect={handleMapSelect}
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
                            level={2}
                            title={`Canopy proxy by barangay · ${safeBase}→${safeCompare}`}
                            actions={
                                <span className="rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-[12px] text-[#999]">
                                    {tableRows.length} of {snapshot.barangays.length}{' '}
                                    shown
                                </span>
                            }
                        />

                        <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-end">
                                <label className="block min-w-0 flex-1 sm:max-w-[320px]">
                                    <span className="mb-1.5 block text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                                        Search barangay
                                    </span>
                                    <span className="relative block">
                                        <i
                                            className="fa-solid fa-magnifying-glass pointer-events-none absolute left-[13px] top-1/2 -translate-y-1/2 text-[12px] text-[#888]"
                                            aria-hidden="true"
                                        ></i>
                                        <input
                                            ref={searchInputRef}
                                            type="search"
                                            value={search}
                                            onChange={(event) => {
                                                setSearch(event.target.value);
                                                setPage(1);
                                            }}
                                            placeholder="Name or PSGC…"
                                            aria-label="Search canopy table"
                                            className="min-h-[44px] w-full rounded-[10px] border border-white/10 bg-white/[.04] py-2.5 pl-[34px] pr-12 text-[13px] text-white outline-none placeholder:text-[#888] focus:border-primary focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[40px]"
                                        />
                                        {search ? (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearch('');
                                                    setPage(1);
                                                    window.requestAnimationFrame(() =>
                                                        searchInputRef.current?.focus(),
                                                    );
                                                }}
                                                aria-label="Clear barangay search"
                                                className="absolute right-[2px] top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#bbb] transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:h-[32px] sm:w-[32px]"
                                            >
                                                <i
                                                    className="fa-solid fa-xmark text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                        ) : null}
                                    </span>
                                </label>
                                <label className="flex min-w-0 flex-col gap-1.5 text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                                    Filter
                                    <select
                                        value={filter}
                                        onChange={(event) => {
                                            setFilter(event.target.value as TableFilter);
                                            setPage(1);
                                        }}
                                        aria-label="Filter canopy table"
                                        className={SELECT_CLASSES}
                                    >
                                        {(Object.keys(FILTER_LABELS) as TableFilter[]).map(
                                            (key) => (
                                                <option key={key} value={key}>
                                                    {FILTER_LABELS[key]}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                </label>
                                <label className="flex min-w-0 flex-col gap-1.5 text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                                    Sort
                                    <select
                                        value={sortBy}
                                        onChange={(event) => {
                                            setSortBy(event.target.value as SortKey);
                                            setPage(1);
                                        }}
                                        aria-label="Sort canopy table"
                                        className={SELECT_CLASSES}
                                    >
                                        {(Object.keys(SORT_LABELS) as SortKey[]).map(
                                            (key) => (
                                                <option key={key} value={key}>
                                                    {SORT_LABELS[key]}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                </label>
                            </div>
                        </div>

                        {selectedRow && (selectedHiddenByFilter || selectedOffPage) ? (
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-y border-white/8 bg-white/[.03] px-3 py-2 text-[12px] text-[#bbb]">
                                <span>
                                    Selected:{' '}
                                    <strong className="font-medium text-white">
                                        {selectedRow.name}
                                    </strong>{' '}
                                    {selectedHiddenByFilter
                                        ? 'is hidden by the current search or filter.'
                                        : `is on page ${selectedPage}.`}
                                </span>
                                {selectedHiddenByFilter ? (
                                    <button
                                        type="button"
                                        onClick={clearTableFilters}
                                        className={SMALL_ACTION_CLASSES}
                                    >
                                        Clear search &amp; filter
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            selectedPage != null &&
                                            goToPage(selectedPage)
                                        }
                                        className={SMALL_ACTION_CLASSES}
                                    >
                                        Show selected
                                    </button>
                                )}
                            </div>
                        ) : null}

                        {tableRows.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 border-y border-dashed border-white/10 px-6 py-10 text-center text-[12.5px] text-[#999]">
                                <p>
                                    {deferredSearch.trim()
                                        ? `No barangay name or PSGC matches “${deferredSearch.trim()}” with the current filter.`
                                        : 'No barangays match the current filter.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={clearTableFilters}
                                    className={SMALL_ACTION_CLASSES}
                                >
                                    Clear search &amp; filter
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="border-y border-white/8">
                                    <table className="w-full border-collapse text-left">
                                        <caption className="sr-only">
                                            Canopy proxy by barangay for {safeBase} to{' '}
                                            {safeCompare}. Sorted by{' '}
                                            {SORT_LABELS[sortBy].toLowerCase()}.
                                        </caption>
                                        <thead>
                                            <tr className="border-b border-white/8 text-[12px] font-semibold uppercase tracking-[.06em] text-[#999]">
                                                <th
                                                    scope="col"
                                                    className="px-2 py-3 font-semibold sm:px-4"
                                                >
                                                    Barangay
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="hidden px-2 py-3 text-right font-semibold sm:table-cell sm:px-3"
                                                >
                                                    {safeBase} proxy
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="hidden px-2 py-3 text-right font-semibold sm:table-cell sm:px-3"
                                                >
                                                    {safeCompare} proxy
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="px-2 py-3 text-right font-semibold sm:w-[128px] sm:px-4"
                                                >
                                                    Proxy change
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pagedRows.map(({ row, base, compare, change }) => {
                                                const selected =
                                                    String(row.psgc) ===
                                                    String(selectedPsgc);
                                                const loss = change != null && change < 0;
                                                const gain = change != null && change > 0;
                                                const changeClass = loss
                                                    ? 'text-[#ff5577]'
                                                    : gain
                                                      ? 'text-mint'
                                                      : 'text-[#999]';
                                                const populationText =
                                                    row.population != null
                                                        ? `${formatPopulation(row.population, { compact: true })} residents`
                                                        : '';
                                                const ariaSummary = [
                                                    row.name,
                                                    fmtPair(base, compare),
                                                    formatCanopyChange(change),
                                                    row.priority ? 'Priority area' : '',
                                                    populationText,
                                                ]
                                                    .filter(Boolean)
                                                    .join(', ');
                                                return (
                                                    <tr
                                                        key={row.psgc || row.name}
                                                        ref={(node) => {
                                                            if (node) {
                                                                rowRefs.current.set(
                                                                    String(row.psgc),
                                                                    node,
                                                                );
                                                            } else {
                                                                rowRefs.current.delete(
                                                                    String(row.psgc),
                                                                );
                                                            }
                                                        }}
                                                        onClick={() =>
                                                            setSelectedPsgc(row.psgc)
                                                        }
                                                        className={`border-b border-white/5 transition duration-150 last:border-b-0 ${
                                                            selected
                                                                ? 'bg-white/[.07]'
                                                                : 'hover:bg-white/[.035]'
                                                        }`}
                                                    >
                                                        <td className="min-w-0 px-2 py-1 sm:px-4">
                                                            <button
                                                                type="button"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    setSelectedPsgc(row.psgc);
                                                                }}
                                                                aria-pressed={selected}
                                                                aria-label={ariaSummary}
                                                                className={`flex min-h-[44px] w-full cursor-pointer flex-col items-start justify-center gap-0.5 rounded-[6px] text-left ${FOCUS_RING}`}
                                                            >
                                                                <span className="max-w-full truncate text-[13px] font-medium text-[#ddd]">
                                                                    {row.name}
                                                                </span>
                                                                <span className="text-[12px] leading-snug text-[#999] sm:hidden">
                                                                    {fmtPair(base, compare)}
                                                                    {row.p90_lst != null
                                                                        ? ` · ${row.p90_lst.toFixed(1)}°C p90`
                                                                        : ' · No LST'}
                                                                    {row.priority
                                                                        ? ' · Priority'
                                                                        : ''}
                                                                    {populationText
                                                                        ? ` · ${populationText}`
                                                                        : ''}
                                                                </span>
                                                                <span className="hidden text-[12px] leading-snug text-[#888] sm:block">
                                                                    {row.p90_lst != null
                                                                        ? `${row.p90_lst.toFixed(1)}°C p90`
                                                                        : 'No LST reading'}
                                                                    {row.priority
                                                                        ? ' · Priority'
                                                                        : ''}
                                                                    {populationText
                                                                        ? ` · ${populationText}`
                                                                        : ''}
                                                                </span>
                                                            </button>
                                                        </td>
                                                        <td className="hidden px-2 py-2.5 text-right text-[12.5px] tabular-nums text-[#bbb] sm:table-cell sm:px-3">
                                                            {base != null
                                                                ? `${base.toFixed(1)}%`
                                                                : '—'}
                                                        </td>
                                                        <td className="hidden px-2 py-2.5 text-right text-[12.5px] tabular-nums text-[#ccc] sm:table-cell sm:px-3">
                                                            {compare != null
                                                                ? `${compare.toFixed(1)}%`
                                                                : '—'}
                                                        </td>
                                                        <td className="px-2 py-2.5 text-right sm:px-4">
                                                            <strong
                                                                className={`text-[13px] font-semibold tabular-nums ${changeClass}`}
                                                            >
                                                                {formatCanopyChange(change)}
                                                            </strong>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-[12px] text-[#999]">
                                        Showing{' '}
                                        {(safePage - 1) * PAGE_SIZE + 1}–
                                        {Math.min(safePage * PAGE_SIZE, tableRows.length)}{' '}
                                        of {tableRows.length} · {PAGE_SIZE} per page
                                    </p>
                                    {pageCount > 1 ? (
                                        <nav
                                            aria-label="Canopy table pagination"
                                            className="flex flex-wrap items-center gap-1.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => goToPage(1)}
                                                disabled={safePage <= 1}
                                                aria-label="First page"
                                                className={SMALL_ACTION_CLASSES}
                                            >
                                                <i
                                                    className="fa-solid fa-angles-left text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => goToPage(safePage - 1)}
                                                disabled={safePage <= 1}
                                                aria-label="Previous page"
                                                className={SMALL_ACTION_CLASSES}
                                            >
                                                <i
                                                    className="fa-solid fa-angle-left text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                                <span className="sr-only sm:not-sr-only">
                                                    Prev
                                                </span>
                                            </button>
                                            <span
                                                className="px-2 text-[12px] tabular-nums text-[#bbb]"
                                                aria-current="page"
                                            >
                                                Page {safePage} of {pageCount}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => goToPage(safePage + 1)}
                                                disabled={safePage >= pageCount}
                                                aria-label="Next page"
                                                className={SMALL_ACTION_CLASSES}
                                            >
                                                <span className="sr-only sm:not-sr-only">
                                                    Next
                                                </span>
                                                <i
                                                    className="fa-solid fa-angle-right text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => goToPage(pageCount)}
                                                disabled={safePage >= pageCount}
                                                aria-label="Last page"
                                                className={SMALL_ACTION_CLASSES}
                                            >
                                                <i
                                                    className="fa-solid fa-angles-right text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                        </nav>
                                    ) : null}
                                </div>
                            </>
                        )}
                        <p className="mt-3 max-w-[52ch] border-t border-white/6 pt-3 text-[12px] leading-relaxed text-[#888]">
                            Change is comparison minus baseline in percentage points;
                            p90 is 90th-percentile land-surface temperature. Missing
                            values stay unavailable. Select a row to inspect it on the
                            map and in the inspector.
                        </p>
                    </Card>

                    <CanopyValidationCard
                        snapshot={snapshot}
                        series={series}
                        summary={summary}
                    />

                    {summary ? (
                        <CanopyLandCoverCard
                            data={summary.land_cover}
                            city={activeCity}
                        />
                    ) : null}

                    <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#888]">
                        <i
                            className="fa-solid fa-satellite text-[12px] text-mint"
                            aria-hidden="true"
                        ></i>
                        <span>
                            Canopy proxy snapshot{' '}
                            {snapshot.meta.snapshot_hash?.slice(0, 12) ?? '—'} · Heat
                            period {snapshot.meta.period_start} to{' '}
                            {snapshot.meta.period_end} · Proxy series {minYear}–
                            {maxYear} ·{' '}
                        </span>
                        <Link
                            to={mitigationHref}
                            className={`inline-flex min-h-[44px] items-center text-accent underline-offset-2 hover:underline sm:min-h-[32px] ${FOCUS_RING}`}
                        >
                            Track mitigation
                        </Link>
                    </p>
                </>
            )}
            <Toast message={toast} />
        </Page>
    );
}

function fmtPair(base: number | null, compare: number | null): string {
    return `${
        base != null ? `${base.toFixed(1)}%` : '—'
    } → ${compare != null ? `${compare.toFixed(1)}%` : '—'}`;
}
