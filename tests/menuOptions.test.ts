import { describe, expect, it } from 'vitest';
import { filterOptions } from '../src/utils/menuOptions';

const OPTIONS = [
    { value: '', label: 'No linked report', pinned: true },
    { value: '1', label: 'Q3 Urban Heat Assessment', description: '1 Jul – 31 Jul 2026' },
    { value: '2', label: 'Canopy Loss Assessment', description: '1 Jan – 31 Dec 2025' },
    { value: '3', label: 'Peñafrancia' },
];

const values = (query: string) => filterOptions(OPTIONS, query).map((o) => o.value);

describe('filterOptions', () => {
    it('returns everything for a blank query', () => {
        expect(values('  ')).toEqual(['', '1', '2', '3']);
    });

    it('matches words in any order across label and description', () => {
        expect(values('jul heat')).toEqual(['', '1']);
        expect(values('assessment 2025')).toEqual(['', '2']);
    });

    it('ignores case and accents', () => {
        expect(values('PENAFRAN')).toEqual(['', '3']);
    });

    it('keeps pinned choices when nothing matches', () => {
        expect(values('zzz')).toEqual(['']);
    });
});
