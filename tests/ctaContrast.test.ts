import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/input.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the rule whose selector list includes `selector`. */
function rule(selector: string): string {
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (selectors.split(',').some((s) => s.trim() === selector)) return body;
    }
    return '';
}

function contrastWithWhite(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

describe('red fills behind white text', () => {
    it.each([
        '.report-cta',
        '.from-primary.to-accent.text-white',
        '.bg-accent.text-white',
        '.bg-\\[\\#ff2d55\\].text-white',
    ])('%s meets 4.5:1', (selector) => {
        const colors = rule(selector).match(/#[0-9a-f]{6}/gi) ?? [];
        expect(colors.length).toBeGreaterThan(0);
        for (const color of colors) expect(contrastWithWhite(color)).toBeGreaterThanOrEqual(4.5);
    });
});
