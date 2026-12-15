import {
    explorerAccountUrl,
    explorerTxUrl,
    type StellarNetwork,
} from '../../services/stellar/client';
import { buildRevisionTimeline } from '../../services/stellar/proof';
import type { ReportAttestationRecord } from '../../types/stellar';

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

function linkLabel(status: 'first' | 'linked' | 'unlinked' | 'mismatch'): string {
    switch (status) {
        case 'first':
            return 'First version';
        case 'linked':
            return 'Linked to previous';
        case 'unlinked':
            return 'No prev_hash';
        case 'mismatch':
            return 'Unknown prev_hash';
    }
}

/**
 * Chronological on-chain revision history for one report. Shows whether each
 * version is the current content, how it links to the previous digest, and
 * gives direct Stellar Expert links for independent verification.
 */
export default function RevisionTimeline({
    records,
    currentHash,
    network,
}: {
    records: readonly ReportAttestationRecord[];
    currentHash: string | null;
    network: StellarNetwork;
}) {
    const entries = buildRevisionTimeline(records, currentHash);
    if (entries.length === 0) return null;

    return (
        <section
            className="mt-[16px] border-t border-white/6 pt-[14px]"
            aria-label="Attestation revision history"
        >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-[12px] font-medium uppercase tracking-[.06em] text-[#999]">
                    Revision history
                </h5>
                <span className="text-[11.5px] text-[#888]">
                    {entries.length} confirmed version{entries.length === 1 ? '' : 's'} on Stellar {network === 'mainnet' ? 'Mainnet' : 'Testnet'}
                </span>
            </div>
            <ol className="flex flex-col gap-2">
                {entries.map(({ record, revision, isActive, linkStatus }) => {
                    const linkTone =
                        linkStatus === 'mismatch' || linkStatus === 'unlinked'
                            ? 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]'
                            : 'border-white/10 bg-white/[.03] text-[#aaa]';
                    return (
                        <li
                            key={record.id}
                            className={`rounded-[12px] border p-[10px_12px] ${
                                isActive
                                    ? 'border-mint/25 bg-mint/[.05]'
                                    : 'border-white/8 bg-white/[.02]'
                            }`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-white/12 bg-white/[.05] px-[8px] py-[2px] text-[11.5px] font-semibold text-white">
                                        v{revision}
                                    </span>
                                    {isActive ? (
                                        <span className="rounded-full border border-mint/30 bg-mint/10 px-[8px] py-[2px] text-[11.5px] font-semibold text-mint">
                                            Current content
                                        </span>
                                    ) : (
                                        <span className="rounded-full border border-white/10 bg-white/[.03] px-[8px] py-[2px] text-[11.5px] text-[#999]">
                                            Previous content
                                        </span>
                                    )}
                                    <span
                                        className={`rounded-full border px-[8px] py-[2px] text-[11.5px] ${linkTone}`}
                                    >
                                        {linkLabel(linkStatus)}
                                    </span>
                                </div>
                                <span className="text-[11.5px] text-[#888]">
                                    {formatWhen(record.createdAt)}
                                </span>
                            </div>
                            <div className="mt-[7px] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#999]">
                                <span className="font-mono text-[#ccc]" title={record.stellarHash}>
                                    digest {shorten(record.stellarHash)}
                                </span>
                                <span className="font-mono" title={record.wallet}>
                                    {shorten(record.wallet, 6, 4)}
                                </span>
                                <a
                                    href={explorerAccountUrl(record.wallet, network)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-accent hover:text-white hover:underline"
                                >
                                    Wallet
                                </a>
                                <a
                                    href={explorerTxUrl(record.txHash, network)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-accent hover:text-white hover:underline"
                                >
                                    Transaction {shorten(record.txHash, 8, 6)}
                                </a>
                            </div>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
