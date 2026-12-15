import { describe, expect, it } from 'vitest';
import {
    adoptionProgress,
    adoptionRemaining,
    adoptionStatus,
} from '../src/utils/adoption';

describe('adoption snapshot helpers', () => {
    it('clamps progress percentages to 0-100', () => {
        expect(adoptionProgress(2, 3)).toBe(67);
        expect(adoptionProgress(3, 3)).toBe(100);
        expect(adoptionProgress(5, 3)).toBe(100);
        expect(adoptionProgress(-1, 3)).toBe(0);
        expect(adoptionProgress(1, 0)).toBe(0);
        expect(adoptionProgress(Number.NaN, 3)).toBe(0);
    });

    it('computes remaining counts without going negative', () => {
        expect(adoptionRemaining(2, 3)).toBe(1);
        expect(adoptionRemaining(4, 3)).toBe(0);
        expect(adoptionRemaining(1, 2)).toBe(1);
    });

    it('labels partial and complete adoption status', () => {
        expect(adoptionStatus({ attestationsMet: false, walletsMet: false })).toEqual({
            targetsMet: 0,
            allMet: false,
            label: '0 of 2 Testnet adoption targets met',
        });
        expect(adoptionStatus({ attestationsMet: false, walletsMet: true })).toMatchObject({
            targetsMet: 1,
            allMet: false,
            label: '1 of 2 Testnet adoption targets met',
        });
        expect(adoptionStatus({ attestationsMet: true, walletsMet: true })).toEqual({
            targetsMet: 2,
            allMet: true,
            label: 'Both Testnet adoption targets met',
        });
    });
});
