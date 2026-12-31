import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { isPilotCity } from '../../contexts/CityContext';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import type { Report } from '../../types';
import { canManageReport } from '../../utils/permissions';
import { reportPeriod, reportScope } from '../../utils/reportScope';
import {
    reportVerificationState,
    type ReportSort,
    type ReportSortField,
} from '../../utils/reportList';

const TH_CLASSES =
    'border-b border-white/8 px-2 py-2.5 text-left text-[12px] font-medium uppercase tracking-[.04em] text-[#999]';
const TD_CLASSES = 'border-b border-white/5 px-2 py-3 align-top [overflow-wrap:anywhere]';
const ACTION_BTN_CLASSES =
    'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-white/10 bg-white/[.04] text-[#ccc] transition duration-200 hover:bg-white/9 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const CARD_ACTION_CLASSES =
    'inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-white/10 bg-white/[.04] px-3 text-[12.5px] font-semibold text-[#ddd] transition duration-200 hover:bg-white/9 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const PILL_CLASSES =
    'inline-block rounded-full border border-white/10 bg-white/[.04] px-2 py-[2px] text-[12px] text-[#bbb]';
const VERIFY_PILL_CLASSES =
    'inline-flex cursor-default items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-semibold';
const VERIFIED_PILL = `${VERIFY_PILL_CLASSES} bg-[rgba(0,255,132,.12)] text-mint`;
const OUTDATED_PILL = `${VERIFY_PILL_CLASSES} bg-[rgba(255,210,63,.13)] text-gold`;
const UNVERIFIED_PILL = `${VERIFY_PILL_CLASSES} bg-white/[.05] text-[#aaa]`;
const UNKNOWN_PILL = `${VERIFY_PILL_CLASSES} bg-[#ffb03a]/12 text-[#ffb03a]`;
const DT_CLASSES = 'whitespace-nowrap text-[12px] font-medium text-[#999]';

export interface ReportsEmptyState {
    icon?: string;
    title: string;
    description: string;
    actionLabel: string;
    onAction: () => void;
    actionTone?: 'primary' | 'secondary';
}

function reportEditPath(report: Report, view: boolean): string {
    const id = encodeURIComponent(String(report.id));
    return `/report/edit?id=${id}${view ? '&mode=view' : ''}`;
}

function formatProofDate(value?: string | null): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function proofTimestampTitle(report: Report, networkLabel: string): string {
    const base = `Stellar ${networkLabel}`;
    if (!report.attestedAt) return base;
    const date = new Date(report.attestedAt);
    if (Number.isNaN(date.getTime())) return base;
    return `${base} · ${date.toLocaleString()}`;
}

function ProvenanceBadge({ report }: { report: Report }) {
    if (report.snapshotHash) {
        return (
            <span
                className="inline-flex items-center gap-1 rounded-full border border-mint/25 bg-mint/10 px-2 py-[2px] text-[12px] font-semibold text-mint"
                title={`Metrics pinned to snapshot ${report.snapshotPeriodStart ?? '—'} to ${
                    report.snapshotPeriodEnd ?? '—'
                } (${report.snapshotHash.slice(0, 8)}).`}
            >
                <i className="fa-solid fa-satellite text-[10px]" aria-hidden="true"></i>
                Snapshot-pinned
            </span>
        );
    }
    if (isPilotCity(report.city)) {
        return (
            <span
                className="inline-flex items-center gap-1 rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-2 py-[2px] text-[12px] font-semibold text-[#ffb03a]"
                title="This report predates snapshot pinning. Open and save it to recompute metrics from the latest real snapshot."
            >
                <i
                    className="fa-solid fa-triangle-exclamation text-[10px]"
                    aria-hidden="true"
                ></i>
                Legacy metrics
            </span>
        );
    }
    return null;
}

