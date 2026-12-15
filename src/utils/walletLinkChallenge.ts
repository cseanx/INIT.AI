/* ==========================
   WALLET LINK CHALLENGE COUNTDOWN
   Pure helpers for the one-time linking message expiry shown in the wallet
   link flow. Kept separate from React so the labels can be unit-tested.
========================== */

export interface ChallengeExpiry {
    remainingMs: number;
    remainingSeconds: number;
    expired: boolean;
    /** True during the final minute (or once expired). */
    urgent: boolean;
    /** Ready-to-render countdown or expired label. */
    label: string;
}

export function describeChallengeExpiry(
    expiresAt: string,
    nowMs: number = Date.now(),
): ChallengeExpiry {
    const expiryMs = new Date(expiresAt).getTime();
    if (!Number.isFinite(expiryMs)) {
        return {
            remainingMs: 0,
            remainingSeconds: 0,
            expired: true,
            urgent: true,
            label: 'Link message expired',
        };
    }
    const remainingMs = Math.max(0, expiryMs - nowMs);
    const expired = remainingMs <= 0;
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    return {
        remainingMs,
        remainingSeconds,
        expired,
        urgent: expired || remainingSeconds <= 60,
        label: expired
            ? 'Link message expired'
            : `${minutes}:${String(seconds).padStart(2, '0')} remaining`,
    };
}
