import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import Card from '../components/common/Card';
import CopyButton from '../components/common/CopyButton';
import PanelHead from '../components/common/PanelHead';
import Page from '../components/layout/Page';
import PendingAttestationsCard from '../components/wallets/PendingAttestationsCard';
import WalletLinkCard from '../components/wallets/WalletLinkCard';
import { api } from '../services/api';
import {
    explorerAccountUrl,
    explorerTxUrl,
    type StellarNetwork,
} from '../services/stellar/client';
import type {
    ProjectTransactionRecord,
    TransactionsOverview,
} from '../types/wallets';

function shortHash(value: string | null): string {
    if (!value) return '';
    return value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-8)}` : value;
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

const STATUS_STYLES: Record<string, string> = {
    confirmed: 'border-mint/30 bg-mint/10 text-mint',
    pending: 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]',
    failed: 'border-accent/30 bg-accent/10 text-accent',
};

const STATUS_LABELS: Record<string, string> = {
    confirmed: 'Confirmed',
    pending: 'Pending signature',
    failed: 'Failed',
};

const STAT_BOX = 'rounded-[16px] border border-white/8 bg-white/[.03] p-4';

function StatBox({
    label,
    value,
    tone = 'neutral',
}: {
    label: string;
    value: number | string;
    tone?: 'neutral' | 'mint' | 'amber' | 'accent';
}) {
    const color =
        tone === 'mint'
            ? 'text-mint'
            : tone === 'amber'
              ? 'text-[#ffb03a]'
              : tone === 'accent'
                ? 'text-accent'
                : 'text-white';
    return (
        <div className={STAT_BOX}>
            <span className="block text-[11.5px] uppercase tracking-[.05em] text-[#999]">{label}</span>
            <strong className={`mt-[6px] block text-[26px] font-bold leading-none ${color}`}>{value}</strong>
        </div>
    );
}

function TransactionRow({
    tx,
    showOwner,
}: {
    tx: ProjectTransactionRecord;
    showOwner: boolean;
}) {
    const network = (tx.network === 'mainnet' ? 'mainnet' : 'testnet') as StellarNetwork;
    const when = tx.confirmedAt ?? tx.createdAt;
    return (
        <tr className="border-t border-white/6 align-top">
            <td className="whitespace-nowrap py-3 pr-4 text-[12.5px] text-[#bbb]">{formatWhen(when)}</td>
            {showOwner ? (
                <td className="py-3 pr-4">
                    {tx.owner ? (
                        <>
                            <span className="block text-[12.5px] font-medium text-white">{tx.owner.name}</span>
                            <span className="block break-all text-[11.5px] text-[#999]">{tx.owner.email}</span>
                            <span className="block text-[11px] text-[#888]">{tx.owner.role}</span>
                        </>
                    ) : (
                        <span className="text-[12px] text-[#888]">Unlinked account</span>
                    )}
                </td>
            ) : null}
            <td className="py-3 pr-4">
                <span className="block font-mono text-[12px] text-[#ddd]" title={tx.wallet}>
                    {shortHash(tx.wallet)}
                </span>
                <a
                    href={explorerAccountUrl(tx.wallet, network)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-[2px] inline-flex items-center gap-1 text-[11.5px] text-accent hover:text-white hover:underline"
                >
                    Account
                    <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
                </a>
            </td>
            <td className="py-3 pr-4">
                {tx.reportId !== null ? (
                    <Link
                        to={`/report/edit?id=${tx.reportId}&mode=view`}
                        className="block max-w-[220px] truncate text-[12.5px] font-medium text-white hover:text-accent hover:underline"
                        title={tx.reportTitle ?? `Report #${tx.reportId}`}
                    >
                        {tx.reportTitle ?? `Report #${tx.reportId}`}
                    </Link>
                ) : (
                    <span className="text-[12.5px] text-[#aaa]">Report reference unavailable</span>
                )}
                <span className="block text-[11.5px] text-[#888]">
                    {tx.reportId !== null ? `Report #${tx.reportId} · ` : ''}
                    {tx.network === 'mainnet' ? 'Mainnet' : 'Testnet'} ·{' '}
                    {tx.source === 'chain_sync' ? 'Chain sync' : 'App'}
                </span>
            </td>
            <td className="py-3 pr-4">
                <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-[9px] py-[3px] text-[11.5px] font-semibold ${
                        STATUS_STYLES[tx.status] ?? 'border-white/10 bg-white/5 text-[#ccc]'
                    }`}
                >
                    {STATUS_LABELS[tx.status] ?? tx.status}
                </span>
                {tx.status === 'failed' && (tx.errorMessage || tx.errorCode) ? (
                    <span className="mt-[5px] block max-w-[200px] text-[11.5px] leading-snug text-[#aaa]">
                        {tx.errorMessage ?? tx.errorCode}
                    </span>
                ) : null}
                {tx.status === 'pending' ? (
                    <span className="mt-[5px] block text-[11.5px] text-[#999]">
                        No transaction submitted yet
                    </span>
                ) : null}
            </td>
            <td className="py-3 pr-4">
                {tx.txHash ? (
                    <>
                        <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[12px] text-[#ddd]" title={tx.txHash}>
                                {shortHash(tx.txHash)}
                            </span>
                            <CopyButton value={tx.txHash} label="Copy transaction hash" className="!h-6 !w-6" />
                        </div>
                        <a
                            href={explorerTxUrl(tx.txHash, network)}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-[2px] inline-flex items-center gap-1 text-[11.5px] text-accent hover:text-white hover:underline"
                        >
                            Stellar Expert
                            <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true"></i>
                        </a>
                    </>
                ) : (
                    <span className="text-[12px] text-[#777]">—</span>
                )}
            </td>
        </tr>
    );
}

export default function Transactions() {
    const { user } = useAuth();
    const [overview, setOverview] = useState<TransactionsOverview | null>(null);
    const [scope, setScope] = useState<'mine' | 'all' | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [syncing, setSyncing] = useState(false);
    const [syncNotice, setSyncNotice] = useState<string | null>(null);

    const load = useCallback(async (nextScope?: 'mine' | 'all') => {
        try {
            const data = await api.transactions.overview(
                nextScope ? { scope: nextScope } : undefined,
            );
            setOverview(data);
            setScope(data.scope);
            setError(null);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Could not load wallet transactions.',
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    async function handleSyncOwnWallets() {
        if (!overview || !user) return;
        setSyncing(true);
        setError(null);
        setSyncNotice(null);
        try {
            const own = overview.wallets.filter((w) => w.userId === user.id);
            if (own.length === 0) {
                setSyncNotice('No linked wallets to sync yet.');
                return;
            }
            let scanned = 0;
            let created = 0;
            for (const w of own) {
                try {
                    const res = await api.wallets.sync(w.id);
                    scanned += res.scanned;
                    created += res.created;
                } catch (err) {
                    setError(err instanceof Error ? err.message : 'Wallet sync failed.');
                }
            }
            setSyncNotice(
                `Synced ${own.length} wallet${own.length === 1 ? '' : 's'} from Stellar (${scanned} transactions scanned, ${created} new).`,
            );
            await load(scope ?? undefined);
        } finally {
            setSyncing(false);
        }
    }

    const showOwner = overview?.scope === 'all';
    const summary = overview?.summary;
    const transactions = overview?.transactions ?? [];

    return (
        <Page className="flex flex-col gap-4 sm:gap-5">
            {error ? (
                <div className="rounded-[14px] border border-accent/25 bg-accent/10 p-[12px_14px] text-[13px] text-accent">
                    {error}
                </div>
            ) : null}

            <Card>
                <PanelHead
                    title="Project transactions"
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            {overview?.canViewAll ? (
                                <div className="oc-segmented inline-flex rounded-[12px] border border-white/10 bg-white/[.03] p-[3px]">
                                    {(['all', 'mine'] as const).map((option) => (
                                        <button
                                            key={option}
                                            type="button"
                                            aria-pressed={scope === option}
                                            onClick={() => {
                                                setLoading(true);
                                                setOverview(null);
                                                setScope(option);
                                                void load(option);
                                            }}
                                            className={`cursor-pointer rounded-[9px] border-none px-[12px] py-[6px] text-[12px] font-semibold transition ${
                                                scope === option
                                                    ? 'bg-white/12 text-white'
                                                    : 'bg-transparent text-[#999] hover:text-white'
                                            }`}
                                        >
                                            {option === 'all' ? 'All users' : 'My wallets'}
                                        </button>
                                    ))}
                                </div>
                            ) : null}
                            <button
                                type="button"
                                onClick={handleSyncOwnWallets}
                                disabled={syncing || loading}
                                className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-[12px] border border-white/10 bg-white/[.04] px-3 text-[12.5px] font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
                            >
                                <i
                                    className={`fa-solid ${syncing ? 'fa-spinner fa-spin' : 'fa-rotate'}`}
                                    aria-hidden="true"
                                ></i>
                                {syncing ? 'Syncing…' : 'Sync from Stellar'}
                            </button>
                        </div>
                    }
                />
                <p className="mb-4 max-w-[820px] text-[12.5px] leading-relaxed text-[#999]">
                    Every report attestation made through INIT.AI, including declined or failed signing
                    attempts, plus proofs found on-chain for linked wallets. The Stellar network
                    remains the source of truth — open any transaction in Stellar Expert to verify it.
                </p>
                {syncNotice ? (
                    <p className="mb-4 rounded-[12px] border border-mint/25 bg-mint/10 p-[10px_12px] text-[12.5px] text-mint">
                        {syncNotice}
                    </p>
                ) : null}

                {loading || !overview || !summary ? (
                    <p className="text-[13px] text-[#888]">Loading wallet activity…</p>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
                            <StatBox label="Linked wallets" value={summary.wallets} />
                            <StatBox label="Confirmed" value={summary.confirmed} tone="mint" />
                            <StatBox label="Pending" value={summary.pending} tone="amber" />
                            <StatBox label="Failed attempts" value={summary.failed} tone="accent" />
                        </div>
                        {showOwner ? (
                            <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                                <div className="rounded-[14px] border border-white/7 bg-white/[.02] p-4">
                                    <span className="block text-[11.5px] uppercase tracking-[.05em] text-[#999]">
                                        Accounts with a linked wallet
                                    </span>
                                    <strong className="mt-[5px] block text-[18px] font-semibold text-white">
                                        {summary.usersWithWallet}
                                        <span className="text-[13px] font-normal text-[#888]">
                                            {' '}
                                            / {summary.usersTotal} accounts
                                        </span>
                                    </strong>
                                </div>
                                <div className="rounded-[14px] border border-white/7 bg-white/[.02] p-4">
                                    <span className="block text-[11.5px] uppercase tracking-[.05em] text-[#999]">
                                        Accounts with a confirmed attestation
                                    </span>
                                    <strong className="mt-[5px] block text-[18px] font-semibold text-mint">
                                        {summary.usersWithConfirmedTx}
                                        <span className="text-[13px] font-normal text-[#888]">
                                            {' '}
                                            / {summary.usersTotal} accounts
                                        </span>
                                    </strong>
                                </div>
                                <div className="rounded-[14px] border border-white/7 bg-white/[.02] p-4">
                                    <span className="block text-[11.5px] uppercase tracking-[.05em] text-[#999]">
                                        Visibility
                                    </span>
                                    <strong className="mt-[5px] block text-[13px] font-medium leading-relaxed text-[#ccc]">
                                        Developer view · all users
                                    </strong>
                                </div>
                            </div>
                        ) : null}
                    </>
                )}
            </Card>

            <PendingAttestationsCard onRecovered={() => void load(scope ?? undefined)} />

            {transactions.length > 0 ? (
                <Card>
                    <PanelHead
                        title={`${showOwner ? 'All users’ transactions' : 'My transactions'} (${transactions.length})`}
                    />
                    <div className="oc-table overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left">
                            <thead>
                                <tr className="text-[11px] uppercase tracking-[.05em] text-[#999]">
                                    <th className="pb-3 pr-4 font-semibold">When</th>
                                    {showOwner ? <th className="pb-3 pr-4 font-semibold">Account</th> : null}
                                    <th className="pb-3 pr-4 font-semibold">Wallet</th>
                                    <th className="pb-3 pr-4 font-semibold">Report</th>
                                    <th className="pb-3 pr-4 font-semibold">Status</th>
                                    <th className="pb-3 pr-4 font-semibold">Transaction</th>
                                </tr>
                            </thead>
                            <tbody>
                                {transactions.map((tx) => (
                                    <TransactionRow key={tx.id} tx={tx} showOwner={showOwner} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            ) : !loading && overview ? (
                <Card>
                    <p className="text-[13px] leading-relaxed text-[#999]">
                        No project transactions recorded yet. Attest a report with a connected Stellar
                        wallet and it will appear here — confirmed proofs and failed attempts alike.
                    </p>
                </Card>
            ) : null}

            <Card>
                <PanelHead title="Linked Stellar wallets" />
                <WalletLinkCard onChanged={() => void load(scope ?? undefined)} />
            </Card>
        </Page>
    );
}