function StatusPill({ ready }: { ready: boolean }) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full border border-white/8 bg-white/[.04] px-2 py-[3px] text-[12px] font-semibold ${
                ready ? 'text-[#ddd]' : 'text-gold'
            }`}
        >
            <i
                className={`fa-solid ${
                    ready ? 'fa-circle-check text-[#bbb]' : 'fa-clock text-gold'
                } text-[12px]`}
                aria-hidden="true"
            ></i>
            {ready ? 'Ready' : 'Processing'}
        </span>
    );
}

/** Inline proof evidence for a row: state word plus network, date, and count.
 *  A failed attestation lookup is shown as unknown, never as "Unverified". */
function VerificationEvidence({
    report,
    networkLabel,
    onRetryVerification,
}: {
    report: Report;
    networkLabel: string;
    onRetryVerification?: () => void;
}) {
    const state = reportVerificationState(report);
    const count = report.attestationCount ?? 0;

    if (state === 'unknown') {
        return (
            <div className="flex flex-col items-start gap-1">
                <span className={UNKNOWN_PILL}>
                    <i className="fa-solid fa-triangle-exclamation text-[12px]" aria-hidden="true"></i>
                    State unavailable
                </span>
                <div className="flex flex-wrap items-center gap-x-1.5 text-[12px] leading-snug text-[#999]">
                    <span>Couldn&apos;t check Stellar.</span>
                    {onRetryVerification ? (
                        <button
                            type="button"
                            onClick={onRetryVerification}
                            className="inline-flex min-h-11 cursor-pointer items-center text-[12px] font-semibold text-accent underline underline-offset-2 transition hover:text-white lg:min-h-0"
                        >
                            Retry
                        </button>
                    ) : null}
                </div>
            </div>
        );
    }

    if (state === 'verified') {
        const when = formatProofDate(report.attestedAt);
        return (
            <div className="flex flex-col items-start gap-1">
                <span className={VERIFIED_PILL} title={proofTimestampTitle(report, networkLabel)}>
                    <i className="fa-solid fa-circle-check text-[12px]" aria-hidden="true"></i>
                    Verified
                </span>
                <p
                    className="text-[12px] leading-snug text-[#999]"
                    title={proofTimestampTitle(report, networkLabel)}
                >
                    Stellar {networkLabel}
                    {when ? ` · ${when}` : ''}
                    {count > 1 ? ` · ${count} proofs` : ''}
                </p>
            </div>
        );
    }

    if (state === 'outdated') {
        return (
            <div className="flex flex-col items-start gap-1">
                <span
                    className={OUTDATED_PILL}
                    title={`Recorded proof no longer matches the current report content (${count} recorded). Verify again to record the current version.`}
                >
                    <i
                        className="fa-solid fa-clock-rotate-left text-[12px]"
                        aria-hidden="true"
                    ></i>
                    Outdated proof
                </span>
                <p className="text-[12px] leading-snug text-[#999]">
                    Edited after attestation · re-verify current version
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-start gap-1">
            <span className={UNVERIFIED_PILL}>
                <i
                    className="fa-solid fa-shield-halved text-[12px] opacity-70"
                    aria-hidden="true"
                ></i>
                Unverified
            </span>
            <p className="text-[12px] leading-snug text-[#999]">No proof recorded</p>
        </div>
    );
}

function ReadOnlyControl({
    report,
    labeled = false,
}: {
    report: Report;
    labeled?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const owner = report.ownerName ?? 'another account';

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (rootRef.current && target && !rootRef.current.contains(target)) {
                setOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    return (
        <div ref={rootRef} className={`relative inline-flex ${labeled ? 'flex-1' : ''}`}>
            <button
                ref={buttonRef}
                type="button"
                aria-label={`Read-only: ${report.title} is owned by ${owner}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                title={`Read-only — owned by ${owner}`}
                onClick={() => setOpen((value) => !value)}
                className={labeled ? CARD_ACTION_CLASSES : ACTION_BTN_CLASSES}
            >
                <i className="fa-solid fa-lock text-[12px]" aria-hidden="true"></i>
                {labeled ? <span>Read-only</span> : null}
            </button>
            {open ? (
                <div
                    role="dialog"
                    aria-label="Read-only report"
                    className={`keep-dark absolute top-full z-40 mt-2 w-[248px] rounded-[12px] border border-white/10 bg-[#101010] p-3 text-left shadow-[0_16px_40px_rgba(0,0,0,.55)] ${
                        labeled ? 'left-0' : 'right-0'
                    }`}
                >
                    <p className="text-[12.5px] font-semibold text-white">Read-only report</p>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#bbb]">
                        Owned by {owner}. Only the owner or an LGU Administrator can edit,
                        delete, or attest it.
                    </p>
                </div>
            ) : null}
        </div>
    );
}

