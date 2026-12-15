/* ==========================
   TESTNET ADOPTION SNAPSHOT HELPERS
   Pure progress/label helpers for the developer-only adoption card.
========================== */

import type { AdoptionSnapshot } from '../types/wallets';

export function adoptionProgress(value: number, target: number): number {
    if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((value / target) * 100)));
}

export interface AdoptionStatus {
    /** Number of sprint targets met (0-2). */
    targetsMet: number;
    allMet: boolean;
    label: string;
}

export function adoptionStatus(
    snapshot: Pick<AdoptionSnapshot, 'attestationsMet' | 'walletsMet'>,
): AdoptionStatus {
    const targetsMet = (snapshot.attestationsMet ? 1 : 0) + (snapshot.walletsMet ? 1 : 0);
    const allMet = targetsMet === 2;
    return {
        targetsMet,
        allMet,
        label: allMet
            ? 'Both Testnet adoption targets met'
            : `${targetsMet} of 2 Testnet adoption targets met`,
    };
}

export function adoptionRemaining(value: number, target: number): number {
    if (!Number.isFinite(value) || !Number.isFinite(target)) return 0;
    return Math.max(0, target - Math.max(0, value));
}
