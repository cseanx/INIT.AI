import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { isNcrCity } from '../../contexts/CityContext';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import type { Report } from '../../types';
import { canManageReport } from '../../utils/permissions';
import { reportPeriod, reportScope } from '../../utils/reportScope';

const TH_CLASSES =
    'border-b border-white/8 p-[12px] text-left text-[12px] font-medium uppercase tracking-[.04em] text-[#999]';
const TD_CLASSES =
    'border-b border-white/5 p-[14px_12px] align-top [overflow-wrap:anywhere]';
const ACTION_BTN_CLASSES =
    'flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-white/10 bg-white/[.04] text-[#ccc] transition duration-200 hover:bg-white/9 hover:text-white disabled:cursor-not-allowed disabled:opacity-40';
const PILL_CLASSES =
    'inline-block rounded-full border border-white/10 bg-white/[.04] px-[9px] py-[3px] text-[12px] text-[#bbb]';
const VERIFY_PILL_CLASSES =
    'inline-flex cursor-default items-center gap-[6px] rounded-full px-[10px] py-[4px] text-[12px] font-semibold';
const VERIFIED_PILL = `${VERIFY_PILL_CLASSES} bg-[rgba(0,255,132,.12)] text-mint`;
const OUTDATED_PILL = `${VERIFY_PILL_CLASSES} bg-[rgba(255,210,63,.13)] text-gold`;
const UNVERIFIED_PILL = `${VERIFY_PILL_CLASSES} bg-white/[.05] text-[#aaa]`;

/** Attestation pill for one row: verified / outdated / unverified.
 *  Mirrors the editor's Stellar panel logic — a proof only counts as
 *  verified while it matches the report's CURRENT content hash. */
function VerificationPill({ report, networkLabel }: { report: Report; networkLabel: string }) {
    const count = report.attestationCount ?? 0;
    if (report.attestedCurrent) {
        const when = report.attestedAt ? new Date(report.attestedAt).toLocaleString() : '';
        return (
            <span
                className={VERIFIED_PILL}
                title={`Recorded on Stellar ${networkLabel} ${when}`.trim()}
                aria-label={`Verified on Stellar ${networkLabel}${when ? `, ${when}` : ''}`}
            >
                <i className="fa-solid fa-circle-check text-[12px]" aria-hidden="true"></i>
                Verified{count > 1 ? ` · ${count}` : ''}
            </span>
        );
    }
    if (count > 0) {
        return (
            <span
                className={OUTDATED_PILL}
                title={`This report was edited after its on-chain proof (${count} recorded). Re-verify to attest the current form.`}
                aria-label="Outdated proof: report edited after attestation"
            >
                <i className="fa-solid fa-clock-rotate-left text-[12px]" aria-hidden="true"></i>
                Outdated proof
            </span>
        );
    }
    return (
        <span className={UNVERIFIED_PILL} aria-label="Not yet verified on Stellar">
            <i className="fa-solid fa-shield-halved text-[12px] opacity-70" aria-hidden="true"></i>
            Unverified
        </span>
    );
}