function ReportActions({
    report,
    canManage,
    networkLabel,
    onVerify,
    onView,
    onEdit,
    variant,
}: {
    report: Report;
    canManage: boolean;
    networkLabel: string;
    onVerify?: (report: Report) => void;
    onView: () => void;
    onEdit: () => void;
    variant: 'table' | 'card';
}) {
    const verified = !!report.attestedCurrent;
    const canVerify =
        !!onVerify && canManage && typeof report.id === 'number';
    const verifyLabel = verified
        ? `View Stellar verification details for ${report.title}`
        : `Verify ${report.title} on Stellar ${networkLabel}`;
    const verifyTitle = verified
        ? 'View verification details — already verified on Stellar'
        : `Verify on Stellar ${networkLabel}`;

    if (variant === 'card') {
        return (
            <div className="mt-2.5 flex flex-wrap gap-2 border-t border-white/8 pt-2.5">
                <button
                    type="button"
                    className={CARD_ACTION_CLASSES}
                    onClick={onView}
                    aria-label={`View ${report.title}`}
                >
                    <i className="fa-solid fa-eye text-[12px]" aria-hidden="true"></i>
                    View
                </button>
                {canManage ? (
                    <button
                        type="button"
                        className={CARD_ACTION_CLASSES}
                        onClick={onEdit}
                        aria-label={`Edit ${report.title}`}
                    >
                        <i className="fa-solid fa-pen text-[12px]" aria-hidden="true"></i>
                        Edit
                    </button>
                ) : (
                    <ReadOnlyControl report={report} labeled />
                )}
                {canVerify ? (
                    <button
                        type="button"
                        className={CARD_ACTION_CLASSES}
                        title={verifyTitle}
                        aria-label={verifyLabel}
                        onClick={() => onVerify?.(report)}
                    >
                        <i
                            className="fa-solid fa-shield-halved text-[12px]"
                            aria-hidden="true"
                        ></i>
                        {verified ? 'Verification' : 'Verify'}
                    </button>
                ) : null}
            </div>
        );
    }

    return (
        <div className="flex items-center justify-end gap-1">
            <button
                type="button"
                className={ACTION_BTN_CLASSES}
                title="View report"
                aria-label={`View ${report.title}`}
                onClick={onView}
            >
                <i className="fa-solid fa-eye text-[13px]" aria-hidden="true"></i>
            </button>
            {canManage ? (
                <button
                    type="button"
                    className={ACTION_BTN_CLASSES}
                    title="Edit report"
                    aria-label={`Edit ${report.title}`}
                    onClick={onEdit}
                >
                    <i className="fa-solid fa-pen text-[13px]" aria-hidden="true"></i>
                </button>
            ) : (
                <ReadOnlyControl report={report} />
            )}
            {canVerify ? (
                <button
                    type="button"
                    className={ACTION_BTN_CLASSES}
                    title={verifyTitle}
                    aria-label={verifyLabel}
                    onClick={() => onVerify?.(report)}
                >
                    <i
                        className="fa-solid fa-shield-halved text-[13px]"
                        aria-hidden="true"
                    ></i>
                </button>
            ) : null}
        </div>
    );
}

