import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyVisualEffectsPreference } from '../src/utils/perfTier';

const dataset: Record<string, string> = {};
const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

describe('full glass gate', () => {
    beforeEach(() => {
        vi.stubGlobal('document', { documentElement: { dataset } });
        vi.stubGlobal('localStorage', storage);
        vi.stubGlobal('sessionStorage', storage);
        vi.stubGlobal('navigator', { deviceMemory: 16, hardwareConcurrency: 16 });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('is set only by an explicit Full choice', () => {
        applyVisualEffectsPreference('full');
        expect(dataset.glassFx).toBe('full');

        applyVisualEffectsPreference('auto');
        expect(dataset.perf).toBe('full');
        expect(dataset.glassFx).toBeUndefined();

        applyVisualEffectsPreference('full');
        applyVisualEffectsPreference('lite');
        expect(dataset.glassFx).toBeUndefined();
    });
});
