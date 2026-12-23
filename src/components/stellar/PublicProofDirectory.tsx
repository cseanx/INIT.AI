import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import type { StellarNetwork } from '../../services/stellar/client';
import type { PublicAttestationDirectory } from '../../types/stellar';
import { adoptionStatus } from '../../utils/adoption';

function shortHex(value: string, head = 8, tail = 6): string {
    if (value.length <= head + tail + 3) return value;
    return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function formatWhen(value: string | null): string {
    if (!value) return '—';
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
 * Public confirmed-proof directory on /verify. Shows the latest confirmed
 * attestations from INIT.AI's mirror along with the Testnet adoption target;
 * every row is a shareable /verify?hash=… link that re-reads the contract.
 */
export default function PublicProofDirectory({
    network,
    contractId,
}: {
    network: StellarNetwork;
    contractId: string;
}) {
    const [directory, setDirectory] = useState<PublicAttestationDirectory | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        if (!contractId) {
            setDirectory(null);
            setLoading(false);
            setError(null);
            return;
        }
        let active = true;
        setLoading(true);
        setError(null);
        void api.stellar
            .listPublicAttestations(network, { contractId, limit: 5 })
            .then((result) => {
                if (!active) return;
                setDirectory(result);
                setLoading(false);
            })
            .catch((err: unknown) => {
                if (!active) return;
                setDirectory(null);
                setError(
                    err instanceof Error
                        ? err.message
                        : 'The public proof directory could not be loaded.',
                );
                setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [network, contractId, reload]);

    const status = directory ? adoptionStatus(directory.adoption) : null;

    return (
        <section
            className="mt-6 border-t border-white/6 pt-5"
            aria-label="Recently confirmed proofs"
            aria-busy={loading}
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2 className="flex items-center gap-[8px] text-[13.5px] font-semibold text-white">
                        <i className="fa-solid fa-list-check text-[12px] text-accent" aria-hidden="true"></i>
                        Recently confirmed proofs
                    </h2>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[#888]">
                        Public directory from INIT.AI&apos;s mirror. Open any row to re-check it
                        against the Soroban contract.
                    </p>
                </div>
                {directory ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px] text-[11.5px] font-semibold text-[#bbb]">
                        {directory.adoption.confirmedAttestations} proofs ·{' '}
                        {directory.adoption.uniqueWallets} wallets
                    </span>
                ) : null}
            </div>

            {loading ? (
                <p className="mt-4 flex items-center gap-2 text-[12px] text-[#aaa]">
                    <i className="fa-solid fa-spinner fa-spin text-accent" aria-hidden="true"></i>
                    Loading confirmed proofs…
                </p>
            ) : null}

            {!loading && error ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-[#ffb03a]">
                    <span>The public proof directory could not be loaded right now.</span>
                    <button
                        type="button"
                        onClick={() => setReload((value) => value + 1)}
                        className="cursor-pointer bg-transparent p-0 font-semibold underline decoration-current/40 underline-offset-2 hover:text-white"
                    >
                        Try again
                    </button>
                </div>
            ) : null}

            {!loading && directory && status ? (
                <>
                    <div
                        role="status"
                        className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border p-[10px_12px] text-[12px] ${
                            status.allMet
                                ? 'border-mint/25 bg-mint/[.07] text-mint'
                                : 'border-white/8 bg-white/[.03] text-[#bbb]'
                        }`}
                    >
                        <span className="flex items-center gap-2 font-semibold">
                            <i
                                className={`fa-solid ${status.allMet ? 'fa-circle-check' : 'fa-bullseye'} text-[11px]`}
                                aria-hidden="true"
                            ></i>
                            {status.label}
                        </span>
                        <span className="text-[11.5px] opacity-80">
                            Target: ≥{directory.adoption.targetAttestations} proofs across ≥
                            {directory.adoption.targetWallets} wallets
                        </span>
                    </div>

                    {directory.attestations.length === 0 ? (
                        <p className="mt-3 rounded-[12px] border border-white/8 bg-white/[.02] p-[12px_14px] text-[12.5px] text-[#999]">
                            No confirmed proofs are listed for this contract yet.
                        </p>
                    ) : (
                        <ul className="mt-3 flex flex-col gap-2">
                            {directory.attestations.map((entry) => (
                                <li key={`${entry.network}:${entry.stellarHash}`}>
                                    <Link
                                        to={entry.publicVerifyPath}
                                        className="group block rounded-[12px] border border-white/8 bg-white/[.02] p-[10px_12px] no-underline transition hover:border-accent/40 hover:bg-white/[.045] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                                    >
                                        <span className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-[12.5px] font-semibold text-white group-hover:text-accent">
                                                {entry.reportTitle || 'Untitled report'}
                                                <span className="font-normal text-[#888]">
                                                    {' '}
                                                    · report #{entry.reportId}
                                                </span>
                                            </span>
                                            <span className="font-mono text-[11px] text-[#aaa]">
                                                {shortHex(entry.stellarHash)}
                                            </span>
                                        </span>
                                        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#888]">
                                            <span>Ledger {entry.ledger ?? '—'}</span>
                                            <span>{formatWhen(entry.createdAt)}</span>
                                            <span className="font-mono">
                                                Wallet {shortHex(entry.wallet, 6, 4)}
                                            </span>
                                            {entry.prevHash ? <span>Revision linked</span> : null}
                                            {!entry.matchesCurrentContent ? (
                                                <span className="text-[#ffb03a]">
                                                    Report edited since proof
                                                </span>
                                            ) : null}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            ) : null}
        </section>
    );
}
