/* ==========================
   VERIFY REPORT MODAL
   Reusable confirmation + progress dialog for "Verify on Stellar".
   Uses the shared attestation preparation + wallet flow hooks so the
   Reports modal and the report-detail panel run the exact same state machine:
   confirmation → preparing → awaiting-signature → submitting → confirming →
   verifying (verify(hash) readback) → success | failed.
========================== */

import { useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAttestationPreparation } from '../../hooks/useAttestationPreparation';
import { useStellarAttestation } from '../../hooks/useStellarAttestation';
import { explorerTxUrl } from '../../services/stellar/client';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import { useStellarWallet } from '../../hooks/useStellarWallet';
import type { Report } from '../../types';
import type { AttestationPhase } from '../../types/stellar';
import { reportPeriod, reportScope } from '../../utils/reportScope';
import PendingAttestationNotice from './PendingAttestationNotice';

interface VerifyReportModalProps {
    /** Report to attest — drives every piece of info shown. */
    report: Report | null;
    open: boolean;
    onClose: () => void;
    /** Connected wallet public key (G…), or null when disconnected. */
    walletAddress?: string | null;
    /** Called after a greenlit transaction is persisted/confirmed so the parent can refresh. */
    onVerified?: () => void;
}

const BACKDROP_CLASSES =
    'fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto bg-black/70 p-[16px] backdrop-blur-[3px] sm:items-center';
const CARD_CLASSES =
    'keep-dark my-auto max-h-[calc(100dvh-2rem)] w-[min(520px,100%)] overflow-y-auto rounded-[18px] border border-white/10 bg-[#101010] p-[22px] shadow-[0_24px_60px_rgba(0,0,0,.6)]';
const LABEL_CLASSES =
    'text-[12px] font-medium uppercase tracking-[.06em] text-[#999]';
const VALUE_CLASSES = 'min-w-0 break-words text-[13px] text-white';
const PRIMARY_BTN_CLASSES =
    'report-cta flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none p-[11px_20px] text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0';
const GHOST_BTN_CLASSES =
    'min-h-[44px] cursor-pointer rounded-[14px] border border-white/12 bg-white/[.04] p-[11px_20px] text-[13px] font-semibold text-[#ccc] transition duration-200 hover:bg-white/9 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const FEE_NOTE_CLASSES =
    'flex items-start gap-[8px] rounded-[12px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[10px_12px] text-[12px] leading-relaxed text-[#ffb03a]';

const DATASET_LABELS: Record<string, string> = {
    lst: 'Land Surface Temperature',
    hotspots: 'Heat Hotspots',
    canopy: 'Canopy Coverage',
    landcover: 'Land Cover',
    trends: 'Historical Trends',
    mitigation: 'Mitigation Analysis',
};

type StepKey = 'preparing' | 'awaiting-signature' | 'submitting' | 'confirming' | 'verifying';

function progressSteps(networkLabel: string): { key: StepKey; label: string }[] {
    return [
        { key: 'preparing', label: 'Preparing attestation' },
        { key: 'awaiting-signature', label: 'Awaiting wallet signature' },
        { key: 'submitting', label: 'Submitting to Stellar' },
        { key: 'confirming', label: `Confirming on ${networkLabel}` },
        { key: 'verifying', label: 'Verifying on-chain' },
    ];
}

const BUSY_PHASES: readonly AttestationPhase[] = [
    'connecting',
    'preparing',
    'signing',
    'submitting',
    'confirming',
    'verifying',
];

function stepForPhase(phase: AttestationPhase): StepKey | null {
    switch (phase) {
        case 'connecting':
        case 'preparing':
            return 'preparing';
        case 'signing':
            return 'awaiting-signature';
        case 'submitting':
            return 'submitting';
        case 'confirming':
            return 'confirming';
        case 'verifying':
            return 'verifying';
        default:
            return null;
    }
}

function phaseAnnouncement(phase: AttestationPhase, networkLabel: string): string {
    switch (phase) {
        case 'connecting':
            return 'Connecting to your Stellar wallet.';
        case 'preparing':
            return 'Preparing the attestation transaction and simulating it on Stellar.';
        case 'signing':
            return 'Waiting for your wallet signature. Check your wallet for the signature prompt.';
        case 'submitting':
            return 'Submitting the signed transaction to Stellar.';
        case 'confirming':
            return `Waiting for the transaction to be confirmed on Stellar ${networkLabel}.`;
        case 'verifying':
            return 'Transaction confirmed. Verifying the proof on-chain with verify.';
        case 'verified':
            return 'Report verified on Stellar.';
        case 'failed':
            return 'Verification did not complete.';
        default:
            return 'Ready to verify this report on Stellar.';
    }
}

