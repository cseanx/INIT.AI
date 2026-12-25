import { describe, expect, it } from 'vitest';
import { formatPopulation } from '../src/utils/decisionData';

describe('decision data formatters', () => {
    it('formats full and compact population estimates', () => {
        expect(formatPopulation(14264)).toBe('14,264');
        expect(formatPopulation(3_198_670)).toBe('3,198,670');
        expect(formatPopulation(14264, { compact: true })).toBe('14.3K');
        expect(formatPopulation(3_198_670, { compact: true })).toBe('3.2M');
        expect(formatPopulation(null)).toBe('—');
    });
});
