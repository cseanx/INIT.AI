import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import Page from '../components/layout/Page';
import Card from '../components/common/Card';
import PanelHead from '../components/common/PanelHead';
import Toast, { type ToastMessage } from '../components/common/Toast';
import StellarVerifyPanel from '../components/reports/StellarVerifyPanel';
import {
    ReportCharts,
    ReportMaps,
} from '../components/reports/ReportFigures';
import {
    loadBarangayBoundaries,
    type BarangayBoundaries,
} from '../components/map/barangayBorders';
import { isPilotCity } from '../contexts/CityContext';
import { ApiError, api } from '../services/api';
import { useStellarNetwork } from '../services/stellar/NetworkContext';
import { discardLocalReport, loadCurrentReport, loadStoredReports } from '../reports/reportService';
import { canManageReport } from '../utils/permissions';
import {
    buildReportCsv,
    downloadCsvFile,
    reportCsvFilename,
} from '../utils/reportExport';
import { formatCanopyChange } from '../utils/decisionData';
import { reportPeriod, reportScope } from '../utils/reportScope';
import type { HotspotSnapshot, Report, ReportPayload } from '../types';

const PRIMARY_BTN_CLASSES =
    'flex w-auto cursor-pointer items-center gap-2 rounded-[14px] border-none bg-gradient-to-r from-primary to-accent p-[12px_22px] text-[13.5px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)]';
const SECONDARY_BTN_CLASSES =
    'flex w-auto cursor-pointer items-center gap-2 rounded-[14px] border border-white/[.14] bg-white/5 p-[12px_22px] text-[13.5px] font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-white/9 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:bg-white/5';
const DELETE_BTN_CLASSES =
    'flex w-auto cursor-pointer items-center gap-2 rounded-[14px] border border-[rgba(255,45,85,.4)] bg-[rgba(255,45,85,.08)] p-[12px_22px] text-[13.5px] font-semibold text-[#ff7a94] transition duration-300 hover:-translate-y-0.5 hover:bg-[rgba(255,45,85,.16)] hover:text-white';
const DELETE_CONFIRM_CLASSES =
    'flex w-auto cursor-pointer items-center gap-2 rounded-[14px] border-none bg-[#ff2d55] p-[12px_22px] text-[13.5px] font-semibold text-white shadow-[0_10px_30px_rgba(255,45,85,.35)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(255,45,85,.45)]';

const SECTION_META: Record<string, { icon: string; title: string }> = {
    summary: { icon: 'fa-file-lines', title: 'Executive Summary' },
    heat: { icon: 'fa-temperature-high', title: 'Heat Analysis' },
    hotspots: { icon: 'fa-location-dot', title: 'Hotspot Analysis' },
    canopy: { icon: 'fa-tree', title: 'Canopy Analysis' },
    mitigation: { icon: 'fa-seedling', title: 'Mitigation Recommendations' },
    maps: { icon: 'fa-map-location-dot', title: 'Maps' },
    charts: { icon: 'fa-chart-column', title: 'Charts' },
    methodology: { icon: 'fa-flask', title: 'Methodology' },
    sources: { icon: 'fa-database', title: 'Data Sources' },
};

function Stat({ label, value, icon }: { label: string; value: string; icon: string }) {
    return (
        <div className="rounded-[14px] border border-white/6 bg-white/[.03] p-[14px]">
            <div className="flex items-center gap-[7px] text-[12px] text-[#888]">
                <i className={`fa-solid ${icon} text-accent`}></i>
                {label}
            </div>
            <div className="mt-[6px] text-[20px] font-bold text-white">{value}</div>
        </div>
    );
}

/** Rebuild a POST payload from a stored report (used to push a locally
 *  saved report to the server on its first save). */
function toPayload(report: Report): ReportPayload {
    const { id: _id, date: _date, ...payload } = report;
    return payload;
}

