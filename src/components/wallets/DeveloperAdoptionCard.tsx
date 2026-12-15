import Card from '../common/Card';
import PanelHead from '../common/PanelHead';
import {
    adoptionProgress,
    adoptionRemaining,
    adoptionStatus,
} from '../../utils/adoption';
import type { AdoptionSnapshot } from '../../types/wallets';

function formatWhen(value: string | null): string {
    if (!value) return 'No confirmed Testnet attestations yet';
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

function AdoptionTile({
    label,
    value,
    target,
    met,
    hint,
}: {
    label: string;
    value: number;
    target: number;
    met: boolean;
    hint: string;
}) {
    const pct = adoptionProgress(value, target);
    const remaining = adoptionRemaining(value, target);
    return (
        <div className="rounded-[14px] border border-white/7 bg-white/[.02] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-[11.5px] uppercase tracking-[.05em] text-[#999]">
                    {label}
                </span>
                <span
                    className={`inline-flex items-center gap-1 rounded-full border px-[8px] py-[2px] text-[11px] font-semibold ${
                        met
                            ? 'border-mint/30 bg-mint/10 text-mint'
                            : 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a]'
                    }`}
                >
                    <i
                        className={`fa-solid ${met ? 'fa-circle-check' : 'fa-hourglass-half'} text-[10px]`}
                        aria-hidden="true"
                    ></i>
                    {met ? 'Target met' : `${pct}%`}
                </span>
            </div>
            <p className="mt-2 text-[24px] font-bold leading-none text-white">
                {value}
                <span className="text-[13px] font-normal text-[#888]"> / {target}</span>
            </p>
            <div
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={target}
                aria-valuenow={Math.min(Math.max(value, 0), target)}
                aria-valuetext={`${value} of ${target} — ${met ? 'target met' : hint}`}
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/8"
            >
                <div
                    className={`h-full rounded-full ${met ? 'bg-mint' : 'bg-[#ffb03a]'}`}
                    style={{ width: `${pct}%` }}
                />
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-[#888]">
                {met ? 'Target met' : `${remaining} more needed`} · {hint}
            </p>
        </div>
    );
}

/**
 * Developer-only progress card for the Instawards Week 3 adoption targets:
 * at least 3 confirmed Stellar Testnet attestations across at least 2 unique
 * signing wallets. Counts are global and ignore the transaction list filters.
 */
export default function DeveloperAdoptionCard({
    adoption,
}: {
    adoption: AdoptionSnapshot;
}) {
    const status = adoptionStatus(adoption);
    return (
        <Card>
            <PanelHead
                title="Testnet adoption snapshot"
                actions={
                    <span className="rounded-full border border-white/10 bg-white/[.04] px-[10px] py-[4px] text-[11.5px] font-semibold text-[#bbb]">
                        Developer view · global
                    </span>
                }
            />
            <p className="mb-4 max-w-[820px] text-[12.5px] leading-relaxed text-[#999]">
                Progress toward the sprint adoption targets on Stellar Testnet. Counts confirmed
                Testnet report attestations across all wallets, independent of the current scope or
                filters.
            </p>
            <div
                role="status"
                className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border p-[12px_14px] ${
                    status.allMet
                        ? 'border-mint/25 bg-mint/[.07]'
                        : 'border-white/8 bg-white/[.03]'
                }`}
            >
                <p
                    className={`flex items-center gap-2 text-[13px] font-semibold ${
                        status.allMet ? 'text-mint' : 'text-white'
                    }`}
                >
                    <i
                        className={`fa-solid ${
                            status.allMet ? 'fa-circle-check' : 'fa-bullseye'
                        } text-[12px]`}
                        aria-hidden="true"
                    ></i>
                    {status.label}
                </p>
                <span className="text-[11.5px] text-[#999]">
                    {status.allMet ? 'Ready for evidence' : 'Keep testing on Testnet'}
                </span>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <AdoptionTile
                    label="Confirmed Testnet attestations"
                    value={adoption.confirmedAttestations}
                    target={adoption.targetAttestations}
                    met={adoption.attestationsMet}
                    hint="confirmed report attestations"
                />
                <AdoptionTile
                    label="Unique signing wallets"
                    value={adoption.uniqueWallets}
                    target={adoption.targetWallets}
                    met={adoption.walletsMet}
                    hint="distinct wallet addresses on Testnet"
                />
            </div>
            <p className="mt-4 border-t border-white/6 pt-3 text-[11.5px] leading-relaxed text-[#888]">
                <i className="fa-solid fa-clock mr-[5px] text-[#999]" aria-hidden="true"></i>
                Latest confirmed Testnet attestation: {formatWhen(adoption.latestConfirmedAt)}
                {' · '}Mainnet confirmations are excluded from these targets.
            </p>
        </Card>
    );
}
