import { usePendingAttestation } from '../../hooks/usePendingAttestation';
import { explorerTxUrl, type StellarNetwork } from '../../services/stellar/client';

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
 * Amber recovery banner for a pending attestation stored in this browser.
 * Re-check issues a free verify(hash) readback and saves the proof if found;
 * it never asks for another wallet signature.
 */
export default function PendingAttestationNotice({
    reportId,
    network,
    onRecovered,
}: {
    reportId: number | null | undefined;
    network: StellarNetwork;
    /** Called after the on-chain proof was recovered and persisted. */
    onRecovered?: () => void;
}) {
    const { pending, busy, notice, error, recover, dismiss } = usePendingAttestation(
        reportId,
        network,
    );

    if (!pending && !notice && !error) return null;

    async function handleRecover() {
        const recovered = await recover();
        if (recovered) onRecovered?.();
    }

    if (!pending) {
        return (
            <div className="mb-[12px] rounded-[12px] border border-mint/25 bg-mint/[.07] p-[10px_12px] text-[12px] leading-relaxed text-mint">
                <p className="flex items-start gap-[7px]">
                    <i className="fa-solid fa-circle-check mt-[2px]" aria-hidden="true"></i>
                    <span>{notice ?? 'Verification recovered.'}</span>
                </p>
                {error ? <p className="mt-[4px] pl-[19px] text-[#ff7a94]">{error}</p> : null}
            </div>
        );
    }

    return (
        <div className="mb-[12px] rounded-[12px] border border-[#ffb03a]/30 bg-[#ffb03a]/10 p-[10px_12px] text-[12px] leading-relaxed text-[#ffb03a]">
            <p className="flex items-start gap-[7px] font-semibold">
                <i className="fa-solid fa-clock mt-[2px]" aria-hidden="true"></i>
                Verification awaiting confirmation
            </p>
            <div className="mt-[5px] space-y-1 pl-[19px]">
                <p>
                    Started {formatWhen(pending.startedAt)} · fingerprint{' '}
                    <span className="font-mono" title={pending.reportHash}>
                        {shorten(pending.reportHash)}
                    </span>{' '}
                    · wallet{' '}
                    <span className="font-mono" title={pending.wallet}>
                        {shorten(pending.wallet, 6, 4)}
                    </span>
                </p>
                {pending.txHash ? (
                    <p>
                        Transaction{' '}
                        <a
                            href={explorerTxUrl(pending.txHash, pending.network)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono underline hover:text-white"
                        >
                            {shorten(pending.txHash)}
                        </a>{' '}
                        — it may still confirm.
                    </p>
                ) : (
                    <p>
                        No transaction hash was recorded before this page was interrupted. Re-check
                        to see whether Stellar has a record of it.
                    </p>
                )}
                {notice ? (
                    <p role="status" className="text-[#ffd89b]">
                        {notice}
                    </p>
                ) : null}
                {error ? (
                    <p role="alert" className="text-[#ff7a94]">
                        {error}
                    </p>
                ) : null}
            </div>
            <div className="mt-[8px] flex flex-wrap items-center gap-2 pl-[19px]">
                <button
                    type="button"
                    onClick={() => void handleRecover()}
                    disabled={busy}
                    className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[10px] border-none bg-[#ffb03a] px-3 text-[12px] font-semibold text-[#1a1205] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <i
                        className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-rotate-right'} text-[11px]`}
                        aria-hidden="true"
                    ></i>
                    {busy ? 'Checking Stellar…' : 'Re-check confirmation'}
                </button>
                <button
                    type="button"
                    onClick={dismiss}
                    disabled={busy}
                    className="min-h-[40px] cursor-pointer rounded-[10px] border border-white/15 bg-white/[.05] px-3 text-[12px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                    Dismiss
                </button>
            </div>
        </div>
    );
}
