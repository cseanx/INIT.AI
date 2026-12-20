/** Safe, tiny text formatter for assistant answers.
 *
 *  The output is plain data rendered through React text nodes (never raw HTML),
 *  so model output cannot inject markup. Supports paragraphs, "- " bullets,
 *  **bold**, and `inline code`.
 */

export type InlineToken = {
    type: 'text' | 'bold' | 'code';
    text: string;
};

export type AnswerBlock =
    | { type: 'paragraph'; text: string }
    | { type: 'list'; items: string[] };

const BULLET_RE = /^(?:[-*•]|\d+[.)])\s+(.+)$/;
const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;

export function parseAnswerBlocks(raw: string): AnswerBlock[] {
    const blocks: AnswerBlock[] = [];
    let paragraph: string[] = [];
    let items: string[] = [];

    const flushParagraph = () => {
        if (paragraph.length > 0) {
            blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
            paragraph = [];
        }
    };
    const flushList = () => {
        if (items.length > 0) {
            blocks.push({ type: 'list', items });
            items = [];
        }
    };

    for (const rawLine of raw.replace(/\r\n?/g, '\n').split('\n')) {
        const line = rawLine.trim();
        if (!line) {
            flushParagraph();
            flushList();
            continue;
        }
        const bullet = line.match(BULLET_RE);
        if (bullet) {
            flushParagraph();
            items.push(bullet[1]);
        } else {
            flushList();
            paragraph.push(line);
        }
    }
    flushParagraph();
    flushList();
    return blocks;
}

export function parseInline(raw: string): InlineToken[] {
    const tokens: InlineToken[] = [];
    let lastIndex = 0;
    for (const match of raw.matchAll(INLINE_RE)) {
        const index = match.index ?? 0;
        if (index > lastIndex) {
            tokens.push({ type: 'text', text: raw.slice(lastIndex, index) });
        }
        const value = match[0];
        if (value.startsWith('**') && value.endsWith('**')) {
            tokens.push({ type: 'bold', text: value.slice(2, -2) });
        } else if (value.startsWith('`') && value.endsWith('`')) {
            tokens.push({ type: 'code', text: value.slice(1, -1) });
        } else {
            tokens.push({ type: 'text', text: value });
        }
        lastIndex = index + value.length;
    }
    if (lastIndex < raw.length) {
        tokens.push({ type: 'text', text: raw.slice(lastIndex) });
    }
    return tokens.length > 0 ? tokens : [{ type: 'text', text: raw }];
}
