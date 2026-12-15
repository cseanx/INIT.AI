import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../common/Card';
import PanelHead from '../common/PanelHead';
import { explorerTxUrl } from '../../services/stellar/client';
import {
    PENDING_ATTESTATION_EVENT,
    clearPendingAttestation,
    listPendingAttestations,
    type PendingAttestation,
} from '../../services/stellar/pending';
import { recoverPendingAttestation } from '../../services/stellar/pendingRecovery';

function keyOf(record: PendingAttestation): string {
    return `${record.network}:${record.reportId}`;
}

function shorten(value: string, head = 10, tail = 8): string {
    return value.length <= head + tail + 2 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function formatWhen(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/**
 * Browser-local pending attestations (saved before signing) that can be
 * recovered on the Transactions page without asking for a new signature.
 */
export default function PendingAttestationsCard({
    onRecovered,
}: {
    onRecovered?: () => void;
}) {
    const [records, setRecords] = useState<PendingAttestation[]>(() =>
        listPendingAttestations(),
    );
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(() => setRecords(listPendingAttestations()), []);

    useEffect(() => {
        refresh();
        const onChange = () => refresh();
        window.addEventListener(PENDING_ATTESTATION_EVENT, onChange);
        window.addEventListener('storage', onChange);
        return () => {
            window.removeEventListener(PENDING_ATTESTATION_EVENT, onChange);
            window.removeEventListener('storage', onChange);
        };
    }, [refresh]);

    async function handleRecover(record: PendingAttestation) {
        setBusyKey(keyOf(record));
        setNotice(null);
        setError(null);
        const result = await recoverPendingAttestation(record);
        setBusyKey(null);
        if (result.status === 'recovered') {
            refresh();
            setNotice(
                result.ledgerSequence
                    ? `Recovered report #${record.reportId} — confirmed at ledger ${result.ledgerSequence} and saved.`
                    : `Recovered report #${record.reportId} and saved.`,
            );
            onRecovered?.();
            return;
        }
        if (result.status === 'pending') {
            setNotice(`Report #${record.reportId}: ${result.message}`);
            return;
        }
        setError(`Report #${record.reportId}: ${result.message}`);
    }

    function handleDismiss(record: PendingAttestation) {
        clearPendingAttestation(record.network, record.reportId);
        refresh();
    }

    if (records.length === 0 && !notice && !error) return null;

    return (
        <Card>
            <PanelHead title="Awaiting confirmation" />
            <p className="mb-4 max-w-[820px] text-[12.5px] leading-relaxed text-[#999]">
                Attempts started in this browser that have not been confirmed and saved yet. Re-check
                reads the contract directly (verify(hash)) and saves the proof when it exists — no
                new signature is requested.
            </p>
            {notice ? (
                <p
                    role="status"
                    className="mb-3 rounded-[12px] border border-mint/25 bg-mint/10 p-[10px_12px] text-[12.5px] leading-relaxed text-mint"
                >
                    {notice}
                </p>
            ) : null}
            {error ? (
                <p
                    role="alert"
                    className="mb-3 rounded-[12px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] p-[10px_12px] text-[12.5px] leading-relaxed text-[#ff7a94]"
                >
                    {error}
                </p>
            ) : null}
            {records.length > 0 ? (
                <ul className="flex flex-col gap-2" aria-label="Pending attestations">
                    {records.map((record) => {
                        const busy = busyKey === keyOf(record);
                        return (
                            <li
                                key={keyOf(record)}
                                className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/[.06] p-[12px_14px]"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Link
                                            to={`/report/edit?id=${record.reportId}&mode=view`}
                                            className="text-[13px] font-semibold text-white hover:text-accent hover:underline"
                                        >
                                            Report #{record.reportId}
                                        </Link>
                                        <span className="rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-[8px] py-[2px] text-[11.5px] font-semibold text-[#ffb03a]">
                                            {record.network === 'mainnet' ? 'Mainnet' : 'Testnet'} · awaiting confirmation
                                        </span>
                                        <span className="text-[11.5px] text-[#999]">
                                            started {formatWhen(record.startedAt)}
                                        </span>
                                    </div>
                                    <p className="mt-[5px] break-all font-mono text-[11.5px] leading-relaxed text-[#bbb]">
                                        digest {shorten(record.reportHash, 14, 10)} · wallet{' '}
                                        {shorten(record.wallet, 6, 4)}
                                    </p>
                                    {record.txHash ? (
                                        <a
                                            href={explorerTxUrl(record.txHash, record.network)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="mt-[3px] inline-flex items-center gap-1 font-mono text-[11.5px] text-accent hover:text-white hover:underline"
                                        >
                                            Transaction {shorten(record.txHash)}
                                            <i
                                                className="fa-solid fa-arrow-up-right-from-square text-[10px]"
                                                aria-hidden="true"
                                            ></i>
                                        </a>
                                    ) : (
                                        <p className="mt-[3px] text-[11.5px] text-[#999]">
                                            No transaction hash recorded yet.
                                        </p>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void handleRecover(record)}
                                        disabled={busyKey !== null}
                                        className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[11px] border-none bg-[#ffb03a] px-3 text-[12px] font-semibold text-[#1a1205] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <i
                                            className={`fa-solid ${
                                                busy ? 'fa-spinner fa-spin' : 'fa-rotate-right'
                                            } text-[11px]`}
                                            aria-hidden="true"
                                        ></i>
                                        {busy ? 'Checking…' : 'Re-check confirmation'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDismiss(record)}
                                        disabled={busyKey !== null}
                                        className="min-h-[40px] cursor-pointer rounded-[11px] border border-white/12 bg-white/[.04] px-3 text-[12px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                                    >
                                        Dismiss
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </Card>
    );
}