function LiveStatus({ message }: { message: string }) {
    return (
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {message}
        </p>
    );
}

/** Shorten long hex/addresses: first N … last M. */
function shorten(value: string, head = 10, tail = 8): string {
    return value.length <= head + tail + 2 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function formatDateLabel(value?: string | null): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function InfoRow({
    label,
    children,
    wide = false,
}: {
    label: string;
    children: React.ReactNode;
    wide?: boolean;
}) {
    return (
        <div
            className={`flex min-w-0 flex-col gap-[3px] ${wide ? 'sm:col-span-2' : ''}`}
        >
            <span className={LABEL_CLASSES}>{label}</span>
            <span className={VALUE_CLASSES}>{children}</span>
        </div>
    );
}

function ProgressStepper({ phase, networkLabel }: { phase: AttestationPhase; networkLabel: string }) {
    const steps = progressSteps(networkLabel);
    const activeStep = stepForPhase(phase);
    const currentIndex = steps.findIndex((step) => step.key === activeStep);
    return (
        <ol className="flex flex-col gap-[8px]" aria-label="Attestation progress">
            {steps.map((step, index) => {
                const done = currentIndex > index;
                const current = currentIndex === index;
                return (
                    <li
                        key={step.key}
                        aria-current={current ? 'step' : undefined}
                        className={`flex items-center gap-[10px] text-[12.5px] ${
                            current ? 'font-semibold text-accent' : done ? 'text-mint' : 'text-[#999]'
                        }`}
                    >
                        {done ? (
                            <i className="fa-solid fa-circle-check text-[13px]" aria-hidden="true"></i>
                        ) : current ? (
                            <i className="fa-solid fa-spinner fa-spin text-[13px]" aria-hidden="true"></i>
                        ) : (
                            <i className="fa-solid fa-circle text-[7px] opacity-50" aria-hidden="true"></i>
                        )}
                        {step.label}
                        {current ? '…' : ''}
                    </li>
                );
            })}
        </ol>
    );
}

export default function VerifyReportModal({
    report,
    open,
    onClose,
    walletAddress = null,
    onVerified,
}: VerifyReportModalProps) {
    const { network, config } = useStellarNetwork();
    const wallet = useStellarWallet();
    const activeWalletAddress = walletAddress ?? wallet.address;
    const reportId = report && typeof report.id === 'number' ? report.id : null;
    const prepState = useAttestationPreparation(open ? reportId : null, network);
    const flow = useStellarAttestation();
    const { prep, history, loading: prepLoading, error: prepError, refresh: refreshPrep } = prepState;
    const {
        phase,
        error: flowError,
        result,
        chainRecord,
        attest,
        recheckConfirmation,
        reset: resetFlow,
    } = flow;

    const busy = BUSY_PHASES.includes(phase);

    // Fresh flow + server-authoritative parameters whenever the dialog opens
    // for a report (closing clears the prep key, so reopening re-fetches).
    useEffect(() => {
        if (!open) {
            resetFlow();
            return;
        }
        resetFlow();
    }, [open, reportId, network, resetFlow]);

    // Keep the page behind the dialog inert while it is open, and return focus
    // to the row action that opened it when the dialog closes.
    useEffect(() => {
        if (!open) return;
        const previous =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
        const root = document.getElementById('root');
        const previousInert = root ? root.inert : false;
        const previousAriaHidden = root?.getAttribute('aria-hidden') ?? null;
        if (root) {
            root.inert = true;
            root.setAttribute('aria-hidden', 'true');
        }
        return () => {
            if (root) {
                root.inert = previousInert;
                if (previousAriaHidden === null) root.removeAttribute('aria-hidden');
                else root.setAttribute('aria-hidden', previousAriaHidden);
            }
            if (previous && document.contains(previous)) {
                window.requestAnimationFrame(() => previous.focus());
            }
        };
    }, [open]);

    const handleClose = useCallback(() => {
        if (busy) return;
        onClose();
    }, [onClose, busy]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') handleClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, handleClose]);

    // Keep keyboard focus inside the open dialog and put it on the first
    // control (Cancel in the confirmation step) instead of leaving it behind
    // on the reports table.
    useEffect(() => {
        if (!open) return;
        const dialog = document.querySelector<HTMLElement>(
            '[role="dialog"][aria-modal="true"]',
        );
        const focusables = dialog
            ? Array.from(
                  dialog.querySelectorAll<HTMLElement>(
                      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
                  ),
              )
            : [];
        const frame = window.requestAnimationFrame(() => {
            (focusables[0] ?? dialog)?.focus();
        });
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Tab' || !dialog) return;
            const currentFocusables = Array.from(
                dialog.querySelectorAll<HTMLElement>(
                    'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
                ),
            );
            if (currentFocusables.length === 0) {
                event.preventDefault();
                dialog.focus();
                return;
            }
            const first = currentFocusables[0];
            const last = currentFocusables[currentFocusables.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open, phase]);

    const existingAttestation =
        prep && history
            ? history.find(
                  (record) => record.stellarHash === prep.hash && record.status === 'confirmed',
              ) ?? null
            : null;
    const isAlreadyVerified = !!existingAttestation || !!report?.attestedCurrent;

    const handleContinue = useCallback(async () => {
        if (!report || reportId === null || !prep) return;
        const attested = await attest({
            reportId,
            prep,
            network,
            walletAddress: activeWalletAddress,
        });
        if (attested) {
            refreshPrep();
            onVerified?.();
        }
    }, [
        report,
        reportId,
        prep,
        attest,
        network,
        activeWalletAddress,
        refreshPrep,
        onVerified,
    ]);

    const handleRecheck = useCallback(async () => {
        const recovered = await recheckConfirmation();
        if (recovered) {
            refreshPrep();
            onVerified?.();
        }
    }, [recheckConfirmation, refreshPrep, onVerified]);

    if (!open || !report) return null;

    /* ---------- progress shell ---------- */
    if (busy) {
        return createPortal(
            <div className={BACKDROP_CLASSES}>
                <div
                    role="dialog"
                    aria-modal="true"
                    tabIndex={-1}
                    aria-label="Verifying report on Stellar"
                    aria-busy="true"
                    className={CARD_CLASSES}
                >
                    <LiveStatus message={phaseAnnouncement(phase, config.label)} />
                    <h2 className="mb-[16px] flex items-center gap-[9px] text-[14px] font-semibold">
                        <i className="fa-solid fa-cubes text-[13px] text-accent" aria-hidden="true"></i>
                        Verifying on Stellar
                    </h2>
                    <ProgressStepper phase={phase} networkLabel={config.label} />
                    <p className="mt-[16px] flex items-start gap-[8px] text-[12px] leading-relaxed text-[#888]">
                        <i className="fa-solid fa-lightbulb mt-[2px] text-[12px] text-accent"></i>
                        {phase === 'verifying'
                            ? 'Transaction landed — reading the proof back from the contract (verify(hash)) to confirm it.'
                            : phase === 'signing'
                              ? 'Check your wallet for the signature prompt. Declining leaves the report unattested.'
                              : 'Keep this tab open until the transaction is confirmed.'}
                    </p>
                </div>
            </div>,
            document.body,
        );
    }

    /* ---------- success ---------- */
    if (phase === 'verified' && result) {
        return createPortal(
            <div className={BACKDROP_CLASSES}>
                <div
                    role="dialog"
                    aria-modal="true"
                    tabIndex={-1}
                    aria-label="Report verified"
                    className={CARD_CLASSES}
                >
                    <LiveStatus message={phaseAnnouncement('verified', config.label)} />
                    <div className="mb-[14px] flex items-center gap-[12px]">
                        <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[rgba(0,255,132,.14)] text-[17px] text-mint">
                            <i className="fa-solid fa-check"></i>
                        </span>
                        <div>
                            <h2 className="text-[14.5px] font-semibold">Report verified</h2>
                            <p className="text-[12px] text-[#999]">
                                This exact report form is now recorded on Stellar {config.label}.
                            </p>
                        </div>
                    </div>
                    <a
                        className="mb-[6px] inline-flex max-w-full items-center gap-[7px] truncate text-[12.5px] text-accent hover:underline"
                        href={explorerTxUrl(result.txHash, network)}
                        target="_blank"
                        rel="noreferrer"
                        title={explorerTxUrl(result.txHash, network)}
                    >
                        <i className="fa-solid fa-arrow-up-right-from-square text-[11.5px]"></i>
                        Transaction {shorten(result.txHash)}
                    </a>
                    {chainRecord ? (
                        <div className="mb-[6px] rounded-[10px] border border-mint/25 bg-mint/[.07] p-[10px_12px] text-[12px] leading-relaxed text-mint">
                            <i className="fa-solid fa-circle-check mr-[6px] text-[12px]"></i>
                            Contract-verified on-chain — ledger {chainRecord.ledgerSequence}
                            {chainRecord.prevHash ? (
                                <>
                                    {' '}
                                    · revision of{' '}
                                    <span className="font-mono" title={chainRecord.prevHash}>
                                        {shorten(chainRecord.prevHash)}
                                    </span>
                                </>
                            ) : (
                                <>{' '}· first version (no previous hash)</>
                            )}
                        </div>
                    ) : (
                        <p className="mb-[6px] text-[12px] leading-relaxed text-[#888]">
                            Confirmed on {config.label}. On-chain readback was unavailable just now — the
                            transaction above is the proof; re-open to re-verify.
                        </p>
                    )}
                    {result.persistWarning ? (
                        <p className={`${FEE_NOTE_CLASSES} mb-[12px]`}>
                            <i className="fa-solid fa-triangle-exclamation mt-[2px] text-[12px]"></i>
                            <span>
                                Confirmed on-chain, but saving the attestation record failed:{' '}
                                {result.persistWarning}
                            </span>
                        </p>
                    ) : null}
                    <div className="mt-[16px] flex flex-wrap justify-end">
                        <button type="button" className={PRIMARY_BTN_CLASSES} onClick={onClose}>
                            Done
                        </button>
                    </div>
                </div>
            </div>,
            document.body,
        );
    }

    /* ---------- failed / pending confirmation ---------- */
    if (phase === 'failed' && flowError) {
        // A timeout happens AFTER submission: the transaction may still land.
        // Never tell the user "nothing was written" in that state.
        const pendingConfirmation = flowError.submittedMayConfirm && !!flowError.txHash;
        const heading = pendingConfirmation ? 'Confirmation pending' : 'Verification failed';
        const subtitle = pendingConfirmation
            ? `The transaction was submitted to Stellar ${config.label}, but confirmation was not observed in time. It may still confirm.`
            : 'Nothing was written to the blockchain.';
        return createPortal(
            <div className={BACKDROP_CLASSES}>
                <div
                    role="dialog"
                    aria-modal="true"
                    tabIndex={-1}
                    aria-label={heading}
                    className={CARD_CLASSES}
                >
                    <LiveStatus message={`${heading}. ${flowError.message}`} />
                    <div className="mb-[12px] flex items-center gap-[12px]">
                        <span
                            className={`flex h-[38px] w-[38px] items-center justify-center rounded-full text-[16px] ${
                                pendingConfirmation
                                    ? 'bg-[#ffb03a]/15 text-[#ffb03a]'
                                    : 'bg-[rgba(255,45,85,.14)] text-[#ff5577]'
                            }`}
                        >
                            <i
                                className={
                                    pendingConfirmation
                                        ? 'fa-solid fa-clock'
                                        : 'fa-solid fa-triangle-exclamation'
                                }
                            ></i>
                        </span>
                        <div>
                            <h2 className="text-[14.5px] font-semibold">{heading}</h2>
                            <p className="text-[12px] text-[#999]">{subtitle}</p>
                        </div>
                    </div>
                    <p
                        role="alert"
                        className={`mb-[8px] break-words rounded-[12px] p-[10px_12px] text-[12px] leading-snug ${
                            pendingConfirmation
                                ? 'border border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]'
                                : 'border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] text-[#ff7a94]'
                        }`}
                    >
                        {flowError.message}
                    </p>
                    {flowError.txHash ? (
                        <a
                            className="mb-[8px] inline-flex max-w-full items-center gap-[7px] truncate text-[12.5px] text-accent hover:underline"
                            href={explorerTxUrl(flowError.txHash, network)}
                            target="_blank"
                            rel="noreferrer"
                            title={explorerTxUrl(flowError.txHash, network)}
                        >
                            <i className="fa-solid fa-arrow-up-right-from-square text-[11.5px]"></i>
                            Transaction {shorten(flowError.txHash)}
                        </a>
                    ) : null}
                    <p className="mb-[4px] flex items-start gap-[7px] text-[12px] leading-relaxed text-[#888]">
                        <i className="fa-solid fa-circle-info mt-[2px] text-[12px] text-accent"></i>
                        <span>{flowError.guidance}</span>
                    </p>
                    <p className="mb-[4px] text-[12px] uppercase tracking-[.06em] text-[#777]">
                        Error code: {flowError.code}
                    </p>
                    <div className="mt-[16px] flex flex-wrap justify-end gap-[10px]">
                        <button type="button" className={GHOST_BTN_CLASSES} onClick={onClose}>
                            Close
                        </button>
                        {pendingConfirmation ? (
                            <button
                                type="button"
                                className={PRIMARY_BTN_CLASSES}
                                onClick={() => void handleRecheck()}
                            >
                                <i className="fa-solid fa-rotate-right text-[12px]"></i> Re-check confirmation
                            </button>
                        ) : (
                            <button
                                type="button"
                                className={PRIMARY_BTN_CLASSES}
                                onClick={() => {
                                    resetFlow();
                                    refreshPrep();
                                }}
                            >
                                <i className="fa-solid fa-rotate-right text-[12px]"></i> Try again
                            </button>
                        )}
                    </div>
                </div>
            </div>,
            document.body,
        );
    }

    /* ---------- confirmation ---------- */
    const continueDisabled =
        prepLoading || !prep || !activeWalletAddress || isAlreadyVerified;
    const lastUpdated =
        formatDateLabel(report.generatedAt) || report.date || '—';
    const datasetsLabel =
        (report.datasets ?? [])
            .map((key) => DATASET_LABELS[key] ?? key)
            .join(', ') || '—';

    return createPortal(
        <div
            className={BACKDROP_CLASSES}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) handleClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                aria-label="Verify report on Stellar"
                className={CARD_CLASSES}
            >
                <div className="mb-[16px] flex flex-wrap items-center justify-between gap-[10px]">
                    <h2 className="flex items-center gap-[9px] text-[14.5px] font-semibold">
                        <i className="fa-solid fa-cubes text-[13px] text-accent"></i>
                        Verify on Stellar
                    </h2>
                    <span className="inline-flex items-center gap-[6px] rounded-full border border-mint/30 bg-mint/10 px-[10px] py-[4px] text-[12px] font-semibold text-mint">
                        <i className="fa-solid fa-link text-[11.5px]"></i> Stellar {config.label}
                    </span>
                </div>

                <div className="mb-[14px] grid grid-cols-1 gap-[12px] sm:grid-cols-2">
                    <InfoRow label="Report" wide>
                        {report.title}
                    </InfoRow>
                    <InfoRow label="Scope">{reportScope(report)}</InfoRow>
                    <InfoRow label="Reporting period">
                        {reportPeriod(report.periodStart, report.periodEnd, report.date)}
                    </InfoRow>
                    <InfoRow label="Data included" wide>
                        {datasetsLabel}
                    </InfoRow>
                    <InfoRow label="Report hash">
                        {prepLoading ? (
                            <span className="text-[#888]">
                                <i className="fa-solid fa-spinner fa-spin mr-[6px] text-[12px] text-accent"></i>
                                Loading…
                            </span>
                        ) : prep?.hash && !prepError ? (
                            <span className="font-mono" title={prep.hash}>
                                {shorten(prep.hash)}
                            </span>
                        ) : (
                            <span className="text-[#ffb03a]">Unavailable — cannot attest right now</span>
                        )}
                    </InfoRow>
                    <InfoRow label="On-chain revision">
                        {prepLoading ? (
                            <span className="text-[#888]">Loading…</span>
                        ) : prep && !prepError ? (
                            prep.prevHash ? (
                                <span className="font-mono" title={prep.prevHash}>
                                    {shorten(prep.prevHash)}{' '}
                                    <span className="text-[#999]">→ on-chain prev_hash</span>
                                </span>
                            ) : (
                                <span className="text-[#ccc]">
                                    First version — no previous hash
                                </span>
                            )
                        ) : (
                            <span className="text-[#ccc]">
                                Unknown until attestation can be prepared
                            </span>
                        )}
                    </InfoRow>
                    <InfoRow label="Report ID">
                        {typeof report.id === 'number' ? `#${report.id}` : 'Local draft'}
                    </InfoRow>
                    <InfoRow label="Last updated">{lastUpdated}</InfoRow>
                    {!isAlreadyVerified ? (
                        <InfoRow label="Connected wallet" wide>
                            {activeWalletAddress ? (
                                <span className="font-mono" title={activeWalletAddress}>
                                    {shorten(activeWalletAddress, 6, 4)}
                                </span>
                            ) : (
                                <span className="text-[#ffb03a]">Not connected</span>
                            )}
                        </InfoRow>
                    ) : null}
                </div>

                {!isAlreadyVerified ? (
                    <>
                        <p className="mb-[12px] text-[12.5px] leading-relaxed text-[#bbb]">
                            Create an on-chain attestation for this INIT.AI report on Stellar{' '}
                            {config.label}.
                        </p>

                        <div className={`${FEE_NOTE_CLASSES} mb-[16px]`}>
                            <i className="fa-solid fa-coins mt-[2px] text-[12px]"></i>
                            <span>
                                A small network fee is charged by Stellar for the attestation transaction,
                                paid from your wallet&apos;s{' '}
                                {config.isMainnet ? 'XLM' : 'Testnet XLM'} balance.{' '}
                                {config.isMainnet
                                    ? 'Mainnet fees are paid in real XLM and have monetary value.'
                                    : 'Testnet XLM is free and has no monetary value.'}
                            </span>
                        </div>
                    </>
                ) : null}

                {reportId !== null ? (
                    <PendingAttestationNotice
                        reportId={reportId}
                        network={network}
                        onRecovered={() => {
                            refreshPrep();
                            onVerified?.();
                        }}
                    />
                ) : null}

                {prepError ? (
                    <p
                        role="alert"
                        className="mb-[10px] flex items-start gap-[7px] rounded-[12px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[10px_12px] text-[12px] leading-relaxed text-[#ff7a94]"
                    >
                        <i className="fa-solid fa-triangle-exclamation mt-[2px] text-[12px]" aria-hidden="true"></i>
                        <span>Could not prepare this attestation: {prepError}</span>
                    </p>
                ) : null}

                {isAlreadyVerified ? (
                    <p className="mb-[10px] flex items-start gap-[7px] rounded-[12px] border border-mint/30 bg-mint/10 p-[10px_12px] text-[12px] leading-relaxed text-mint">
                        <i className="fa-solid fa-circle-check mt-[2px] text-[12px]"></i>
                        <span>
                            This version is already verified on Stellar {config.label}. The proof is greenlit on-chain — no
                            new transaction is needed. Edit the report to attest a new version.
                            {existingAttestation ? (
                                <>
                                    {' '}
                                    <a
                                        href={explorerTxUrl(existingAttestation.txHash, network)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline"
                                    >
                                        View transaction {existingAttestation.txHash.slice(0, 8)}…
                                    </a>
                                </>
                            ) : null}
                        </span>
                    </p>
                ) : null}

                {!activeWalletAddress && !isAlreadyVerified ? (
                    <div className="mb-[10px] flex flex-wrap items-center gap-2 text-[12px] text-[#bbb]">
                        <span className="flex items-center gap-[7px]">
                            <i className="fa-solid fa-wallet text-accent" aria-hidden="true"></i>
                            Connect a Stellar wallet to continue.
                        </span>
                        <button
                            type="button"
                            onClick={() => void wallet.connect()}
                            disabled={wallet.connecting}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/12 bg-white/[.05] px-3 text-[12px] font-semibold text-white transition duration-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-[36px]"
                        >
                            <i
                                className={`fa-solid ${
                                    wallet.connecting ? 'fa-spinner fa-spin' : 'fa-wallet'
                                } text-[12px]`}
                                aria-hidden="true"
                            ></i>
                            {wallet.connecting ? 'Connecting…' : 'Connect wallet'}
                        </button>
                        {wallet.error ? (
                            <span role="alert" className="w-full text-[#ff7a94]">
                                {wallet.error}
                            </span>
                        ) : null}
                    </div>
                ) : null}

                <div className="flex flex-wrap justify-end gap-[10px]">
                    <button
                        type="button"
                        className={GHOST_BTN_CLASSES}
                        onClick={handleClose}
                    >
                        {isAlreadyVerified ? 'Close' : 'Cancel'}
                    </button>
                    {!isAlreadyVerified ? (
                        <button
                            type="button"
                            className={PRIMARY_BTN_CLASSES}
                            disabled={continueDisabled}
                            title={
                                !activeWalletAddress
                                    ? 'Connect a Stellar wallet first'
                                    : prepError
                                      ? 'The attestation could not be prepared'
                                      : !prep && !prepLoading
                                        ? 'Attestation details are not ready yet'
                                        : undefined
                            }
                            onClick={() => void handleContinue()}
                        >
                            <i
                                className="fa-solid fa-shield-halved text-[12px]"
                                aria-hidden="true"
                            ></i>
                            {prepLoading ? 'Preparing…' : 'Sign attestation in wallet'}
                        </button>
                    ) : null}
                </div>
            </div>
        </div>,
        document.body,
    );
}
