import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
    STELLAR_ENABLED,
    explorerAccountUrl,
    explorerContractUrl,
    explorerTxUrl,
} from '../../services/stellar/client';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import {
    crossCheckProof,
    diffCanonicalPayloads,
    snapshotFromRecord,
    summarizeProof,
    type ProofIntegrityReport,
} from '../../services/stellar/proof';
import {
    buildProofReceipt,
    downloadJsonFile,
    receiptFilename,
} from '../../services/stellar/receipt';
import { useAttestationPreparation } from '../../hooks/useAttestationPreparation';
import { useStellarAttestation } from '../../hooks/useStellarAttestation';
import { useStellarWallet } from '../../hooks/useStellarWallet';
import { useStellarVerification } from '../../hooks/useStellarVerification';
import CopyButton from '../common/CopyButton';
import { SkeletonText } from '../common/Skeleton';
import PendingAttestationNotice from './PendingAttestationNotice';
import RevisionTimeline from './RevisionTimeline';
import type { Report } from '../../types';

const PANEL_CLASSES =
    'rounded-[18px] border border-white/8 bg-white/[.03] p-[18px] sm:p-[22px]';
const CHIP_CLASSES =
    'inline-flex items-center gap-[6px] rounded-full px-[10px] py-[4px] text-[12px] font-semibold';
const LABEL_CLASSES =
    'block text-[12px] font-medium uppercase tracking-[.06em] text-[#999]';
const MONO_VALUE_CLASSES =
    'mt-1 block break-all font-mono text-[12.5px] leading-relaxed text-white';
const LINK_CLASSES = 'text-accent hover:text-white hover:underline';

const IN_FLIGHT_PHASES = new Set([
    'connecting',
    'preparing',
    'signing',
    'submitting',
    'confirming',
    'verifying',
]);

/** Plain-language chain status, straight from the Soroban contract. */
function VerificationStatusLine({
    verification,
    integrity,
    context = 'unverified',
}: {
    verification: ReturnType<typeof useStellarVerification>;
    /** Database-vs-chain comparison for the verified record (when available). */
    integrity?: ProofIntegrityReport;
    /** "verified" keeps the wording additive instead of casting doubt on the
     *  database proof above it. */
    context?: 'verified' | 'unverified';
}) {
    const { outcome, recheck } = verification;
    if (outcome === 'unchecked' || outcome === 'checking') {
        return (
            <p className="flex items-center gap-[7px] text-[12px] text-[#aaa]">
                <i className="fa-solid fa-spinner fa-spin text-accent" aria-hidden="true"></i>
                {context === 'verified'
                    ? 'Re-checking the contract independently…'
                    : 'Checking the Stellar network…'}
            </p>
        );
    }
    if (outcome === 'valid') {
        if (integrity?.checked && !integrity.ok) {
            return (
                <div className="rounded-[10px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[10px_12px] text-[12px] leading-relaxed text-[#ff7a94]">
                    <p className="flex items-start gap-[7px] font-semibold">
                        <i className="fa-solid fa-triangle-exclamation mt-[2px]" aria-hidden="true"></i>
                        The proof exists on-chain, but the stored record does not match the contract.
                    </p>
                    <ul className="mt-[6px] list-disc space-y-1 pl-[20px]">
                        {integrity.issues.map((issue) => (
                            <li key={issue.field}>
                                {issue.message}
                            </li>
                        ))}
                    </ul>
                </div>
            );
        }
        return (
            <p className="flex items-start gap-[7px] text-[12px] leading-relaxed text-mint">
                <i className="fa-solid fa-circle-check mt-[2px]" aria-hidden="true"></i>
                <span>
                    Independently confirmed against the Soroban contract.
                    {integrity?.checked
                        ? ' Stored record matches the on-chain digest, wallet, report reference, and revision link.'
                        : ''}
                </span>
            </p>
        );
    }
    if (outcome === 'none') {
        if (context === 'verified') return null;
        return (
            <p className="flex items-start gap-[7px] text-[12px] leading-relaxed text-[#aaa]">
                <i className="fa-solid fa-circle-info mt-[2px] text-accent" aria-hidden="true"></i>
                This report version has not been recorded on Stellar yet.
            </p>
        );
    }
    return (
        <p className="flex flex-wrap items-center gap-[7px] rounded-[10px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[8px_12px] text-[12px] leading-relaxed text-[#ffb03a]">
            <i className="fa-solid fa-wifi" aria-hidden="true"></i>
            The contract readback could not answer just now.
            <button
                type="button"
                onClick={recheck}
                className={`${LINK_CLASSES} cursor-pointer font-semibold`}
            >
                Try again
            </button>
        </p>
    );
}

