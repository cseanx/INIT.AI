import { describe, expect, it } from 'vitest';
import { describeChallengeExpiry } from '../src/utils/walletLinkChallenge';

const NOW = new Date('2026-12-15T10:00:00.000Z').getTime();

describe('describeChallengeExpiry', () => {
    it('formats a normal countdown as m:ss remaining', () => {
        const expiry = describeChallengeExpiry('2026-12-15T10:09:59.000Z', NOW);
        expect(expiry.expired).toBe(false);
        expect(expiry.urgent).toBe(false);
        expect(expiry.remainingSeconds).toBe(599);
        expect(expiry.label).toBe('9:59 remaining');
    });

    it('marks the final minute as urgent', () => {
        const justOver = describeChallengeExpiry('2026-12-15T10:01:01.000Z', NOW);
        const finalMinute = describeChallengeExpiry('2026-12-15T10:01:00.000Z', NOW);
        const finalSeconds = describeChallengeExpiry('2026-12-15T10:00:05.000Z', NOW);
        expect(justOver.urgent).toBe(false);
        expect(finalMinute.urgent).toBe(true);
        expect(finalMinute.label).toBe('1:00 remaining');
        expect(finalSeconds.urgent).toBe(true);
        expect(finalSeconds.label).toBe('0:05 remaining');
    });

    it('treats the exact expiry moment and past dates as expired', () => {
        const exact = describeChallengeExpiry('2026-12-15T10:00:00.000Z', NOW);
        const past = describeChallengeExpiry('2026-12-15T09:59:59.000Z', NOW);
        for (const expiry of [exact, past]) {
            expect(expiry.expired).toBe(true);
            expect(expiry.urgent).toBe(true);
            expect(expiry.remainingMs).toBe(0);
            expect(expiry.remainingSeconds).toBe(0);
            expect(expiry.label).toBe('Link message expired');
        }
    });

    it('treats an invalid expiry timestamp as expired', () => {
        const expiry = describeChallengeExpiry('not-a-date', NOW);
        expect(expiry.expired).toBe(true);
        expect(expiry.label).toBe('Link message expired');
    });
});
