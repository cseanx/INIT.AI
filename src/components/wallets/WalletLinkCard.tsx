import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CopyButton from '../common/CopyButton';
import { RowsSkeleton } from '../common/Skeleton';
import { api } from '../../services/api';
import { useStellarWallet } from '../../hooks/useStellarWallet';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import {
    ALBEDO_WALLET_ID,
    getStoredWalletId,
    normalizeWalletError,
    signMessage,
} from '../../services/stellar/wallet';
import { describeChallengeExpiry } from '../../utils/walletLinkChallenge';
import type { LinkedWallet, WalletLinkChallenge } from '../../types/wallets';

const SECONDARY_BTN_CLASSES =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[12px] border border-white/12 bg-white/[.04] px-4 text-[12.5px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY_BTN_CLASSES =
    'primary-cta flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none px-[18px] py-[11px] text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0';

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
 *
 * Linking is two-step: request a message (with a visible expiry countdown),
 * then sign it in the wallet. The countdown can expire locally or be rejected
 * by the server; in both cases the message is marked expired and the user can
 * request a fresh one.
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
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busy, setBusy] = useState<'requesting' | 'signing' | 'unlink' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [challenge, setChallenge] = useState<WalletLinkChallenge | null>(null);
    const [challengeExpired, setChallengeExpired] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [confirmUnlinkId, setConfirmUnlinkId] = useState<number | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const rows = await api.wallets.list();
            setWallets(rows);
        } catch (err) {
            setLoadError(
                err instanceof Error ? err.message : 'Could not load linked wallets.',
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    // A challenge is bound to one network; switching networks cancels it.
    useEffect(() => {
        setChallenge(null);
        setChallengeExpired(false);
        setConfirmUnlinkId(null);
    }, [network]);

    // Tick the countdown while a linking message is open.
    useEffect(() => {
        if (!challenge) return;
        setNowMs(Date.now());
        const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [challenge]);

    // Move focus into an inline unlink confirmation and keep it until the user decides.
    useEffect(() => {
        if (confirmUnlinkId === null) return;
        const frame = window.requestAnimationFrame(() => {
            document.getElementById(`unlink-cancel-${confirmUnlinkId}`)?.focus();
        });
        return () => window.cancelAnimationFrame(frame);
    }, [confirmUnlinkId]);

    const connected = wallet.address;
    // Albedo cannot sign messages, so it links through a verified report instead.
    const linksOnVerify = wallet.walletId === ALBEDO_WALLET_ID;
    const alreadyLinked = connected
        ? wallets.find((w) => w.publicKey === connected && w.network === network) ?? null
        : null;
    const expiry = challenge ? describeChallengeExpiry(challenge.expiresAt, nowMs) : null;
    const challengeIsExpired =
        !!challenge && (challengeExpired || (expiry ? expiry.expired : true));

    async function handleCreateChallenge() {
        setError(null);
        setNotice(null);
        setBusy('requesting');
        try {
            let address = wallet.address;
            if (!address) {
                address = await wallet.connect();
                if (!address) {
                    setError(wallet.error);
                    return;
                }
                if (getStoredWalletId() === ALBEDO_WALLET_ID) return;
            }
            if (!wallet.enabled) {
                setError('Stellar wallet support is disabled in this deployment.');
                return;
            }
            const created = await api.wallets.createChallenge(address, network);
            setChallenge(created);
            setChallengeExpired(false);
            setNowMs(Date.now());
            setConfirmUnlinkId(null);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Could not prepare a wallet linking message.',
            );
        } finally {
            setBusy(null);
        }
    }

    async function handleSignChallenge() {
        if (!challenge) return;
        if (challengeIsExpired) {
            setChallengeExpired(true);
            setError('This linking message has expired. Request a new message to continue.');
            return;
        }
        setError(null);
        setNotice(null);
        setBusy('signing');
        try {
            let signature: string;
            try {
                signature = await signMessage(challenge.message, challenge.publicKey);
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
            setChallenge(null);
            setChallengeExpired(false);
            setNotice(
                `Wallet ${shortKey(linked.publicKey)} linked on ${config.label}. Its project transactions will now be tracked.`,
            );
            await load();
            onChanged?.();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Could not link this wallet.';
            if (/expired|already used/i.test(message)) {
                setChallengeExpired(true);
            }
            setError(message);
        } finally {
            setBusy(null);
        }
    }

    function cancelChallenge() {
        setChallenge(null);
        setChallengeExpired(false);
        setError(null);
    }

    function closeUnlinkConfirm(id: number) {
        setConfirmUnlinkId(null);
        setError(null);
        window.requestAnimationFrame(() => {
            document.getElementById(`unlink-button-${id}`)?.focus();
        });
    }

    async function handleUnlink(id: number) {
        setError(null);
        setNotice(null);
        setBusy('unlink');
        try {
            await api.wallets.unlink(id);
            setConfirmUnlinkId(null);
            setNotice('Wallet unlinked. Its recorded transactions and on-chain proofs are kept.');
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/6 py-4">
                <div className="min-w-0 flex-1">
                    <span className="mb-[4px] block text-[12px] uppercase tracking-[.05em] text-[#999]">
                        {connected ? 'Connected wallet' : 'Wallet status'} · {config.label}
                    </span>
                    {connected ? (
                        <div className="flex flex-wrap items-center gap-2">
                            <strong className="break-all font-mono text-[13px] font-medium text-white">
                                {connected}
                            </strong>
                            <CopyButton
                                value={connected}
                                label="Copy connected wallet address"
                            />
                            {!alreadyLinked && !linksOnVerify ? (
                                <span className="rounded-full border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-[9px] py-[2px] text-[12px] font-semibold text-[#ffb03a]">
                                    Not linked yet
                                </span>
                            ) : null}
                        </div>
                    ) : (
                        <span className="block text-[13px] text-[#aaa]">
                            No wallet connected yet. Use the button to connect and link it.
                        </span>
                    )}
                    {linksOnVerify && !alreadyLinked ? (
                        <span className="mt-1.5 block text-[12px] leading-relaxed text-[#aaa]">
                            This wallet links to your account the first time you verify a report.
                        </span>
                    ) : !alreadyLinked && !challenge ? (
                        <span className="mt-1.5 block text-[12px] leading-relaxed text-[#888]">
                            Linking proves wallet ownership with a signed message — no
                            transaction, no funds move, no network fee.
                        </span>
                    ) : null}
                </div>
                {connected && alreadyLinked ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-mint/30 bg-mint/10 px-[11px] py-[5px] text-[12px] font-semibold text-mint">
                        <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
                        Linked
                    </span>
                ) : challenge || linksOnVerify ? null : (
                    <button
                        type="button"
                        onClick={() => void handleCreateChallenge()}
                        disabled={busy !== null || wallet.connecting || !wallet.enabled}
                        className={PRIMARY_BTN_CLASSES}
                    >
                        <i
                            className={`fa-solid ${
                                busy === 'requesting'
                                    ? 'fa-spinner fa-spin'
                                    : 'fa-link'
                            }`}
                            aria-hidden="true"
                        ></i>
                        {busy === 'requesting' ? 'Preparing message…' : 'Link wallet to account'}
                    </button>
                )}
            </div>

            {challenge && expiry ? (
                <section
                    aria-label="Wallet linking message to sign"
                    className={`border-y py-4 ${
                        challengeIsExpired ? 'border-[#ffb03a]/35' : 'border-white/8'
                    }`}
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-white">
                                Confirm wallet ownership
                            </p>
                            <p className="mt-1 max-w-[640px] text-[12px] leading-relaxed text-[#aaa]">
                                Sign this one-time message to prove you control{' '}
                                <span className="font-mono text-[#ddd]">
                                    {shortKey(challenge.publicKey)}
                                </span>{' '}
                                on Stellar {config.label}. This is{' '}
                                <strong className="font-semibold text-white">not a transaction</strong> —
                                no funds move and no network fee is charged.
                            </p>
                        </div>
                        <span
                            role="timer"
                            title={`Expires ${formatDate(challenge.expiresAt)}`}
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-[10px] py-[4px] text-[12px] font-semibold ${
                                challengeIsExpired || expiry.urgent
                                    ? 'border-[#ffb03a]/35 bg-[#ffb03a]/10 text-[#ffb03a]'
                                    : 'border-white/12 bg-white/[.04] text-[#ccc]'
                            }`}
                        >
                            <i
                                className={`fa-solid ${
                                    challengeIsExpired ? 'fa-triangle-exclamation' : 'fa-clock'
                                } text-[11px]`}
                                aria-hidden="true"
                            ></i>
                            {challengeIsExpired ? 'Link message expired' : expiry.label}
                        </span>
                    </div>

                    <div className="mt-3">
                        <span className="block text-[12px] font-medium uppercase tracking-[.06em] text-[#999]">
                            Message to sign
                        </span>
                        <pre className="mt-1 max-h-[170px] overflow-auto whitespace-pre-wrap break-words rounded-[12px] border border-white/8 bg-black/25 p-[10px_12px] font-mono text-[12px] leading-relaxed text-[#ccc]">
                            {challenge.message}
                        </pre>
                    </div>

                    {challengeIsExpired ? (
                        <p className="mt-3 flex items-start gap-[7px] rounded-[10px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 p-[9px_11px] text-[12px] leading-relaxed text-[#ffb03a]">
                            <i
                                className="fa-solid fa-circle-info mt-[2px] text-[11px]"
                                aria-hidden="true"
                            ></i>
                            <span>
                                This linking message has expired and can no longer be used. Request a
                                new message to continue.
                            </span>
                        </p>
                    ) : (
                        <p className="mt-2 flex items-start gap-[7px] text-[12px] leading-relaxed text-[#888]">
                            <i
                                className="fa-solid fa-shield-halved mt-[2px] text-accent"
                                aria-hidden="true"
                            ></i>
                            <span>
                                Signing only proves wallet ownership. It does not authorize an
                                attestation.
                            </span>
                        </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        {challengeIsExpired ? (
                            <button
                                type="button"
                                onClick={() => void handleCreateChallenge()}
                                disabled={busy !== null}
                                className={PRIMARY_BTN_CLASSES}
                            >
                                <i
                                    className={`fa-solid ${
                                        busy === 'requesting' ? 'fa-spinner fa-spin' : 'fa-rotate-right'
                                    } text-[12px]`}
                                    aria-hidden="true"
                                ></i>
                                {busy === 'requesting' ? 'Preparing message…' : 'Request new message'}
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => void handleSignChallenge()}
                                disabled={busy !== null}
                                className={PRIMARY_BTN_CLASSES}
                            >
                                <i
                                    className={`fa-solid ${
                                        busy === 'signing' ? 'fa-spinner fa-spin' : 'fa-pen-nib'
                                    } text-[12px]`}
                                    aria-hidden="true"
                                ></i>
                                {busy === 'signing' ? 'Waiting for signature…' : 'Sign message in wallet'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={cancelChallenge}
                            disabled={busy !== null}
                            className={SECONDARY_BTN_CLASSES}
                        >
                            Cancel
                        </button>
                    </div>
                </section>
            ) : null}

            {error ? (
                <p
                    role="alert"
                    className="rounded-[12px] border border-accent/25 bg-accent/10 p-[10px_12px] text-[12.5px] leading-relaxed text-accent"
                >
                    {error}
                </p>
            ) : null}
            {notice ? (
                <p
                    role="status"
                    className="rounded-[12px] border border-mint/25 bg-mint/10 p-[10px_12px] text-[12.5px] leading-relaxed text-mint"
                >
                    {notice}
                </p>
            ) : null}

            {loading ? (
                <RowsSkeleton label="Loading linked wallets" rows={2} media={false} />
            ) : loadError ? (
                <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 border-y border-accent/25 py-3 text-[12.5px] leading-relaxed text-accent"
                >
                    <span className="min-w-0 flex-1">
                        {loadError} We couldn&apos;t check your linked wallets.
                    </span>
                    <button
                        type="button"
                        onClick={() => void load()}
                        className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-[12px] border border-white/12 bg-white/[.04] px-4 text-[12.5px] font-semibold text-white transition hover:bg-white/10"
                    >
                        Retry
                    </button>
                </div>
            ) : wallets.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-[#888]">
                    No linked wallets yet. A wallet links automatically the first time you
                    verify a report with it.
                </p>
            ) : (
                <ul className="flex flex-col divide-y divide-white/6 border-t border-white/6">
                    {wallets.map((w) => {
                        const confirming = confirmUnlinkId === w.id;
                        return (
                            <li
                                key={w.id}
                                className="flex flex-wrap items-start justify-between gap-3 py-3"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="break-all font-mono text-[12.5px] text-white">
                                            {w.publicKey}
                                        </span>
                                        <CopyButton
                                            value={w.publicKey}
                                            label={`Copy wallet address ${shortKey(w.publicKey)}`}
                                        />
                                        {connected === w.publicKey && network === w.network ? (
                                            <span className="rounded-full border border-mint/25 bg-mint/10 px-[8px] py-[2px] text-[12px] font-semibold text-mint">
                                                Connected
                                            </span>
                                        ) : null}
                                    </div>
                                    <span className="mt-[3px] block text-[12px] text-[#999]">
                                        {w.network === 'mainnet' ? 'Mainnet' : 'Testnet'} · linked via{' '}
                                        {w.verifiedVia === 'signature'
                                            ? 'signed message'
                                            : 'verified report'}{' '}
                                        · {formatDate(w.linkedAt)}
                                        {w.lastSyncedAt
                                            ? ` · synced ${formatDate(w.lastSyncedAt)}`
                                            : ''}
                                    </span>
                                    {confirming ? (
                                        <p
                                            role="status"
                                            className="mt-[6px] text-[12px] leading-relaxed text-[#ffb03a]"
                                        >
                                            Unlinking removes this wallet from your account. Its
                                            recorded transactions and on-chain proofs are kept, and
                                            you can link it again later.
                                        </p>
                                    ) : null}
                                </div>
                                {confirming ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => void handleUnlink(w.id)}
                                            disabled={busy !== null}
                                            className="primary-cta flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[12px] border-none px-4 text-[12px] font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <i
                                                className={`fa-solid ${
                                                    busy === 'unlink'
                                                        ? 'fa-spinner fa-spin'
                                                        : 'fa-link-slash'
                                                } text-[12px]`}
                                                aria-hidden="true"
                                            ></i>
                                            {busy === 'unlink' ? 'Unlinking…' : 'Confirm unlink'}
                                        </button>
                                        <button
                                            type="button"
                                            id={`unlink-cancel-${w.id}`}
                                            onClick={() => closeUnlinkConfirm(w.id)}
                                            disabled={busy !== null}
                                            className="inline-flex min-h-11 cursor-pointer items-center rounded-[12px] border border-white/12 bg-white/[.04] px-4 text-[12px] font-semibold text-white transition hover:bg-white/10 disabled:opacity-50"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        id={`unlink-button-${w.id}`}
                                        onClick={() => {
                                            setConfirmUnlinkId(w.id);
                                            setError(null);
                                            setNotice(null);
                                        }}
                                        disabled={busy !== null}
                                        className="inline-flex min-h-11 cursor-pointer items-center rounded-[12px] border border-white/10 bg-white/[.03] px-4 text-[12px] font-medium text-[#ccc] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                                    >
                                        Unlink
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {showHistoryLink ? (
                <Link
                    to="/transactions"
                    className="inline-flex min-h-11 w-fit items-center gap-2 text-[12.5px] font-semibold text-[#ccc] hover:text-white hover:underline"
                >
                    View transaction history
                    <i className="fa-solid fa-arrow-right text-[12px] text-accent" aria-hidden="true"></i>
                </Link>
            ) : null}
        </div>
    );
}