export default function ReportEditor() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { network } = useStellarNetwork();
    const [searchParams] = useSearchParams();
    const idParam = searchParams.get('id');
    // Read-only mode: /report/edit?id=X&mode=view hides save/delete controls.
    const viewMode = searchParams.get('mode') === 'view';
    const [priorityCount, setPriorityCount] = useState(0);
    const [reportSnapshot, setReportSnapshot] = useState<HotspotSnapshot | null>(null);
    const [reportBoundaries, setReportBoundaries] = useState<BarangayBoundaries | null>(null);
    const [figuresLoading, setFiguresLoading] = useState(false);
    const [snapshotError, setSnapshotError] = useState(false);
    const [boundariesError, setBoundariesError] = useState(false);
    const [report, setReport] = useState<Report | null | undefined>(undefined);
    const [recommendations, setRecommendations] = useState('');
    const [saving, setSaving] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [toast, setToast] = useState<ToastMessage | null>(null);

    useEffect(() => {
        let active = true;
        // The page stays mounted across navigations, so reset transient
        // button states whenever a (new) report is loaded — otherwise a
        // previous delete leaves the Delete button spinning forever.
        setDeleting(false);
        setConfirmingDelete(false);
        setSaving(false);
        async function load() {
            if (idParam) {
                const stored = loadStoredReports().find((r) => String(r.id) === idParam);
                if (stored) {
                    if (active) {
                        setReport(stored);
                        setRecommendations(stored.recommendations);
                    }
                    return;
                }
                try {
                    setReport(undefined);
                    const fetched = await api.getReport(idParam, network);
                    if (active) {
                        setReport(fetched);
                        setRecommendations(fetched.recommendations);
                    }
                } catch {
                    if (active) setReport(null);
                }
                return;
            }
            const current = loadCurrentReport();
            if (active) {
                setReport(current);
                setRecommendations(current?.recommendations ?? '');
            }
        }
        load();
        return () => {
            active = false;
        };
    }, [idParam, network]);

    useEffect(() => {
        if (!toast) return;
        const t = window.setTimeout(() => setToast(null), 3200);
        return () => window.clearTimeout(t);
    }, [toast]);

    const reportCity = report?.city ?? null;
    const pinnedSnapshotHash = report?.snapshotHash ?? null;
    useEffect(() => {
        let active = true;
        setPriorityCount(0);
        setReportSnapshot(null);
        setReportBoundaries(null);
        setSnapshotError(false);
        setBoundariesError(false);
        if (!reportCity || !isPilotCity(reportCity)) {
            setFiguresLoading(false);
            return;
        }
        setFiguresLoading(true);
        Promise.allSettled([
            api.getHotspotSnapshot(reportCity, pinnedSnapshotHash),
            loadBarangayBoundaries(reportCity),
        ]).then(([snapshotResult, boundariesResult]) => {
            if (!active) return;
            if (snapshotResult.status === 'fulfilled') {
                const snapshot = snapshotResult.value;
                setReportSnapshot(snapshot);
                setPriorityCount(
                    snapshot.barangays.filter((b) => b.priority).length,
                );
            } else {
                setSnapshotError(true);
            }
            if (boundariesResult.status === 'fulfilled') {
                setReportBoundaries(boundariesResult.value);
            } else {
                setBoundariesError(true);
            }
            setFiguresLoading(false);
        });
        return () => {
            active = false;
        };
    }, [reportCity, pinnedSnapshotHash]);

    // Two-click delete guard: the first click arms the button, the second
    // performs the deletion; arming expires after a few seconds.
    useEffect(() => {
        if (!confirmingDelete) return;
        const t = window.setTimeout(() => setConfirmingDelete(false), 4000);
        return () => window.clearTimeout(t);
    }, [confirmingDelete]);

    const isRemote = typeof report?.id === 'number';
    const canManage = report ? canManageReport(user, report) : false;
    // Local-only reports belong to their author; saved reports are writable
    // only by their owner or an LGU Administrator (the API enforces this).
    const readOnly = viewMode || (isRemote && !canManage);
    const sections = useMemo(
        () => (report?.sections ?? []).map((key) => SECTION_META[key]).filter(Boolean),
        [report],
    );

    if (report === undefined) {
        return (
            <Page>
                <Card>
                    <div className="flex items-center justify-center gap-[10px] p-[60px_20px] text-sm text-[#888]">
                        <i className="fa-solid fa-spinner fa-spin text-accent"></i> Loading report…
                    </div>
                </Card>
            </Page>
        );
    }

    if (!report) {
        return (
            <Page>
                <Card>
                    <PanelHead
                        title="Report Editor"
                        actions={
                            <button
                                type="button"
                                onClick={() => navigate('/reports/new')}
                                className={PRIMARY_BTN_CLASSES}
                            >
                                <i className="fa-solid fa-file-circle-plus text-[13px]"></i> Create a Report
                            </button>
                        }
                    />
                    <div className="flex flex-col items-center gap-[14px] p-[50px_20px] text-center">
                        <div className="flex h-[64px] w-[64px] items-center justify-center rounded-[20px] border border-white/6 bg-white/[.03] text-[22px] text-accent">
                            <i className="fa-solid fa-folder-open"></i>
                        </div>
                        <h3 className="text-[16px] font-semibold text-white">No generated report yet</h3>
                        <p className="max-w-[380px] text-[13px] leading-relaxed text-[#999]">
                            Generated reports appear here after you run the report builder. Start a new
                            report to produce one from INIT.AI datasets.
                        </p>
                    </div>
                </Card>
            </Page>
        );
    }

    async function handleSave() {
        if (!report) return;
        setSaving(true);
        try {
            if (isRemote) {
                const updated = await api.reports.update(
                    report.id as number,
                    { recommendations },
                    network,
                );
                setReport(updated);
                setToast({ id: Date.now(), text: 'Report saved to the database.', tone: 'success' });
            } else {
                const created = await api.reports.create({
                    ...toPayload(report),
                    recommendations,
                });
                discardLocalReport(report.id);
                setReport(created);
                setToast({ id: Date.now(), text: 'Report pushed to the database.', tone: 'success' });
            }
        } catch (err) {
            const message =
                err instanceof ApiError
                    ? err.message
                    : 'Could not reach the server — changes kept locally.';
            setToast({ id: Date.now(), text: message, tone: 'error' });
            setRecommendations(recommendations);
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete() {
        if (!report) return;
        if (!confirmingDelete) {
            setConfirmingDelete(true);
            return;
        }
        setDeleting(true);
        try {
            if (isRemote) {
                await api.reports.remove(report.id as number);
            }
            discardLocalReport(report.id);
            navigate('/reports');
        } catch (err) {
            setDeleting(false);
            setConfirmingDelete(false);
            setToast({
                id: Date.now(),
                text: err instanceof ApiError ? err.message : 'Could not delete the report.',
                tone: 'error',
            });
        }
    }

    const period = reportPeriod(report.periodStart, report.periodEnd);
    const isPilotReportCity = Boolean(report.city && isPilotCity(report.city));
    const snapshotUnavailableReason = !report.city
        ? 'No city/municipality scope is recorded for this report, so snapshot figures are unavailable.'
        : !isPilotReportCity
          ? `Snapshot figures are only available for supported pilot LGUs; ${report.city} has no real snapshot for this report.`
          : snapshotError
            ? pinnedSnapshotHash
                ? `The pinned snapshot ${pinnedSnapshotHash.slice(0, 12)} is not available; figures are not substituted with newer data.`
                : `No real ${report.city} snapshot could be loaded. Figures are unavailable, not estimated.`
            : null;
    const boundariesUnavailableReason = boundariesError
        ? `Barangay boundary geometry could not be loaded, so maps are unavailable for ${report.city ?? 'this report'}.`
        : null;
    const mapsUnavailableReason =
        snapshotUnavailableReason ?? boundariesUnavailableReason;
    const unpinnedFigures = !pinnedSnapshotHash;

    function handleExportCsv() {
        if (!report || !reportSnapshot) return;
        try {
            downloadCsvFile(
                reportCsvFilename(report),
                buildReportCsv(report, reportSnapshot),
            );
            setToast({
                id: Date.now(),
                text: `CSV exported (${reportSnapshot.barangays.length} barangays).`,
                tone: 'success',
            });
        } catch {
            setToast({
                id: Date.now(),
                text: 'Could not export the CSV file.',
                tone: 'error',
            });
        }
    }

    return (
        <Page className="report-page">
            <Card className="report-sheet">
                <PanelHead
                    title={readOnly ? 'Report Viewer' : 'Report Editor'}
                    actions={
                        <>
                            <button
                                type="button"
                                onClick={() => navigate('/reports')}
                                className={SECONDARY_BTN_CLASSES}
                            >
                                <i className="fa-solid fa-arrow-left text-[12px]"></i> Back to Reports
                            </button>
                            {canManage ? (
                                readOnly ? (
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/report/edit?id=${report.id}`)}
                                        className={SECONDARY_BTN_CLASSES}
                                        title="Edit this report"
                                    >
                                        <i className="fa-solid fa-pen text-[12px]"></i> Edit
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/report/edit?id=${report.id}&mode=view`)}
                                        className={SECONDARY_BTN_CLASSES}
                                        title="View read-only"
                                    >
                                        <i className="fa-solid fa-eye text-[12px]"></i> View
                                    </button>
                                )
                            ) : null}
                        </>
                    }
                />

                {isRemote && !canManage ? (
                    <div className="mb-5 flex items-start gap-[9px] rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[12px_14px] text-[12.5px] leading-relaxed text-[#ffb03a]">
                        <i className="fa-solid fa-lock mt-[3px] text-[12px]" aria-hidden="true"></i>
                        <span>
                            Read-only: this report is owned by{' '}
                            <strong className="font-semibold text-white">
                                {report.ownerName ?? 'another account'}
                            </strong>
                            . Only the owner or an LGU Administrator can edit, delete, or attest it.
                        </span>
                    </div>
                ) : null}

                {/* Report header */}
                <div className="mb-5 rounded-[18px] border border-white/6 bg-white/[.03] p-[20px]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h3 className="text-[18px] font-bold text-white">{report.title}</h3>
                            <div className="mt-[8px] flex flex-wrap items-center gap-[8px] text-[12px] text-[#999]">
                                <span className="rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px]">
                                    {report.type}
                                </span>
                                <span className="rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px]">
                                    <i className="fa-solid fa-map-location-dot mr-[5px] text-accent"></i>
                                    {reportScope(report)}
                                </span>
                                <span className="rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px]">
                                    <i className="fa-solid fa-calendar mr-[5px] text-accent"></i>
                                    {period}
                                </span>
                                <span className="rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px]">
                                    <i className="fa-solid fa-user mr-[5px] text-accent"></i>
                                    {report.preparedBy ?? '—'}
                                </span>
                                {report.ownerName ? (
                                    <span
                                        className="rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px]"
                                        title="Account that can edit, delete, or attest this report"
                                    >
                                        <i className="fa-solid fa-user-lock mr-[5px] text-accent"></i>
                                        Owner: {report.ownerName}
                                    </span>
                                ) : null}
                                <span className="rounded-full border border-white/8 bg-white/[.04] px-[10px] py-[4px] text-[#ddd]">
                                    <i className={`fa-solid ${report.status === 'ready' ? 'fa-circle-check text-[#bbb]' : 'fa-clock text-gold'} mr-[5px]`}></i>
                                    {report.status === 'ready' ? 'Ready' : 'Processing'}
                                </span>
                                {!isRemote ? (
                                    <span className="rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-[10px] py-[4px] text-[#ffb03a]">
                                        <i className="fa-solid fa-cloud-arrow-up mr-[5px]"></i>
                                        Not yet on server
                                    </span>
                                ) : null}
                                {report.snapshotHash ? (
                                    <span
                                        className="rounded-full border border-mint/25 bg-mint/10 px-[10px] py-[4px] text-mint"
                                        title={`Metrics derived from the ${report.snapshotPeriodStart} to ${report.snapshotPeriodEnd} snapshot (${report.snapshotMethodVersion ?? 'method'}).`}
                                    >
                                        <i className="fa-solid fa-satellite mr-[5px]"></i>
                                        Snapshot {period} ·{' '}
                                        {report.snapshotHash.slice(0, 8)}
                                    </span>
                                ) : isPilotCity(report.city) ? (
                                    <span className="rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-[10px] py-[4px] text-[#ffb03a]">
                                        <i className="fa-solid fa-triangle-exclamation mr-[5px]"></i>
                                        No snapshot provenance
                                    </span>
                                ) : null}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-[8px]">
                            {!readOnly ? (
                                <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={saving}
                                    className={SECONDARY_BTN_CLASSES}
                                >
                                    <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk'} text-[12px]`}></i>
                                    {saving ? 'Saving…' : isRemote ? 'Save' : 'Save to Database'}
                                </button>
                            ) : null}
                            <button
                                type="button"
                                onClick={handleExportCsv}
                                disabled={!reportSnapshot || figuresLoading}
                                className={SECONDARY_BTN_CLASSES}
                                title={
                                    reportSnapshot
                                        ? 'Download the barangay metrics behind this report as CSV'
                                        : snapshotUnavailableReason ??
                                          'CSV export becomes available when the snapshot loads'
                                }
                            >
                                <i className="fa-solid fa-file-csv text-[12px]" aria-hidden="true"></i>{' '}
                                Export CSV
                            </button>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className={SECONDARY_BTN_CLASSES}
                            >
                                <i className="fa-solid fa-print text-[12px]"></i> Print / Export PDF
                            </button>
                            {!readOnly ? (
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={deleting}
                                    className={confirmingDelete ? DELETE_CONFIRM_CLASSES : DELETE_BTN_CLASSES}
                                >
                                    <i className={`fa-solid ${deleting ? 'fa-spinner fa-spin' : confirmingDelete ? 'fa-triangle-exclamation' : 'fa-trash-can'} text-[12px]`}></i>
                                    {deleting ? 'Deleting…' : confirmingDelete ? 'Confirm delete?' : 'Delete'}
                                </button>
                            ) : null}
                        </div>
                    </div>

                    <div className="mt-[16px] grid grid-cols-2 gap-[10px] sm:grid-cols-3 lg:grid-cols-5">
                        <Stat label="Average Surface Temp" value={report.avgSurfaceTemp != null ? `${report.avgSurfaceTemp}°C` : '—'} icon="fa-temperature-high" />
                        <Stat label="Peak Surface Temp" value={report.peakTemp != null ? `${report.peakTemp}°C` : '—'} icon="fa-fire" />
                        <Stat label="Avg Canopy (2021 ref)" value={report.avgCanopy != null ? `${report.avgCanopy}%` : '—'} icon="fa-tree" />
                        <Stat label="Critical / High Zones" value={report.criticalCount != null ? `${report.criticalCount} / ${report.highCount ?? '—'}` : '—'} icon="fa-triangle-exclamation" />
                        <Stat label="Recommended Interventions" value={report.mitigationProjects != null ? `${report.mitigationProjects}` : '-'} icon="fa-seedling" />
                    </div>
                </div>

                {/* Stellar attestation — saved reports only */}
                {isRemote ? <StellarVerifyPanel report={report} canAttest={canManage} /> : null}

                {/* Sections */}
                <div className="flex flex-col gap-4">
                    {sections.map((meta) => {
                        const section = meta.title;

                        if (section === 'Executive Summary') {
                            return (
                                <SectionBlock key="summary" icon={meta.icon} title="Executive Summary">
                                    <p className="text-[13px] leading-relaxed text-[#ccc]">
                                        This {report.type.toLowerCase()} covers {report.area ?? '—'} for the period{' '}
                                        {period}, prepared by {report.preparedBy ?? '—'}. Average land surface
                                        temperature in {report.city ?? 'the city'} is{' '}
                                        <strong className="text-white">{report.avgSurfaceTemp ?? '—'}°C</strong>,
                                        peaking at <strong className="text-white">{report.peakTemp ?? '—'}°C</strong> in{' '}
                                        <strong className="text-white">{report.peakArea ?? '—'}</strong>. The city
                                        currently tracks {report.criticalCount ?? 0} critical, {report.highCount ?? 0} high,
                                        and {report.moderateCount ?? 0} moderate heat zones with{' '}
                                        <strong className="text-white">{report.avgCanopy ?? '—'}%</strong> average canopy
                                        coverage (ESA WorldCover 2021 reference), supported by{' '}
                                        {report.mitigationProjects ?? 0} recommended interventions.
                                    </p>
                                </SectionBlock>
                            );
                        }

                        if (section === 'Heat Analysis') {
                            return (
                                <SectionBlock key="heat" icon={meta.icon} title="Heat Analysis">
                                    <p className="text-[13px] leading-relaxed text-[#ccc]">
                                        Surface temperature readings across {report.city ?? 'the city'} show an average
                                        of <strong className="text-white">{report.avgSurfaceTemp ?? '—'}°C</strong> with
                                        the highest reading at <strong className="text-white">{report.peakTemp ?? '—'}°C</strong> in{' '}
                                        <strong className="text-white">{report.peakArea ?? '—'}</strong>. See the Heat Map
                                        page for the full surface temperature layer.
                                    </p>
                                </SectionBlock>
                            );
                        }

                        if (section === 'Hotspot Analysis') {
                            return (
                                <SectionBlock key="hotspots" icon={meta.icon} title="Hotspot Analysis">
                                    <p className="text-[13px] leading-relaxed text-[#ccc]">
                                        {report.criticalCount ?? 0} critical and {report.highCount ?? 0} high-severity
                                        hotspots were identified. Priority zones (auto-detected or selected during
                                        report setup):{' '}
                                        {report.autoPriorityAreas
                                            ? `${priorityCount} priority areas in ${report.city ?? 'the city'}`
                                            : (report.areas.length ? report.areas.join(', ') : '—')}
                                        . See the Hotspots page for per-barangay severity and drivers.
                                    </p>
                                </SectionBlock>
                            );
                        }

                        if (section === 'Canopy Analysis') {
                            return (
                                <SectionBlock key="canopy" icon={meta.icon} title="Canopy Analysis">
                                    <p className="text-[13px] leading-relaxed text-[#ccc]">
                                        Average reference canopy coverage in {report.city ?? 'the city'} is{' '}
                                        <strong className="text-white">{report.avgCanopy ?? '-'}%</strong> from
                                        ESA WorldCover 2021 v200.
                                        {reportSnapshot?.summary.canopy_series?.latest_mean_pct != null ? (
                                            <>
                                                {' '}The separate Sentinel-2 dry-season canopy proxy reads{' '}
                                                <strong className="text-white">
                                                    {reportSnapshot.summary.canopy_series.latest_mean_pct.toFixed(1)}%
                                                </strong>{' '}
                                                for {reportSnapshot.summary.canopy_series.latest_year}
                                                {reportSnapshot.summary.canopy_series.change_mean_pp != null ? (
                                                    <>
                                                        {' '}(
                                                        {formatCanopyChange(
                                                            reportSnapshot.summary.canopy_series.change_mean_pp,
                                                        )}{' '}
                                                        vs the {reportSnapshot.summary.canopy_series.baseline_year}{' '}
                                                        proxy baseline)
                                                    </>
                                                ) : null}
                                                . Proxy year-to-year shifts are screening estimates, not
                                                verified tree loss or gain, and are kept separate from the
                                                WorldCover 2021 reference map.
                                            </>
                                        ) : (
                                            ' Annual canopy proxy series is unavailable for this snapshot.'
                                        )}
                                    </p>
                                </SectionBlock>
                            );
                        }

                        if (section === 'Mitigation Recommendations') {
                            return (
                                <SectionBlock key="mitigation" icon={meta.icon} title="Mitigation Recommendations">
                                    <textarea
                                        aria-label="Mitigation recommendations"
                                        rows={5}
                                        value={recommendations}
                                        readOnly={readOnly}
                                        onChange={(e) => setRecommendations(e.target.value)}
                                        className={`w-full resize-y rounded-[14px] border border-white/10 bg-white/[.04] p-[13px_16px] text-[13px] leading-relaxed text-white outline-none transition duration-200 focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)] ${readOnly ? 'cursor-default opacity-90' : ''}`}
                                    />
                                </SectionBlock>
                            );
                        }

                        if (section === 'Maps') {
                            return (
                                <SectionBlock key="maps" icon={meta.icon} title="Maps">
                                    <ReportMaps
                                        city={report.city ?? 'the city'}
                                        snapshot={reportSnapshot}
                                        boundaries={reportBoundaries}
                                        highlightedAreas={
                                            report.autoPriorityAreas ? [] : report.areas
                                        }
                                        loading={figuresLoading}
                                        unavailableReason={mapsUnavailableReason}
                                        unpinned={unpinnedFigures}
                                    />
                                </SectionBlock>
                            );
                        }

                        if (section === 'Charts') {
                            return (
                                <SectionBlock key="charts" icon={meta.icon} title="Charts">
                                    <ReportCharts
                                        snapshot={reportSnapshot}
                                        loading={figuresLoading}
                                        unavailableReason={snapshotUnavailableReason}
                                        unpinned={unpinnedFigures}
                                    />
                                </SectionBlock>
                            );
                        }

                        if (section === 'Methodology') {
                            return (
                                <SectionBlock key="methodology" icon={meta.icon} title="Methodology">
                                    <p className="text-[13px] leading-relaxed text-[#ccc]">
                                        Data combines NASA MODIS satellite land-surface temperature (LST)
                                        layers, ESA WorldCover 2021 reference land cover, and a separate
                                        Sentinel-2 L2A dry-season (January–May) annual canopy proxy series
                                        (2019–2026) calibrated to WorldCover 2021 tree cover. Hotspots are
                                        ranked by city-relative p90 temperature and canopy severity into
                                        critical, high, moderate, and low categories; proxy year-to-year
                                        shifts are screening estimates, not verified tree loss or gain.
                                    </p>
                                </SectionBlock>
                            );
                        }

                        if (section === 'Data Sources') {
                            return (
                                <SectionBlock key="sources" icon={meta.icon} title="Data Sources">
                                    <ul className="list-disc pl-[18px] text-[13px] leading-relaxed text-[#ccc]">
                                        <li>Satellite land-surface temperature (LST) layers for {report.city ?? 'the city'}</li>
                                        <li>INIT.AI hotspot registry ({(report.criticalCount ?? 0) + (report.highCount ?? 0)} critical/high)</li>
                                        <li>ESA WorldCover 2021 reference canopy ({report.avgCanopy ?? '-'}% avg coverage)</li>
                                        <li>Sentinel-2 dry-season canopy proxy series, 2019–2026 (screening estimates)</li>
                                        <li>WorldPop 2020 population exposure estimate (area-based)</li>
                                        <li>Mitigation recommendations ({report.mitigationProjects ?? 0} interventions)</li>
                                    </ul>
                                </SectionBlock>
                            );
                        }

                        return null;
                    })}

                    {sections.length === 0 ? (
                        <p className="text-[13px] text-[#888]">
                            No sections selected for this report.
                        </p>
                    ) : null}
                </div>
            </Card>
            <Toast message={toast} />
        </Page>
    );
}

function SectionBlock({
    icon,
    title,
    children,
}: {
    icon: string;
    title: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-[16px] border border-white/6 bg-white/[.03] p-[18px]">
            <h4 className="mb-[10px] flex items-center gap-[9px] text-[13.5px] font-semibold">
                <i className={`fa-solid ${icon} text-[12px] text-accent`}></i>
                {title}
            </h4>
            {children}
        </section>
    );
}