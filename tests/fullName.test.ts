import { describe, expect, it } from 'vitest';
import {
    FULL_NAME_RULE,
    normalizeFullName,
    validateFullName,
} from '../src/utils/fullName';

describe('full name rules', () => {
    it.each([
        ['  Maria   Santos  ', 'Maria Santos'],
        ['Juan Dela Cruz', 'Juan Dela Cruz'],
        ["Ma. Cristina O'Neil-Santos", "Ma. Cristina O'Neil-Santos"],
        ['José María', 'José María'],
        ['Ana Ñ.', 'Ana Ñ.'],
        ['A'.repeat(40), 'A'.repeat(40)],
        ['A\u0301'.repeat(20), 'A\u0301'.repeat(20)],
    ])('accepts and normalizes %j', (raw, expected) => {
        expect(validateFullName(raw)).toEqual({ value: expected, error: null });
    });

    it.each([
        ['A', 'Full name must be at least 2 characters.'],
        ['   ', 'Full name must be at least 2 characters.'],
        ['A'.repeat(41), 'Full name must be 40 characters or fewer.'],
        ['12345', FULL_NAME_RULE],
        ['Maria 2', FULL_NAME_RULE],
        ['Maria 😀', FULL_NAME_RULE],
        ['Maria\nSantos', FULL_NAME_RULE],
        ['Maria\tSantos', FULL_NAME_RULE],
        ['Maria <Santos>', FULL_NAME_RULE],
        ['...', 'Full name must include at least one letter.'],
    ])('rejects %j with a specific rule', (raw, error) => {
        expect(validateFullName(raw).error).toBe(error);
    });

    it('keeps normalization limited to ASCII spaces', () => {
        expect(FULL_NAME_RULE).toBe(
            "Use 2-40 characters: letters, spaces, and . ' - only.",
        );
        expect(normalizeFullName('  A   B  ')).toBe('A B');
        expect(normalizeFullName('A\nB')).toBe('A\nB');
    });
});