export default function ReportsTable({
    reports,
    onVerify,
    onReset,
}: {
    reports: Report[];
    /** Present only when Stellar is enabled — renders the per-row
     *  "Verify on Stellar" action that opens the confirmation modal. */
    onVerify?: (report: Report) => void;
    /** Present only while a search or filter is active — resets both. */
    onReset?: () => void;
}) {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { config } = useStellarNetwork();
    const networkLabel = config.label;
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const [scrolled, setScrolled] = useState(false);
    /** True while the columns cannot all fit — drives the swipe hint. */
    const [overflows, setOverflows] = useState(false);

    // Native listeners: scroll state drives the pinned column's backing so
    // the table keeps the card's surface at rest; the resize observer keeps
    // the swipe hint honest as the window changes width.
    useEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        const onScroll = () => setScrolled(el.scrollLeft > 2);
        const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
        el.addEventListener('scroll', onScroll, { passive: true });
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        onScroll();
        measure();
        return () => {
            el.removeEventListener('scroll', onScroll);
            observer.disconnect();
        };
    }, []);

    return (
        <>
        <div
            ref={wrapRef}
            className="table-wrap overflow-x-auto lg:min-h-[606px]"
            role="region"
            aria-label="Generated reports"
            tabIndex={0}
            data-scrolled={scrolled ? 'true' : undefined}
        >
            <table
                className="data-table w-full min-w-[1000px] table-fixed border-collapse text-[13.5px]"
                id="reportsTable"
            >
                <colgroup>
                    <col className="w-[19%]" />
                    <col className="w-[10%]" />
                    <col className="w-[11%]" />
                    <col className="w-[14%]" />
                    <col className="w-[14%]" />
                    <col className="w-[16%]" />
                    <col className="w-[16%]" />
                </colgroup>
                <thead>
                    <tr>
                        <th className={`${TH_CLASSES} sticky-col`}>Report</th>
                        <th className={TH_CLASSES}>Scope</th>
                        <th className={TH_CLASSES}>Period</th>
                        <th className={TH_CLASSES}>Data included</th>
                        <th className={TH_CLASSES}>Status</th>
                        <th className={TH_CLASSES}>Verification</th>
                        <th className={`${TH_CLASSES} text-right`}>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {reports.map((r) => {
                        const ready = r.status === 'ready';
                        const canManage = canManageReport(user, r);
                        const period = reportPeriod(r.periodStart, r.periodEnd, r.date);
                        return (
                            <tr
                                key={r.id ?? r.title}
                                className="transition duration-200 hover:bg-white/[.03]"
                            >
                                <td className={`${TD_CLASSES} sticky-col`}>
                                    <strong className="block text-[13.5px] font-semibold">
                                        {r.title}
                                    </strong>
                                    <div className="mt-[6px] flex flex-wrap items-center gap-[8px] text-[12px] text-[#999]">
                                        <span className={PILL_CLASSES}>{r.type}</span>
                                        {r.snapshotHash ? (
                                            <span
                                                className="inline-flex items-center gap-1 rounded-full border border-mint/25 bg-mint/10 px-2 py-0.5 text-[11px] font-semibold text-mint"
                                                title={`Metrics pinned to snapshot ${r.snapshotPeriodStart} to ${r.snapshotPeriodEnd} (${r.snapshotHash.slice(0, 8)}).`}
                                            >
                                                <i
                                                    className="fa-solid fa-satellite text-[10px]"
                                                    aria-hidden="true"
                                                ></i>
                                                Pinned
                                            </span>
                                        ) : isNcrCity(r.city) ? (
                                            <span
                                                className="inline-flex items-center gap-1 rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-2 py-0.5 text-[11px] font-semibold text-[#ffb03a]"
                                                title="This report predates snapshot pinning. Open and save it to recompute metrics from the latest real snapshot."
                                            >
                                                <i
                                                    className="fa-solid fa-triangle-exclamation text-[10px]"
                                                    aria-hidden="true"
                                                ></i>
                                                Unpinned
                                            </span>
                                        ) : null}
                                        <span className="inline-flex items-center gap-1">
                                            <i
                                                className="fa-solid fa-user text-[11.5px] text-accent"
                                                aria-hidden="true"
                                            ></i>
                                            {r.preparedBy ?? '—'}
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <i
                                                className="fa-solid fa-calendar text-[11.5px] text-accent"
                                                aria-hidden="true"
                                            ></i>
                                            {r.date}
                                        </span>
                                    </div>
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
                                        <div className="flex max-w-[230px] flex-wrap gap-[4px]">
                                            {(r.datasets ?? []).map((d) => (
                                                <span key={d} className={PILL_CLASSES}>
                                                    {d}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-[#999]">—</span>
                                    )}
                                </td>
                                <td className={TD_CLASSES}>
                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/[.04] px-3 py-[5px] text-[12px] font-semibold ${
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
                                </td>
                                <td className={TD_CLASSES}>
                                    <VerificationPill report={r} networkLabel={networkLabel} />
                                </td>
                                <td className={`${TD_CLASSES} text-right`}>
                                    <div className="flex items-center justify-end gap-[6px]">
                                        <button
                                            type="button"
                                            className={ACTION_BTN_CLASSES}
                                            title="View report"
                                            aria-label={`View ${r.title}`}
                                            onClick={() =>
                                                navigate(`/report/edit?id=${r.id}&mode=view`)
                                            }
                                        >
                                            <i
                                                className="fa-solid fa-eye text-[13px]"
                                                aria-hidden="true"
                                            ></i>
                                        </button>
                                        {canManage ? (
                                            <button
                                                type="button"
                                                className={ACTION_BTN_CLASSES}
                                                title="Edit report"
                                                aria-label={`Edit ${r.title}`}
                                                onClick={() => navigate(`/report/edit?id=${r.id}`)}
                                            >
                                                <i
                                                    className="fa-solid fa-pen text-[13px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                        ) : (
                                            <span
                                                className={`${ACTION_BTN_CLASSES} cursor-default opacity-60`}
                                                title={`Read-only — owned by ${r.ownerName ?? 'another account'}. Only the owner or an LGU Administrator can edit, delete, or attest it.`}
                                                aria-label={`Read-only: ${r.title} is owned by ${r.ownerName ?? 'another account'}`}
                                            >
                                                <i
                                                    className="fa-solid fa-lock text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </span>
                                        )}
                                        {onVerify && canManage && typeof r.id === 'number' ? (
                                            <button
                                                type="button"
                                                className={ACTION_BTN_CLASSES}
                                                disabled={!!r.attestedCurrent}
                                                title={
                                                    r.attestedCurrent
                                                        ? `Already verified on Stellar ${networkLabel} — edit the report to create a new version to verify`
                                                        : 'Verify on Stellar'
                                                }
                                                aria-label={
                                                    r.attestedCurrent
                                                        ? `${r.title} is already verified on Stellar ${networkLabel}`
                                                        : `Verify ${r.title} on Stellar ${networkLabel}`
                                                }
                                                onClick={() => {
                                                    if (r.attestedCurrent) return;
                                                    onVerify(r);
                                                }}
                                            >
                                                <i
                                                    className="fa-solid fa-shield-halved text-[13px]"
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                        ) : null}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                    {reports.length === 0 ? (
                        <tr>
                            <td colSpan={7} className="p-[40px_20px] text-center">
                                <div className="flex flex-col items-center gap-2">
                                    <i
                                        className={`fa-solid ${
                                            onReset
                                                ? 'fa-filter-circle-xmark'
                                                : 'fa-file-circle-plus'
                                        } text-[22px] text-[#999]`}
                                    ></i>
                                    <p className="text-[13.5px] font-medium text-[#ddd]">
                                        {onReset ? 'No reports match' : 'No reports yet'}
                                    </p>
                                    <p className="max-w-[360px] text-[12px] leading-relaxed text-[#999]">
                                        {onReset
                                            ? 'Try a different title, author, or scope — or reset the filters to see every generated report.'
                                            : 'Create a report from a real city snapshot to document heat, canopy, and mitigation findings with pinned provenance.'}
                                    </p>
                                    {onReset ? (
                                        <button
                                            type="button"
                                            onClick={onReset}
                                            className="mt-1 min-h-[40px] cursor-pointer rounded-full border border-white/12 bg-white/[.05] px-4 text-[12.5px] font-semibold text-white hover:bg-white/10"
                                        >
                                            Reset filters
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => navigate('/reports/new')}
                                            className="mt-1 min-h-[40px] cursor-pointer rounded-full border border-white/12 bg-white/[.05] px-4 text-[12.5px] font-semibold text-white hover:bg-white/10"
                                        >
                                            Create a report
                                        </button>
                                    )}
                                </div>
                            </td>
                        </tr>
                    ) : null}
                </tbody>
            </table>
        </div>
        {overflows ? (
            <p className="mt-2 text-[11.5px] text-[#999]">
                Swipe the table sideways for scope, status, and actions.
            </p>
        ) : null}
        </>
    );
}
