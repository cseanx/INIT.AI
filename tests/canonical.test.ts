import { describe, expect, it } from 'vitest';
import { canonicalize, hashReportPayload, sha256Hex } from '../src/services/stellar/canonical';
import vectors from '../shared/canonical-v1-vectors.json';

describe('initai-canonical-v1 browser parity', () => {
    it('matches the shared Python report vector', async () => {
        const payload = vectors.report.payload;
        const canonical = canonicalize(payload);
        expect(canonical).toBe(vectors.report.canonical);
        expect(await sha256Hex(canonical)).toBe(vectors.report.sha256);
        expect(await hashReportPayload(payload)).toBe(vectors.report.sha256);
    });

    it('normalizes composed and decomposed strings to one digest', async () => {
        const composed = { name: 'Muñoz, José' };
        const decomposed = { name: 'Mun\u0303oz, Jose\u0301' };
        expect(canonicalize(composed)).toBe(canonicalize(decomposed));
        expect(await sha256Hex(canonicalize(composed))).toBe(
            await sha256Hex(canonicalize(decomposed)),
        );
    });

    it('sorts keys recursively and keeps array order', () => {
        expect(canonicalize({ b: 2, a: [3, 1] })).toBe('{"a":[3,1],"b":2}');
    });
});
