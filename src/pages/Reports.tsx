import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, type ReportListResult } from '../services/api';
import { STELLAR_ENABLED } from '../services/stellar/client';
import { useStellarNetwork } from '../services/stellar/NetworkContext';
import { useStellarWallet } from '../hooks/useStellarWallet';
import { useCity } from '../contexts/CityContext';
import Page from '../components/layout/Page';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import ReportsTable, {
    type ReportsEmptyState,
} from '../components/reports/ReportsTable';
import ReportsFilterRail, {
    type ReportCounts,
    type ReportStatusFilter,
    type ReportVerificationFilter,
} from '../components/reports/ReportsFilterRail';
import ReportsPagination from '../components/reports/ReportsPagination';
import VerifyReportModal from '../components/reports/VerifyReportModal';
import type { Report } from '../types';
import {
    computeReportCounts,
    filterReportsByCity,
    filterReportsByStatus,
    filterReportsByVerification,
    matchesReportSearch,
    parseReportPageSize,
    parseReportSort,
    parseReportStatusFilter,
    parseReportVerificationFilter,
    reportSortToParam,
    sortReports,
    type ReportSort,
} from '../utils/reportList';

const NEW_REPORT_BTN_CLASSES =
    'report-cta flex min-h-11 w-auto cursor-pointer items-center gap-2 rounded-[14px] border-none p-[11px_20px] text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/** Skeleton rows while the report list is loading. */
