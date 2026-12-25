import { describe, expect, it } from 'vitest';
import {
    formatCanopyChange,
    formatPhp,
    formatPopulation,
} from '../src/utils/decisionData';

describe('decision data formatters', () => {
    it('formats full and compact population estimates', () => {
        expect(formatPopulation(14264)).toBe('14,264');
        expect(formatPopulation(3_198_670)).toBe('3,198,670');
        expect(formatPopulation(14264, { compact: true })).toBe('14.3K');
        expect(formatPopulation(3_198_670, { compact: true })).toBe('3.2M');
        expect(formatPopulation(null)).toBe('—');
    });

    it('formats canopy change in percentage points with typographic signs', () => {
        expect(formatCanopyChange(-3.9)).toBe('−3.9 pp');
        expect(formatCanopyChange(1.2)).toBe('+1.2 pp');
        expect(formatCanopyChange(0)).toBe('0.0 pp');
        expect(formatCanopyChange(null)).toBe('—');
    });

    it('formats PHP budgets without unnecessary centavos', () => {
        expect(formatPhp(1_250_000)).toContain('1,250,000');
        expect(formatPhp(1_250_000)).toContain('₱');
        expect(formatPhp(0)).toContain('0');
        expect(formatPhp(1234.5)).toContain('1,234.50');
        expect(formatPhp(null)).toBe('Budget not set');
    });
});
