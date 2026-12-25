import { describe, expect, it } from 'vitest';
import {
    activeMentionsFromDraft,
    filterMentionOptions,
    findMentionTrigger,
    insertMentionToken,
} from '../src/utils/climateMentions';
import type { ClimateMentionOptions } from '../src/types/climate';

const OPTIONS: ClimateMentionOptions = {
    city: 'Quezon City',
    barangays: [
        { psgc: '1381300054', name: 'Santo Domingo' },
        { psgc: '1381300011', name: 'Lourdes' },
        { psgc: '1381300150', name: 'Parañaque Heights' },
        { psgc: '1381300200', name: 'San Isidro Labrador' },
    ],
    reports: [
        {
            id: 18,
            title: 'Q3 Urban Heat Island Summary',
            type: 'Quarterly Summary',
            periodStart: '2026-07-01',
            periodEnd: '2026-07-31',
        },
        {
            id: 19,
            title: 'QC Heat Briefing',
            type: 'Heat Assessment',
            periodStart: '2026-12-03',
            periodEnd: '2026-12-10',
        },
    ],
};

describe('findMentionTrigger', () => {
    it('detects @ at the start, after whitespace, and after an opening paren', () => {
        expect(findMentionTrigger('@', 1)).toEqual({
            start: 0,
            end: 1,
            query: '',
        });
        expect(findMentionTrigger('Compare @Santo', 14)).toEqual({
            start: 8,
            end: 14,
            query: 'Santo',
        });
        expect(findMentionTrigger('(@Lourdes', 9)).toEqual({
            start: 1,
            end: 9,
            query: 'Lourdes',
        });
    });

    it('ignores email-like text, completed mentions, and stale caret positions', () => {
        expect(findMentionTrigger('analyst@init.ai', 15)).toBeNull();
        expect(findMentionTrigger('@Santo Domingo ', 15)).toBeNull();
        expect(findMentionTrigger('@Santo Domingo', 7)).toBeNull();
    });
});

describe('insertMentionToken', () => {
    it('replaces the trigger and places the caret after the inserted mention', () => {
        const trigger = findMentionTrigger('Why is @San hot?', 11);
        expect(trigger).not.toBeNull();
        const result = insertMentionToken(
            'Why is @San hot?',
            trigger!,
            'Santo Domingo',
        );
        expect(result.text).toBe('Why is @Santo Domingo hot?');
        expect(result.token).toBe('@Santo Domingo');
        expect(result.text.slice(result.caret - 1, result.caret)).toBe(' ');
    });

    it('does not double the space when text already follows the trigger', () => {
        const text = 'Tell me about @Santo now';
        const trigger = findMentionTrigger(text, 20);
        const result = insertMentionToken(text, trigger!, 'Santo Domingo');
        expect(result.text).toBe('Tell me about @Santo Domingo now');
        expect(result.text.slice(result.caret - 1, result.caret)).toBe(' ');
    });
});

describe('activeMentionsFromDraft', () => {
    it('sends only mentions still present in the draft and removes duplicates', () => {
        const selected = [
            {
                kind: 'barangay' as const,
                id: '1381300054',
                label: 'Santo Domingo',
                token: '@Santo Domingo',
            },
            {
                kind: 'report' as const,
                id: '18',
                label: 'Q3 Urban Heat Island Summary',
                token: '@Q3 Urban Heat Island Summary',
            },
            {
                kind: 'barangay' as const,
                id: '1381300011',
                label: 'Lourdes',
                token: '@Lourdes',
            },
        ];
        const mentions = activeMentionsFromDraft(
            selected,
            'Compare @Santo Domingo with @Q3 Urban Heat Island Summary',
        );
        expect(mentions).toEqual([
            { kind: 'barangay', id: '1381300054' },
            { kind: 'report', id: '18' },
        ]);
        expect(
            activeMentionsFromDraft(
                [
                    ...selected,
                    {
                        kind: 'barangay',
                        id: '1381300054',
                        label: 'Santo Domingo',
                        token: '@Santo Domingo',
                    },
                ],
                '@Santo Domingo',
            ),
        ).toEqual([{ kind: 'barangay', id: '1381300054' }]);
    });
});

describe('filterMentionOptions', () => {
    it('shows top-ranked barangays and recent reports when the query is empty', () => {
        const options = filterMentionOptions(OPTIONS, '');
        expect(options.slice(0, 4).map((item) => item.label)).toEqual([
            'Santo Domingo',
            'Lourdes',
            'Parañaque Heights',
            'San Isidro Labrador',
        ]);
        expect(options.map((item) => item.group)).toEqual([
            'Barangays',
            'Barangays',
            'Barangays',
            'Barangays',
            'Stored reports',
            'Stored reports',
        ]);
        expect(options.at(-1)?.detail).toContain('Report #19');
        expect(options.at(-1)?.detail).toContain('3–10 Dec 2026');
    });

    it('is diacritic-insensitive and searches by PSGC, report id, and type', () => {
        expect(filterMentionOptions(OPTIONS, 'paranaque')[0].label).toBe(
            'Parañaque Heights',
        );
        expect(
            filterMentionOptions(OPTIONS, '1381300011').map((item) => item.label),
        ).toEqual(['Lourdes']);
        expect(
            filterMentionOptions(OPTIONS, '#18').map((item) => item.label),
        ).toEqual(['Q3 Urban Heat Island Summary']);
        expect(
            filterMentionOptions(OPTIONS, 'heat assessment').map((item) => item.label),
        ).toEqual(['QC Heat Briefing']);
    });

    it('returns no options when there is no mention source', () => {
        expect(filterMentionOptions(null, 'Santo')).toEqual([]);
    });
});