/** Label + full value + copy control. Nothing in the proof is truncated. */
function ProofField({
    label,
    value,
    copyLabel,
    href,
    children,
}: {
    label: string;
    value?: string;
    copyLabel?: string;
    href?: string;
    children?: ReactNode;
}) {
    return (
        <div className="min-w-0">
            <span className={LABEL_CLASSES}>{label}</span>
            <div className="mt-1 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    {children ?? (
                        <span className={MONO_VALUE_CLASSES}>{value}</span>
                    )}
                    {href && value ? (
                        <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className={`mt-1 inline-flex items-center gap-1 text-[12px] font-semibold ${LINK_CLASSES}`}
                        >
                            Open in Stellar Expert
                            <i className="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden="true"></i>
                        </a>
                    ) : null}
                </div>
                {value && copyLabel ? (
                    <CopyButton value={value} label={copyLabel} className="mt-0.5" />
                ) : null}
            </div>
        </div>
    );
}

/**
 * Stellar attestation panel for a saved report.
 * Renders nothing when the integration is disabled or the report only
 * exists locally (no server hash to prove).
 */
export default function StellarVerifyPanel({
    report,
    canAttest = true,
}: {
    report: Report;
    /** False when the viewer is not the owner or an LGU Administrator. */
    canAttest?: boolean;
}) {
    const reportId = typeof report.id === 'number' ? report.id : null;
    const enabled = STELLAR_ENABLED && reportId !== null;
    const { network, config } = useStellarNetwork();
    const wallet = useStellarWallet();
    const att = useStellarAttestation();
    const prepState = useAttestationPreparation(enabled ? reportId : null, network);
    const { prep, history, loading, error: prepError, refresh } = prepState;

    // SOW review step: the wallet prompt only opens after the user has seen
    // exactly what will be signed.
    const [reviewing, setReviewing] = useState(false);

    // Re-fetch the server-authoritative digest whenever the report content
    // changes (e.g. after saving an edit) so stale proofs are detected.
    const contentFingerprint = useMemo(
        () =>
            JSON.stringify([
                report.title,
                report.type,
                report.status,
                report.area,
                report.city,
                report.coverage,
                report.periodStart,
                report.periodEnd,
                report.preparedBy,
                report.autoPriorityAreas,
                report.datasets,
                report.areas,
                report.sections,
                report.recommendations,
                report.avgSurfaceTemp,
                report.peakTemp,
                report.peakArea,
                report.criticalCount,
                report.highCount,
                report.moderateCount,
                report.avgCanopy,
                report.mitigationProjects,
                report.generatedAt,
            ]),
        [report],
    );
    const previousFingerprint = useRef(contentFingerprint);
    useEffect(() => {
        if (previousFingerprint.current === contentFingerprint) return;
        previousFingerprint.current = contentFingerprint;
        refresh();
    }, [contentFingerprint, refresh]);

    const messageHash = prep?.hash ?? null;
    // Chain-truth check: ask the contract itself, independent of our database.
    const verification = useStellarVerification(messageHash);

    const summary = useMemo(() => summarizeProof(history, messageHash), [history, messageHash]);
    const confirmed = summary.confirmed;
    const currentProof = summary.currentProof;
    const integrity = crossCheckProof(currentProof, verification.record);
    const latestSnapshotJson = summary.latestProof
        ? snapshotFromRecord(summary.latestProof)
        : null;
    const currentCanonicalJson = prep?.canonicalPayload ?? null;
    const fieldDiff = useMemo(
        () =>
            summary.editedSinceProof
                ? diffCanonicalPayloads(latestSnapshotJson, currentCanonicalJson)
                : null,
        [summary.editedSinceProof, latestSnapshotJson, currentCanonicalJson],
    );
    const justVerified =
        att.phase === 'verified' &&
        att.result &&
        att.result.reportHash === messageHash
            ? att.result
            : null;
    const revision =
        summary.activeRevision > 0
            ? summary.activeRevision
            : justVerified
              ? confirmed.length + 1
              : 0;

    const busy = IN_FLIGHT_PHASES.has(att.phase);

    async function handleVerify() {
        if (!canAttest || !prep || reportId === null) return;
        setReviewing(false);
        const result = await att.attest({
            reportId,
            prep,
            network,
            walletAddress: wallet.address,
        });
        if (result) {
            refresh();
        }
    }

    async function handleRecheck() {
        const result = await att.recheckConfirmation();
        if (result) {
            refresh();
        }
    }

    if (!enabled) return null;

    /* ---------- verified state ---------- */
    if (currentProof || justVerified) {
        const hash = currentProof?.stellarHash ?? justVerified!.reportHash;
        const txHash = currentProof?.txHash ?? justVerified!.txHash;
        const proofWallet = currentProof?.wallet ?? justVerified!.wallet;
        const contractId = currentProof?.contractId ?? prep?.contractId ?? config.contractId;
        const prevHash = currentProof ? currentProof.prevHash : justVerified!.prevHash;
        const chain = currentProof ? verification.record : justVerified!.chainRecord;
        const recordedAt = currentProof
            ? new Date(currentProof.createdAt)
            : chain
              ? new Date(chain.recordedAt * 1000)
              : new Date();
        const persistWarning = currentProof ? null : justVerified!.persistWarning;
        const readbackUnavailable =
            !currentProof && justVerified!.readback === 'unavailable';

        function handleDownloadReceipt() {
            const receipt = buildProofReceipt({
                network,
                contractId,
                reportDigest: hash,
                previousDigest: prevHash,
                transactionHash: txHash,
                submittingWallet: proofWallet,
                reportReference: String(report.id),
                reportTitle: report.title,
                ledgerSequence: chain?.ledgerSequence ?? null,
                recordedAt: Number.isNaN(recordedAt.getTime())
                    ? null
                    : recordedAt.toISOString(),
                matchesCurrentContent: true,
                integrity: {
                    checked: currentProof ? integrity.checked : false,
                    ok: currentProof ? integrity.ok : true,
                    issues: currentProof ? integrity.issues.map((issue) => issue.message) : [],
                },
                mirrorLookup: currentProof ? 'found' : 'unavailable',
                contractReadback: chain ? 'verified' : 'unavailable',
            });
            downloadJsonFile(receiptFilename(receipt), receipt);
        }

        return (
            <section className={PANEL_CLASSES} aria-label="Stellar attestation proof">
                <PendingAttestationNotice
                    reportId={reportId}
                    network={network}
                    onRecovered={refresh}
                />
                <div className="mb-[16px] flex flex-wrap items-center justify-between gap-[10px]">
                    <div className="flex flex-wrap items-center gap-2">
                        <h4 className="flex items-center gap-[9px] text-[14px] font-semibold">
                            <i className="fa-solid fa-circle-check text-[14px] text-mint" aria-hidden="true"></i>
                            Verified on Stellar
                        </h4>
                        <span className={`${CHIP_CLASSES} border border-mint/30 bg-mint/10 text-mint`}>
                            <i className="fa-solid fa-link text-[11.5px]" aria-hidden="true"></i> {config.label}
                        </span>
                        {revision > 0 ? (
                            <span className={`${CHIP_CLASSES} border border-white/10 bg-white/[.04] text-[#ccc]`}>
                                Revision {revision} of {Math.max(confirmed.length, revision)}
                            </span>
                        ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            onClick={handleDownloadReceipt}
                            className="inline-flex cursor-pointer items-center gap-1.5 border-none bg-transparent p-0 text-[12px] font-semibold text-accent hover:text-white hover:underline"
                        >
                            <i className="fa-solid fa-file-arrow-down text-[11px]" aria-hidden="true"></i>
                            Download proof receipt
                        </button>
                        <a
                            href={`/verify?hash=${hash}&network=${network}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent hover:text-white hover:underline"
                        >
                            Open public verifier
                            <i className="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden="true"></i>
                        </a>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <ProofField
                            label="Report hash · SHA-256"
                            value={hash}
                            copyLabel="Copy report hash"
                        />
                    </div>
                    <ProofField
                        label="Transaction"
                        value={txHash}
                        copyLabel="Copy transaction hash"
                        href={explorerTxUrl(txHash, network)}
                    />
                    <ProofField
                        label="Submitting wallet"
                        value={proofWallet}
                        copyLabel="Copy wallet address"
                        href={explorerAccountUrl(proofWallet, network)}
                    />
                    <ProofField
                        label="Contract"
                        value={contractId}
                        copyLabel="Copy contract ID"
                        href={explorerContractUrl(contractId, network)}
                    />
                    <ProofField label="Network">
                        <span className="mt-1 block text-[13px] font-medium text-white">
                            Stellar {config.label}
                        </span>
                    </ProofField>
                    <ProofField label="Recorded at">
                        <span className="mt-1 block text-[13px] text-white">
                            {recordedAt.toLocaleString()}
                        </span>
                    </ProofField>
                    <ProofField
                        label={prevHash ? 'Previous digest' : 'Revision chain'}
                        value={prevHash ?? undefined}
                        copyLabel={prevHash ? 'Copy previous digest' : undefined}
                    >
                        {prevHash ? undefined : (
                            <span className="mt-1 block text-[13px] text-[#bbb]">
                                First recorded version for this report.
                            </span>
                        )}
                    </ProofField>
                </div>

                {persistWarning ? (
                    <p className="mt-[12px] flex items-start gap-[7px] rounded-[12px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[10px_12px] text-[12px] leading-snug text-[#ffb03a]">
                        <i className="fa-solid fa-triangle-exclamation mt-[2px] text-[12px]" aria-hidden="true"></i>
                        <span>
                            Confirmed on-chain, but saving its details failed: {persistWarning}
                        </span>
                    </p>
                ) : null}

                <p className="mt-[14px] border-t border-white/6 pt-[12px] text-[12px] leading-relaxed text-[#aaa]">
                    <i className="fa-solid fa-shield-halved mr-[6px] text-accent" aria-hidden="true"></i>
                    On-chain: the digest, wallet, and ledger time. Report content, place names, and
                    coordinates stay in INIT.AI. Editing the report makes this proof stale.
                </p>
                <div className="mt-[10px]">
                    {readbackUnavailable ? (
                        <p className="flex items-start gap-[7px] rounded-[10px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[8px_12px] text-[12px] leading-relaxed text-[#ffb03a]">
                            <i className="fa-solid fa-wifi mt-[2px]" aria-hidden="true"></i>
                            Transaction confirmed, but the on-chain readback was unavailable just now.
                            Re-open this report to re-check it.
                        </p>
                    ) : currentProof ? (
                        <VerificationStatusLine
                            verification={verification}
                            integrity={integrity}
                            context="verified"
                        />
                    ) : (
                        <p className="flex items-start gap-[7px] text-[12px] leading-relaxed text-mint">
                            <i className="fa-solid fa-circle-check mt-[2px]" aria-hidden="true"></i>
                            Contract-verified on-chain — ledger {chain?.ledgerSequence ?? '—'}.
                        </p>
                    )}
                </div>
                <RevisionTimeline records={history} currentHash={messageHash} network={network} />
            </section>
        );
    }

    /* ---------- unverified / in-progress / failed ---------- */
    const phaseLabel: Record<string, string> = {
        connecting: 'Connecting wallet…',
        preparing: 'Preparing attestation…',
        signing: 'Awaiting wallet signature…',
        submitting: 'Submitting to Stellar…',
        confirming: `Confirming on ${config.label}…`,
        verifying: 'Verifying on-chain…',
    };
    const inFlight = busy ? (phaseLabel[att.phase] ?? 'Working…') : null;

    return (
        <section
            className={PANEL_CLASSES}
            aria-label="Stellar attestation"
            aria-busy={Boolean(inFlight)}
        >
            <PendingAttestationNotice
                reportId={reportId}
                network={network}
                onRecovered={refresh}
            />
            <div className="mb-[12px] flex flex-wrap items-center justify-between gap-[10px]">
                <h4 className="flex items-center gap-[9px] text-[14px] font-semibold">
                    <i className="fa-solid fa-cubes text-[13px] text-accent" aria-hidden="true"></i>
                    Stellar attestation
                </h4>
                {!inFlight ? (
                    <span className={`${CHIP_CLASSES} border border-white/10 bg-white/[.04] text-[#bbb]`}>
                        Not verified yet
                    </span>
                ) : (
                    <span
                        role="status"
                        aria-live="polite"
                        className={`${CHIP_CLASSES} border border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]`}
                    >
                        <i className="fa-solid fa-spinner fa-spin text-[11.5px]" aria-hidden="true"></i>{' '}
                        {inFlight}
                    </span>
                )}
            </div>

            {inFlight ? (
                <p className="text-[12.5px] leading-relaxed text-[#bbb]">
                    Follow the prompts in your wallet extension. Keep this tab open until the
                    transaction is confirmed.
                </p>
            ) : (
                <>
                    {summary.editedSinceProof && summary.latestProof ? (
                        <div className="mb-[12px] rounded-[12px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[10px_12px] text-[12px] leading-relaxed text-[#ffb03a]">
                            <p className="flex items-start gap-[7px] font-semibold">
                                <i className="fa-solid fa-pen-to-square mt-[2px]" aria-hidden="true"></i>
                                Edited since the last attestation
                            </p>
                            <p className="mt-[5px] pl-[19px]">
                                This report&apos;s current content has a new digest and no longer matches
                                the latest on-chain proof (version {confirmed.length}).{' '}
                                <a
                                    href={explorerTxUrl(summary.latestProof.txHash, network)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="underline"
                                >
                                    View the previous proof
                                </a>
                                . Attesting now records version {confirmed.length + 1}, linked to the
                                previous digest.
                            </p>
                            {fieldDiff?.available ? (
                                fieldDiff.changes.length > 0 ? (
                                    <div className="mt-3 pl-[19px]">
                                        <p className="text-[11px] font-semibold uppercase tracking-[.06em] text-[#ffd89b]">
                                            {fieldDiff.changes.length} field
                                            {fieldDiff.changes.length === 1 ? '' : 's'} changed since this
                                            proof
                                        </p>
                                        <ul className="mt-2 flex flex-col gap-1.5">
                                            {fieldDiff.changes.map((change) => (
                                                <li
                                                    key={change.field}
                                                    className="rounded-[10px] border border-[#ffb03a]/15 bg-black/15 p-[8px_10px]"
                                                >
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-[12px] font-semibold text-[#ffd89b]">
                                                            {change.label}
                                                        </span>
                                                        <span className="font-mono text-[10.5px] text-[#c7a66f]">
                                                            {change.field}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                                        <div className="min-w-0">
                                                            <span className="block text-[10px] font-medium uppercase tracking-[.05em] text-[#b99a6a]">
                                                                Attested
                                                            </span>
                                                            <p className="mt-[2px] max-h-[76px] overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-white/6 bg-black/20 p-[6px_8px] font-mono text-[11px] leading-relaxed text-[#e8d9bf]">
                                                                {change.beforeText}
                                                            </p>
                                                        </div>
                                                        <div className="min-w-0">
                                                            <span className="block text-[10px] font-medium uppercase tracking-[.05em] text-[#ffd89b]">
                                                                Now
                                                            </span>
                                                            <p className="mt-[2px] max-h-[76px] overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-[#ffb03a]/20 bg-black/25 p-[6px_8px] font-mono text-[11px] leading-relaxed text-white">
                                                                {change.afterText}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ) : (
                                    <p className="mt-[5px] pl-[19px] text-[11.5px] text-[#e5c48f]">
                                        The digest changed, but no individual report field differs
                                        under the canonical rules.
                                    </p>
                                )
                            ) : fieldDiff ? (
                                <p className="mt-[5px] pl-[19px] text-[11.5px] text-[#e5c48f]">
                                    {loading
                                        ? 'Comparing report fields…'
                                        : 'Field-level changes are unavailable for this earlier proof because no content snapshot was stored with it.'}
                                </p>
                            ) : null}
                        </div>
                    ) : null}
                    <VerificationStatusLine verification={verification} />
                    <div className="mt-[14px] grid grid-cols-1 gap-x-6 gap-y-4 border-t border-white/6 pt-[14px] sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <ProofField
                                label="Digest to attest · SHA-256"
                                value={messageHash ?? undefined}
                                copyLabel="Copy digest to attest"
                            >
                                {messageHash ? undefined : loading ? (
                                    <SkeletonText
                                        label="Loading digest"
                                        className="h-[13px] w-[320px]"
                                    />
                                ) : (
                                    <span className="mt-1 block text-[12.5px] text-[#999]">
                                        {prepError
                                            ? `Could not prepare this report: ${prepError}`
                                            : 'Digest unavailable — reload the report.'}
                                    </span>
                                )}
                            </ProofField>
                        </div>
                        <ProofField label="Network">
                            <span className="mt-1 block text-[13px] font-medium text-white">
                                Stellar {config.label}
                            </span>
                        </ProofField>
                        <ProofField
                            label="Contract"
                            value={config.contractId}
                            copyLabel="Copy contract ID"
                            href={explorerContractUrl(config.contractId, network)}
                        />
                        <ProofField
                            label="Revision link"
                            value={prep?.prevHash ?? undefined}
                            copyLabel={prep?.prevHash ? 'Copy previous digest' : undefined}
                        >
                            {prep?.prevHash ? undefined : loading ? (
                                <SkeletonText label="Resolving revision link" />
                            ) : (
                                <span className="mt-1 block text-[13px] text-[#bbb]">
                                    First version — no previous hash.
                                </span>
                            )}
                        </ProofField>
                    </div>
                    {wallet.address ? (
                        <p className="mt-[12px] flex flex-wrap items-center gap-[7px] text-[12px] text-[#aaa]">
                            <i className="fa-solid fa-wallet text-accent" aria-hidden="true"></i>
                            Connected wallet:
                            <span className="break-all font-mono">{wallet.address}</span>
                            <button
                                type="button"
                                className={`${LINK_CLASSES} cursor-pointer font-semibold`}
                                onClick={refresh}
                            >
                                Refresh
                            </button>
                        </p>
                    ) : null}
                    {!canAttest ? (
                        <p className="mt-[12px] flex items-start gap-[8px] rounded-[10px] border border-white/8 bg-white/[.03] p-[10px_12px] text-[12px] leading-relaxed text-[#aaa]">
                            <i className="fa-solid fa-lock mt-[2px] text-[12px]" aria-hidden="true"></i>
                            Only the report owner or an LGU Administrator can record an
                            attestation for this report.
                        </p>
                    ) : !reviewing ? (
                        <>
                            <p className="mb-[14px] mt-[10px] max-w-[640px] text-[12.5px] leading-relaxed text-[#bbb]">
                                Record a timestamped SHA-256 fingerprint of this exact report on
                                Stellar {config.label}. Anyone can later check that the report has
                                not been altered; the chain proves existence, not the science.
                            </p>

                            {att.error ? (
                                <div
                                    className={`mb-[12px] rounded-[10px] border p-[10px_12px] text-[12px] leading-snug ${
                                        att.error.submittedMayConfirm && att.error.txHash
                                            ? 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]'
                                            : 'border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] text-[#ff7a94]'
                                    }`}
                                >
                                    <p className="flex items-start gap-[8px]">
                                        <i
                                            className={`fa-solid mt-[2px] text-[12px] ${
                                                att.error.submittedMayConfirm && att.error.txHash
                                                    ? 'fa-clock'
                                                    : 'fa-triangle-exclamation'
                                            }`}
                                            aria-hidden="true"
                                        ></i>
                                        <span>
                                            <strong className="font-semibold">
                                                {att.error.submittedMayConfirm && att.error.txHash
                                                    ? 'Confirmation pending'
                                                    : 'Verification failed'}
                                            </strong>{' '}
                                            — {att.error.message} {att.error.guidance}
                                        </span>
                                    </p>
                                    {att.error.txHash ? (
                                        <div className="mt-[8px] flex flex-wrap items-center gap-3 pl-[20px]">
                                            <a
                                                href={explorerTxUrl(att.error.txHash, network)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 font-mono text-[11.5px] underline"
                                            >
                                                {att.error.txHash.slice(0, 10)}…{att.error.txHash.slice(-8)}
                                            </a>
                                            {att.error.submittedMayConfirm ? (
                                                <button
                                                    type="button"
                                                    onClick={() => void handleRecheck()}
                                                    className="cursor-pointer font-semibold underline"
                                                >
                                                    Re-check confirmation
                                                </button>
                                            ) : null}
                                        </div>
                                    ) : null}
                                    <p className="mt-[5px] pl-[20px] text-[11px] uppercase tracking-[.06em] opacity-70">
                                        Error code: {att.error.code}
                                    </p>
                                </div>
                            ) : null}

                            <button
                                type="button"
                                onClick={() => setReviewing(true)}
                                disabled={!prep || loading}
                                className="flex min-h-[44px] w-auto cursor-pointer items-center gap-2 rounded-[14px] border-none bg-gradient-to-r from-primary to-accent p-[12px_22px] text-[13.5px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <i className="fa-solid fa-cubes text-[12px]" aria-hidden="true"></i>
                                Verify on Stellar
                            </button>
                        </>
                    ) : (
                        <div className="max-w-[640px] rounded-[14px] border border-white/10 bg-white/[.04] p-[14px_16px]">
                            <p className="text-[13px] font-semibold text-white">
                                Review before signing
                            </p>
                            <p className="mt-1 text-[12px] leading-relaxed text-[#aaa]">
                                Signing opens your wallet for one Soroban attestation. Nothing is
                                written until you confirm there.
                            </p>
                            <ul className="mt-3 flex flex-col gap-2 text-[12px] leading-snug text-[#bbb]">
                                <li className="flex items-start gap-2">
                                    <i className="fa-solid fa-check mt-[3px] text-[10px] text-mint" aria-hidden="true"></i>
                                    The digest shown above is written once and can never be changed.
                                </li>
                                <li className="flex items-start gap-2">
                                    <i className="fa-solid fa-check mt-[3px] text-[10px] text-mint" aria-hidden="true"></i>
                                    Report content, titles, and place names stay off-chain.
                                </li>
                                <li className="flex items-start gap-2">
                                    <i className="fa-solid fa-check mt-[3px] text-[10px] text-mint" aria-hidden="true"></i>
                                    Network Stellar {config.label} · contract{' '}
                                    <span className="font-mono">
                                        {config.contractId.slice(0, 6)}…{config.contractId.slice(-6)}
                                    </span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <i className="fa-solid fa-link mt-[3px] text-[10px] text-accent" aria-hidden="true"></i>
                                    {prep?.prevHash ? (
                                        <>
                                            Revision linked to previous digest{' '}
                                            <span className="break-all font-mono">{prep.prevHash}</span>
                                        </>
                                    ) : (
                                        'First version — no previous digest is linked.'
                                    )}
                                </li>
                                <li className="flex items-start gap-2">
                                    <i className="fa-solid fa-wallet mt-[2px] text-[10px] text-accent" aria-hidden="true"></i>
                                    {wallet.address ? (
                                        <>Signing wallet <span className="break-all font-mono">{wallet.address}</span></>
                                    ) : (
                                        'Your wallet will be requested when you confirm.'
                                    )}
                                </li>
                            </ul>
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => void handleVerify()}
                                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border-none bg-gradient-to-r from-primary to-accent px-5 text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition hover:-translate-y-0.5 disabled:opacity-40"
                                >
                                    <i className="fa-solid fa-pen-nib text-[12px]" aria-hidden="true"></i>
                                    Confirm &amp; sign in your wallet
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setReviewing(false)}
                                    className="min-h-[44px] cursor-pointer rounded-[12px] border border-white/12 bg-white/[.04] px-5 text-[13px] font-semibold text-white transition hover:bg-white/9"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}
            <RevisionTimeline records={history} currentHash={messageHash} network={network} />
        </section>
    );
}
