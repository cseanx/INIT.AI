import { describe, expect, it } from 'vitest';
import { parseAnswerBlocks, parseInline } from '../src/utils/answerFormat';

describe('parseAnswerBlocks', () => {
    it('splits paragraphs and unordered/numbered bullet lists', () => {
        const blocks = parseAnswerBlocks(
            'Intro line.\n\n- First item\n- Second item\n\n1. Third item\n\nClosing.',
        );
        expect(blocks).toEqual([
            { type: 'paragraph', text: 'Intro line.' },
            { type: 'list', items: ['First item', 'Second item'] },
            { type: 'list', items: ['Third item'] },
            { type: 'paragraph', text: 'Closing.' },
        ]);
    });

    it('keeps plain text (including HTML) as data, never markup', () => {
        const blocks = parseAnswerBlocks('<script>alert(1)</script>');
        expect(blocks).toEqual([
            { type: 'paragraph', text: '<script>alert(1)</script>' },
        ]);
    });

    it('handles empty input', () => {
        expect(parseAnswerBlocks('')).toEqual([]);
        expect(parseAnswerBlocks('   \n\n  ')).toEqual([]);
    });
});

describe('parseInline', () => {
    it('parses bold and inline code tokens', () => {
        expect(parseInline('Use **bold** and `code` here')).toEqual([
            { type: 'text', text: 'Use ' },
            { type: 'bold', text: 'bold' },
            { type: 'text', text: ' and ' },
            { type: 'code', text: 'code' },
            { type: 'text', text: ' here' },
        ]);
    });

    it('leaves unmatched markers as plain text', () => {
        expect(parseInline('a * b ** not closed')).toEqual([
            { type: 'text', text: 'a * b ** not closed' },
        ]);
    });
});