function ReportsTableSkeleton() {
    return (
        <div
            className="min-h-[300px]"
            role="status"
            aria-busy="true"
            aria-label="Loading generated reports"
        >
            <div className="hidden xl:block">
                <div className="flex items-center gap-4 border-b border-white/8 p-3">
                    {['w-[20%]', 'w-[10%]', 'w-[11%]', 'w-[14%]', 'w-[11%]', 'w-[14%]'].map(
                        (width, index) => (
                            <div
                                key={index}
                                className={`h-[10px] rounded-full bg-white/[.06] ${width}`}
                            />
                        ),
                    )}
                </div>
                {[0, 1, 2, 3, 4].map((row) => (
                    <div
                        key={row}
                        className="flex animate-pulse items-center gap-4 border-b border-white/5 p-4"
                    >
                        <div className="flex w-[20%] flex-col gap-2">
                            <div className="h-[12px] w-[80%] rounded-full bg-white/[.07]" />
                            <div className="h-[9px] w-[52%] rounded-full bg-white/[.04]" />
                        </div>
                        <div className="h-[11px] w-[10%] rounded-full bg-white/[.05]" />
                        <div className="h-[11px] w-[11%] rounded-full bg-white/[.05]" />
                        <div className="h-[11px] w-[14%] rounded-full bg-white/[.05]" />
                        <div className="h-[20px] w-[11%] rounded-full bg-white/[.06]" />
                        <div className="h-[20px] w-[14%] rounded-full bg-white/[.06]" />
                    </div>
                ))}
            </div>
            <div className="flex animate-pulse flex-col gap-3 xl:hidden">
                {[0, 1, 2].map((row) => (
                    <div
                        key={row}
                        className="border-b border-white/8 pb-4 last:border-b-0 last:pb-0"
                    >
                        <div className="h-[14px] w-[72%] rounded-full bg-white/[.07]" />
                        <div className="mt-2.5 flex gap-2">
                            <div className="h-[20px] w-[96px] rounded-full bg-white/[.05]" />
                            <div className="h-[20px] w-[112px] rounded-full bg-white/[.05]" />
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3">
                            <div className="col-span-2 h-[12px] w-[58%] rounded-full bg-white/[.05]" />
                            <div className="h-[12px] w-[80%] rounded-full bg-white/[.05]" />
                            <div className="h-[12px] w-[64%] rounded-full bg-white/[.05]" />
                        </div>
                        <div className="mt-4 flex gap-2 border-t border-white/8 pt-3">
                            <div className="h-[44px] flex-1 rounded-[10px] bg-white/[.05]" />
                            <div className="h-[44px] flex-1 rounded-[10px] bg-white/[.05]" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/**
 * The deployed Vercel backend may be on an older image that does not yet
 * serialize `attestationCount/attestedCurrent/attestedAt` in `ReportOut`.
 * Enrich on the client, but keep lookup failures explicit instead of letting
 * missing fields masquerade as a confirmed "Unverified".
 */
async function enrichReportsWithAttestations(
    baseReports: Report[],
    network: string,
): Promise<Report[]> {
    return Promise.all(
        baseReports.map(async (r) => {
            if (typeof r.id !== 'number') return r;
            if (
                typeof r.attestationCount === 'number' &&
                typeof r.attestedCurrent === 'boolean'
            ) {
                return r;
            }
            try {
                const [msg, atts] = await Promise.all([
                    api.reports.attestationMessage(r.id),
                    api.reports.listAttestations(r.id, network),
                ]);
                const confirmed = atts.filter((a) => a.status === 'confirmed');
                const attestedCurrent = confirmed.some((a) => a.stellarHash === msg.hash);
                const latest = [...confirmed].sort(
                    (a, b) =>
                        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
                )[0];
                return {
                    ...r,
                    attestationCount: confirmed.length,
                    attestedCurrent,
                    attestedAt: latest?.createdAt ?? r.attestedAt ?? null,
                    attestationLookupFailed: false,
                };
            } catch {
                return { ...r, attestationLookupFailed: true };
            }
        }),
    );
}

function loadErrorMessage(result: ReportListResult): string {
    switch (result.failureKind) {
        case 'auth':
            return 'Your session may have expired. Sign in again, then retry.';
        case 'server':
            return `The report service returned an error${
                result.failureStatus ? ` (${result.failureStatus})` : ''
            }. Try again in a moment.`;
        case 'unexpected':
            return 'The report service returned an unexpected response. Try again in a moment.';
        default:
            return 'You appear to be offline. Check your connection and try again.';
    }
}

export default function Reports() {
    const navigate = useNavigate();
    const { selected: selectedCity } = useCity();
    const { network, config } = useStellarNetwork();
    const wallet = useStellarWallet();
    const [searchParams, setSearchParams] = useSearchParams();

    const search = searchParams.get('q') ?? '';
    const verification = parseReportVerificationFilter(
        searchParams.get('verification'),
    );
    const status = parseReportStatusFilter(searchParams.get('status'));
    const sort = useMemo(
        () => parseReportSort(searchParams.get('sort')),
        [searchParams],
    );
    const pageSize = parseReportPageSize(searchParams.get('size'));
    const rawPage = Number(searchParams.get('page'));
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
    const allCities = searchParams.get('scope') === 'all';

    const [reports, setReports] = useState<Report[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [offlineDraftsOnly, setOfflineDraftsOnly] = useState(false);
    const [localDraftCount, setLocalDraftCount] = useState(0);
    const [reloadKey, setReloadKey] = useState(0);
    /** Report targeted by the "Verify on Stellar" action (modal is open while set). */
    const [verifyTarget, setVerifyTarget] = useState<Report | null>(null);
    const lastCityRef = useRef(selectedCity);

    const refreshReports = useCallback(() => {
        setReloadKey((key) => key + 1);
    }, []);

    const retryLoad = useCallback(() => {
        setReports(null);
        setLoadError(null);
        setOfflineDraftsOnly(false);
        setLocalDraftCount(0);
        refreshReports();
    }, [refreshReports]);

    useEffect(() => {
        let active = true;
        void (async () => {
            try {
                const result = await api.getReportsWithStatus(network);
                if (!active) return;
                if (result.remoteFailed && result.localCount === 0) {
                    setReports(null);
                    setOfflineDraftsOnly(false);
                    setLocalDraftCount(0);
                    setLoadError(loadErrorMessage(result));
                    return;
                }
                setLoadError(null);
                setOfflineDraftsOnly(result.remoteFailed);
                setLocalDraftCount(result.localCount);
                const enriched = await enrichReportsWithAttestations(
                    result.reports,
                    network,
                );
                if (!active) return;
                setReports(enriched);
            } catch (error) {
                if (!active) return;
                setReports(null);
                setOfflineDraftsOnly(false);
                setLocalDraftCount(0);
                setLoadError(
                    error instanceof Error
                        ? `Could not load reports: ${error.message}`
                        : 'Could not load reports. Try again.',
                );
            }
        })();
        return () => {
            active = false;
        };
    }, [network, reloadKey]);

    // The page stays mounted when navigating to the editor; refetch whenever
    // it becomes visible again so creates/edits/deletes are reflected.
    useEffect(() => {
        window.addEventListener('page-visible', refreshReports);
        return () => window.removeEventListener('page-visible', refreshReports);
    }, [refreshReports]);

    const updateParams = useCallback(
        (
            updates: Record<string, string | null>,
            options?: { replace?: boolean; resetPage?: boolean },
        ) => {
            setSearchParams(
                (prev) => {
                    const next = new URLSearchParams(prev);
                    for (const [key, value] of Object.entries(updates)) {
                        if (value === null || value === '') next.delete(key);
                        else next.set(key, value);
                    }
                    if (options?.resetPage) next.delete('page');
                    return next;
                },
                { replace: options?.replace },
            );
        },
        [setSearchParams],
    );

    const handleSearchChange = useCallback(
        (value: string) => {
            updateParams(
                { q: value || null },
                { replace: true, resetPage: true },
            );
        },
        [updateParams],
    );

    const handleVerificationChange = useCallback(
        (value: ReportVerificationFilter) => {
            updateParams({
                verification: value === 'all' ? null : value,
            }, { resetPage: true });
        },
        [updateParams],
    );

    const handleStatusChange = useCallback(
        (value: ReportStatusFilter) => {
            updateParams({ status: value === 'all' ? null : value }, { resetPage: true });
        },
        [updateParams],
    );

    const handleSortChange = useCallback(
        (next: ReportSort) => {
            updateParams(
                { sort: reportSortToParam(next) },
                { replace: true, resetPage: true },
            );
        },
        [updateParams],
    );

    const handlePageChange = useCallback(
        (nextPage: number) => {
            updateParams(
                { page: nextPage <= 1 ? null : String(nextPage) },
                { replace: true },
            );
        },
        [updateParams],
    );

    const handlePageSizeChange = useCallback(
        (nextSize: number) => {
            updateParams(
                { size: nextSize === 5 ? null : String(nextSize) },
                { replace: true, resetPage: true },
            );
        },
        [updateParams],
    );

    const handleToggleCityScope = useCallback(() => {
        updateParams(
            { scope: allCities ? null : 'all' },
            { replace: true, resetPage: true },
        );
    }, [allCities, updateParams]);

    // Switching the global city selector while viewing a single city resets
    // the page index so the new city starts at the top.
    useEffect(() => {
        if (lastCityRef.current === selectedCity) return;
        lastCityRef.current = selectedCity;
        updateParams({ page: null }, { replace: true });
    }, [selectedCity, updateParams]);

    const allReports = useMemo(() => reports ?? [], [reports]);
    const scopedReports = useMemo(
        () => filterReportsByCity(allReports, selectedCity, allCities),
        [allReports, selectedCity, allCities],
    );

    const hasActiveFilters =
        search.trim() !== '' || verification !== 'all' || status !== 'all';

    const resetFilters = useCallback(() => {
        updateParams(
            { q: null, verification: null, status: null },
            { resetPage: true },
        );
    }, [updateParams]);

    const counts = useMemo<ReportCounts | null>(() => {
        if (!reports) return null;
        return computeReportCounts(scopedReports, search, verification, status);
    }, [reports, scopedReports, search, verification, status]);

    const filtered = useMemo(() => {
        let list = scopedReports.filter((report) =>
            matchesReportSearch(report, search),
        );
        list = filterReportsByStatus(list, status);
        list = filterReportsByVerification(list, verification);
        return sortReports(list, sort);
    }, [scopedReports, search, status, verification, sort]);

    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    // A narrower filter result can strand the page past the last one.
    const currentPage = Math.min(page, pageCount);
    const paged = useMemo(
        () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
        [filtered, currentPage, pageSize],
    );

    useEffect(() => {
        if (reports === null || loadError) return;
        if (page > pageCount) {
            updateParams(
                { page: pageCount > 1 ? String(pageCount) : null },
                { replace: true },
            );
        }
    }, [reports, loadError, page, pageCount, updateParams]);

    const otherCityCount = useMemo(
        () =>
            allReports.filter(
                (report) => !!report.city && report.city !== selectedCity,
            ).length,
        [allReports, selectedCity],
    );

    const emptyState: ReportsEmptyState = useMemo(() => {
        if (hasActiveFilters) {
            return {
                icon: 'fa-filter-circle-xmark',
                title: 'No reports match',
                description:
                    'Try a different title, author, or scope — or reset the filters to see every generated report.',
                actionLabel: 'Reset filters',
                onAction: resetFilters,
                actionTone: 'secondary',
            };
        }
        if (!allCities && otherCityCount > 0) {
            return {
                icon: 'fa-city',
                title: `No reports for ${selectedCity}`,
                description: `There ${
                    otherCityCount === 1 ? 'is' : 'are'
                } ${otherCityCount} report${
                    otherCityCount === 1 ? '' : 's'
                } in other cities. View all cities to see them, or create a new report for ${selectedCity}.`,
                actionLabel: 'View all cities',
                onAction: () =>
                    updateParams({ scope: 'all', page: null }, { replace: true }),
                actionTone: 'primary',
            };
        }
        return {
            icon: 'fa-file-circle-plus',
            title: 'No reports yet',
            description:
                'Create a report from a real city snapshot to document heat, canopy, and mitigation findings with pinned provenance.',
            actionLabel: 'New Report',
            onAction: () => navigate('/reports/new'),
            actionTone: 'primary',
        };
    }, [
        hasActiveFilters,
        resetFilters,
        allCities,
        otherCityCount,
        selectedCity,
        updateParams,
        navigate,
    ]);

    const zeroLabel = hasActiveFilters
        ? '0 reports match'
        : !allCities && otherCityCount > 0
          ? `0 reports in ${selectedCity}`
          : '0 reports';

    return (
        <Page>
            <Card className="reports-shell">
                <PanelHead
                    level={2}
                    title="Generated Reports"
                    actions={
                        <button
                            className={NEW_REPORT_BTN_CLASSES}
                            onClick={() => navigate('/reports/new')}
                        >
                            <i className="fa-solid fa-plus" aria-hidden="true"></i>
                            New Report
                        </button>
                    }
                />

                {offlineDraftsOnly ? (
                    <div
                        role="status"
                        className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] leading-relaxed text-[#ffb03a]"
                    >
                        <span className="flex items-start gap-2">
                            <i
                                className="fa-solid fa-triangle-exclamation mt-[2px] text-[12px]"
                                aria-hidden="true"
                            ></i>
                            <span>
                                Can&apos;t reach the report service. Showing{' '}
                                {localDraftCount} local draft
                                {localDraftCount === 1 ? '' : 's'} saved in this browser.
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={retryLoad}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-current bg-transparent px-3 text-[12px] font-semibold text-[#ffb03a] transition hover:bg-[#ffb03a]/10 lg:min-h-[32px]"
                        >
                            <i className="fa-solid fa-rotate-right text-[12px]" aria-hidden="true"></i>
                            Retry
                        </button>
                    </div>
                ) : null}

                {loadError ? (
                    <div
                        role="alert"
                        className="flex min-h-[260px] flex-col items-center justify-center gap-2 px-5 py-10 text-center"
                    >
                        <i
                            className="fa-solid fa-triangle-exclamation text-[22px] text-[#ffb03a]"
                            aria-hidden="true"
                        ></i>
                        <p className="text-[14px] font-semibold text-[#ddd]">
                            Couldn&apos;t load reports
                        </p>
                        <p className="max-w-[420px] text-[12.5px] leading-relaxed text-[#999]">
                            {loadError}
                        </p>
                        <button
                            type="button"
                            onClick={retryLoad}
                            className="report-cta mt-1 inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none px-4 text-[12.5px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5"
                        >
                            <i className="fa-solid fa-rotate-right text-[12px]" aria-hidden="true"></i>
                            Retry
                        </button>
                    </div>
                ) : (
                    <>
                        <ReportsFilterRail
                            search={search}
                            onSearchChange={handleSearchChange}
                            verification={verification}
                            onVerificationChange={handleVerificationChange}
                            status={status}
                            onStatusChange={handleStatusChange}
                            counts={reports ? counts : null}
                            networkLabel={config.label}
                            city={selectedCity}
                            allCities={allCities}
                            onToggleCityScope={handleToggleCityScope}
                            onReset={hasActiveFilters ? resetFilters : undefined}
                        />

                        {reports ? (
                            <>
                                <ReportsPagination
                                    page={currentPage}
                                    pageCount={pageCount}
                                    total={filtered.length}
                                    pageSize={pageSize}
                                    sort={sort}
                                    zeroLabel={zeroLabel}
                                    onPageChange={handlePageChange}
                                    onPageSizeChange={handlePageSizeChange}
                                    onSortChange={handleSortChange}
                                />
                                <ReportsTable
                                    reports={paged}
                                    sort={sort}
                                    onSortChange={handleSortChange}
                                    onVerify={
                                        STELLAR_ENABLED ? setVerifyTarget : undefined
                                    }
                                    onRetryVerification={refreshReports}
                                    emptyState={emptyState}
                                />
                            </>
                        ) : (
                            <div className="mt-4">
                                <ReportsTableSkeleton />
                            </div>
                        )}
                    </>
                )}
            </Card>
            <VerifyReportModal
                report={verifyTarget}
                open={verifyTarget !== null}
                onClose={() => setVerifyTarget(null)}
                walletAddress={wallet.address}
                onVerified={refreshReports}
            />
        </Page>
    );
}
