import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useStellarWallet } from '../../hooks/useStellarWallet';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import { normalizeWalletError, signMessage } from '../../services/stellar/wallet';
import type { LinkedWallet } from '../../types/wallets';

function shortKey(key: string): string {
    return key.length > 14 ? `${key.slice(0, 6)}…${key.slice(-6)}` : key;
}

function formatDate(value: string | null): string {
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
 * Wallet ownership card: links the connected Stellar wallet to the signed-in
 * account by signing a one-time message, and lists / unlinks linked wallets.
 * Wallets are also linked automatically on the first confirmed attestation.
 */
export default function WalletLinkCard({
    onChanged,
    showHistoryLink = false,
}: {
    onChanged?: () => void;
    showHistoryLink?: boolean;
}) {
    const wallet = useStellarWallet();
    const { network, config } = useStellarNetwork();
    const [wallets, setWallets] = useState<LinkedWallet[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<'link' | 'unlink' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const rows = await api.wallets.list();
            setWallets(rows);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load linked wallets.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const connected = wallet.address;
    const alreadyLinked = connected
        ? wallets.find((w) => w.publicKey === connected && w.network === network) ?? null
        : null;

    async function handleLink() {
        setError(null);
        setNotice(null);
        setBusy('link');
        try {
            let address = wallet.address;
            if (!address) {
                address = await wallet.connect();
                if (!address) {
                    setError(wallet.error ?? 'Could not connect to your wallet.');
                    return;
                }
            }
            if (!wallet.enabled) {
                setError('Stellar wallet support is disabled in this deployment.');
                return;
            }
            const challenge = await api.wallets.createChallenge(address, network);
            let signature: string;
            try {
                signature = await signMessage(challenge.message, address);
            } catch (err) {
                throw normalizeWalletError(err);
            }
            const linked = await api.wallets.link(challenge.challengeId, signature);
            // Best-effort backfill of any existing attestations by this wallet.
            try {
                await api.wallets.sync(linked.id);
            } catch {
                /* history can be synced later from the Transactions page */
            }
            setNotice(
                `Wallet ${shortKey(linked.publicKey)} linked on ${config.label}. Its project transactions will now be tracked.`,
            );
            await load();
            onChanged?.();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not link this wallet.');
        } finally {
            setBusy(null);
        }
    }

    async function handleUnlink(id: number) {
        setError(null);
        setNotice(null);
        setBusy('unlink');
        try {
            await api.wallets.unlink(id);
            setNotice('Wallet unlinked. Its recorded transactions are kept.');
            await load();
            onChanged?.();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not unlink this wallet.');
        } finally {
            setBusy(null);
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-white/8 bg-white/[.03] p-4">
                <div className="min-w-0">
                    <span className="mb-[4px] block text-[11.5px] uppercase tracking-[.05em] text-[#999]">
                        Connected wallet · {config.label}
                    </span>
                    {connected ? (
                        <strong className="block break-all font-mono text-[13px] font-medium text-white">
                            {connected}
                        </strong>
                    ) : (
                        <span className="block text-[13px] text-[#aaa]">
                            No wallet connected yet. Connect and sign a one-time message to link it.
                        </span>
                    )}
                </div>
                {connected && alreadyLinked ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-mint/30 bg-mint/10 px-[11px] py-[5px] text-[12px] font-semibold text-mint">
                        <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
                        Linked
                    </span>
                ) : (
                    <button
                        type="button"
                        onClick={handleLink}
                        disabled={busy !== null || wallet.connecting || !wallet.enabled}
                        className="flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-[14px] border-none bg-gradient-to-r from-primary to-accent p-[10px_18px] text-[13px] font-semibold text-white transition duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <i
                            className={`fa-solid ${busy === 'link' ? 'fa-spinner fa-spin' : connected ? 'fa-link' : 'fa-wallet'}`}
                            aria-hidden="true"
                        ></i>
                        {busy === 'link'
                            ? 'Waiting for signature…'
                            : connected
                              ? 'Link this wallet'
                              : 'Connect & link wallet'}
                    </button>
                )}
            </div>

            {error ? (
                <p className="rounded-[12px] border border-accent/25 bg-accent/10 p-[10px_12px] text-[12.5px] leading-relaxed text-accent">
                    {error}
                </p>
            ) : null}
            {notice ? (
                <p className="rounded-[12px] border border-mint/25 bg-mint/10 p-[10px_12px] text-[12.5px] leading-relaxed text-mint">
                    {notice}
                </p>
            ) : null}

            {loading ? (
                <p className="text-[12.5px] text-[#888]">Loading linked wallets…</p>
            ) : wallets.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-[#888]">
                    No linked wallets yet. A wallet is linked automatically the first time you
                    attest a report with it, or manually above by signing a message.
                </p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {wallets.map((w) => (
                        <li
                            key={w.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-white/7 bg-white/[.02] p-[12px_14px]"
                        >
                            <div className="min-w-0">
                                <span className="block font-mono text-[12.5px] text-white" title={w.publicKey}>
                                    {shortKey(w.publicKey)}
                                </span>
                                <span className="mt-[3px] block text-[11.5px] text-[#999]">
                                    {w.network === 'mainnet' ? 'Mainnet' : 'Testnet'} · linked via{' '}
                                    {w.verifiedVia === 'signature' ? 'signed message' : 'report attestation'} ·{' '}
                                    {formatDate(w.linkedAt)}
                                    {w.lastSyncedAt ? ` · synced ${formatDate(w.lastSyncedAt)}` : ''}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => handleUnlink(w.id)}
                                disabled={busy !== null}
                                className="min-h-[34px] cursor-pointer rounded-[11px] border border-white/10 bg-white/[.03] px-3 text-[12px] font-medium text-[#ccc] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                            >
                                Unlink
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {showHistoryLink ? (
                <Link
                    to="/transactions"
                    className="inline-flex w-fit items-center gap-2 text-[12.5px] font-semibold text-accent hover:text-white hover:underline"
                >
                    View transaction history
                    <i className="fa-solid fa-arrow-right text-[11px]" aria-hidden="true"></i>
                </Link>
            ) : null}
        </div>
    );
}