function SortHeader({
    field,
    label,
    sort,
    onSortChange,
}: {
    field: ReportSortField;
    label: string;
    sort: ReportSort;
    onSortChange: (sort: ReportSort) => void;
}) {
    const active = sort.field === field;
    const defaultDirection = field === 'period' ? 'desc' : 'asc';
    const nextDirection = active
        ? sort.direction === 'asc'
            ? 'desc'
            : 'asc'
        : defaultDirection;
    const ariaSort = active
        ? sort.direction === 'asc'
            ? 'ascending'
            : 'descending'
        : undefined;

    return (
        <th scope="col" aria-sort={ariaSort} className={TH_CLASSES}>
            <button
                type="button"
                onClick={() => onSortChange({ field, direction: nextDirection })}
                title={`Sort by ${label.toLowerCase()}`}
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-left text-[12px] font-medium uppercase tracking-[.04em] text-[#999] transition duration-200 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
                {label}
                <i
                    className={`fa-solid ${
                        active
                            ? sort.direction === 'asc'
                                ? 'fa-sort-up'
                                : 'fa-sort-down'
                            : 'fa-sort'
                    } text-[11px] ${active ? 'text-accent' : 'opacity-60'}`}
                    aria-hidden="true"
                ></i>
            </button>
        </th>
    );
}

function TableReportMeta({ report }: { report: Report }) {
    return (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#999]">
            <span className={PILL_CLASSES}>{report.type}</span>
            <ProvenanceBadge report={report} />
            <span
                className="inline-flex items-center gap-1"
                title={`Prepared by ${report.preparedBy ?? '—'}`}
            >
                <i className="fa-solid fa-user text-[12px] text-accent" aria-hidden="true"></i>
                <span className="sr-only">Prepared by </span>
                {report.preparedBy ?? '—'}
            </span>
            <span className="inline-flex items-center gap-1" title={`Created ${report.date}`}>
                <i
                    className="fa-solid fa-calendar text-[12px] text-accent"
                    aria-hidden="true"
                ></i>
                <span className="sr-only">Created </span>
                <time dateTime={report.generatedAt ?? undefined}>{report.date || '—'}</time>
            </span>
        </div>
    );
}

export default function ReportsTable({
    reports,
    sort,
    onSortChange,
    onVerify,
    onRetryVerification,
    emptyState,
}: {
    reports: Report[];
    sort: ReportSort;
    onSortChange: (sort: ReportSort) => void;
    /** Present only when Stellar is enabled — renders the per-row
     *  verification action that opens the confirmation/details modal. */
    onVerify?: (report: Report) => void;
    onRetryVerification?: () => void;
    emptyState: ReportsEmptyState;
}) {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { config } = useStellarNetwork();
    const networkLabel = config.label;

    if (reports.length === 0) {
        return (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 px-5 py-10 text-center">
                <i
                    className={`fa-solid ${emptyState.icon ?? 'fa-file-circle-plus'} text-[22px] text-[#999]`}
                    aria-hidden="true"
                ></i>
                <p className="text-[14px] font-semibold text-[#ddd]">{emptyState.title}</p>
                <p className="max-w-[420px] text-[12.5px] leading-relaxed text-[#999]">
                    {emptyState.description}
                </p>
                <button
                    type="button"
                    onClick={emptyState.onAction}
                    className={
                        emptyState.actionTone === 'secondary'
                            ? 'mt-1 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[.05] px-4 text-[12.5px] font-semibold text-white transition duration-200 hover:bg-white/10'
                            : 'report-cta mt-1 inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none px-4 text-[12.5px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)]'
                    }
                >
                    {emptyState.actionLabel}
                </button>
            </div>
        );
    }

    return (
        <>
            <div className="hidden xl:block">
                <table
                    className="data-table w-full min-w-[900px] table-fixed border-collapse text-[13.5px]"
                    id="reportsTable"
                >
                    <caption className="sr-only">Generated reports</caption>
                    <colgroup>
                        <col />
                        <col className="w-[11%]" />
                        <col className="w-[10%]" />
                        <col className="w-[11%]" />
                        <col className="w-[12%]" />
                        <col className="w-[16%]" />
                        <col className="w-[156px]" />
                    </colgroup>
                    <thead>
                        <tr>
                            <SortHeader
                                field="title"
                                label="Report"
                                sort={sort}
                                onSortChange={onSortChange}
                            />
                            <th scope="col" className={TH_CLASSES}>
                                Scope
                            </th>
                            <SortHeader
                                field="period"
                                label="Reporting period"
                                sort={sort}
                                onSortChange={onSortChange}
                            />
                            <th scope="col" className={TH_CLASSES}>
                                Data included
                            </th>
                            <SortHeader
                                field="status"
                                label="Status"
                                sort={sort}
                                onSortChange={onSortChange}
                            />
                            <SortHeader
                                field="verification"
                                label="Verification"
                                sort={sort}
                                onSortChange={onSortChange}
                            />
                            <th scope="col" className={`${TH_CLASSES} text-right`}>
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {reports.map((r, index) => {
                            const ready = r.status === 'ready';
                            const canManage = canManageReport(user, r);
                            const period = reportPeriod(r.periodStart, r.periodEnd, r.date);
                            return (
                                <tr
                                    key={String(r.id ?? `${r.title}-${index}`)}
                                    className="transition duration-200 hover:bg-white/[.03]"
                                >
                                    <td className={TD_CLASSES}>
                                        <Link
                                            to={reportEditPath(r, true)}
                                            className="text-[13.5px] font-semibold leading-snug text-white underline-offset-2 transition hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                                        >
                                            {r.title}
                                        </Link>
                                        <TableReportMeta report={r} />
                                    </td>
                                    <td className={TD_CLASSES}>
                                        <span className="block text-[12.5px] font-medium leading-snug text-[#ddd]">
                                            {reportScope(r)}
                                        </span>
                                    </td>
                                    <td className={`${TD_CLASSES} text-[12.5px] text-[#ccc]`}>
                                        {period}
                                    </td>
                                    <td className={TD_CLASSES}>
                                        {Array.isArray(r.datasets) && r.datasets.length ? (
                                            <div className="flex flex-wrap gap-1">
                                                {r.datasets.map((d) => (
                                                    <span key={d} className={PILL_CLASSES}>
                                                        {d}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-[12.5px] text-[#999]">—</span>
                                        )}
                                    </td>
                                    <td className={TD_CLASSES}>
                                        <StatusPill ready={ready} />
                                    </td>
                                    <td className={TD_CLASSES}>
                                        <VerificationEvidence
                                            report={r}
                                            networkLabel={networkLabel}
                                            onRetryVerification={onRetryVerification}
                                        />
                                    </td>
                                    <td className={`${TD_CLASSES} text-right`}>
                                        <ReportActions
                                            report={r}
                                            canManage={canManage}
                                            networkLabel={networkLabel}
                                            onVerify={onVerify}
                                            onView={() =>
                                                navigate(reportEditPath(r, true))
                                            }
                                            onEdit={() => navigate(reportEditPath(r, false))}
                                            variant="table"
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <ul className="flex flex-col gap-3 xl:hidden">
                {reports.map((r, index) => {
                    const ready = r.status === 'ready';
                    const canManage = canManageReport(user, r);
                    const period = reportPeriod(r.periodStart, r.periodEnd, r.date);
                    return (
                        <li
                            key={String(r.id ?? `${r.title}-${index}`)}
                            className="rounded-[16px] border border-white/8 bg-white/[.025] p-3.5"
                        >
                            <Link
                                to={reportEditPath(r, true)}
                                className="block text-[14px] font-semibold leading-snug text-white underline-offset-2 transition hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                                {r.title}
                            </Link>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                <span className={PILL_CLASSES}>{r.type}</span>
                                <ProvenanceBadge report={r} />
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-white/8 pt-2.5">
                                <div className="shrink-0">
                                    <p className={DT_CLASSES}>Status</p>
                                    <div className="mt-1">
                                        <StatusPill ready={ready} />
                                    </div>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className={DT_CLASSES}>Verification</p>
                                    <div className="mt-1">
                                        <VerificationEvidence
                                            report={r}
                                            networkLabel={networkLabel}
                                            onRetryVerification={onRetryVerification}
                                        />
                                    </div>
                                </div>
                            </div>

                            <ReportActions
                                report={r}
                                canManage={canManage}
                                networkLabel={networkLabel}
                                onVerify={onVerify}
                                onView={() => navigate(reportEditPath(r, true))}
                                onEdit={() => navigate(reportEditPath(r, false))}
                                variant="card"
                            />

                            <dl className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2.5 gap-y-1.5 border-t border-white/8 pt-2.5">
                                <dt className={DT_CLASSES}>Scope</dt>
                                <dd className="text-[12.5px] font-medium leading-snug text-[#ddd]">
                                    {reportScope(r)}
                                </dd>
                                <dt className={DT_CLASSES}>Reporting period</dt>
                                <dd className="text-[12.5px] leading-snug text-[#ccc]">
                                    {period}
                                </dd>
                                <dt className={DT_CLASSES}>Prepared by</dt>
                                <dd className="text-[12.5px] leading-snug text-[#ddd]">
                                    {r.preparedBy ?? '—'}
                                </dd>
                                <dt className={DT_CLASSES}>Created</dt>
                                <dd className="text-[12.5px] leading-snug text-[#ccc]">
                                    <time dateTime={r.generatedAt ?? undefined}>
                                        {r.date || '—'}
                                    </time>
                                </dd>
                                <dt className={DT_CLASSES}>Data included</dt>
                                <dd>
                                    {Array.isArray(r.datasets) && r.datasets.length ? (
                                        <div className="flex flex-wrap gap-1">
                                            {r.datasets.map((d) => (
                                                <span key={d} className={PILL_CLASSES}>
                                                    {d}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-[12.5px] text-[#999]">—</span>
                                    )}
                                </dd>
                            </dl>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
