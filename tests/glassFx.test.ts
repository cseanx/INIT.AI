import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES } from '../src/preferences/PreferencesContext';
import { applyVisualEffectsPreference, VISUAL_EFFECTS_OPTIONS } from '../src/utils/perfTier';

const dataset: Record<string, string> = {};
const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

describe('visual effects options', () => {
    it('names the three looks and keeps the stored values', () => {
        expect(VISUAL_EFFECTS_OPTIONS.map((o) => [o.value, o.label])).toEqual([
            ['full', 'Glass'],
            ['auto', 'Frosted Acrylic'],
            ['lite', 'Frosted Acrylic Lite'],
        ]);
    });

    it('defaults to Frosted Acrylic', () => {
        const chosen = VISUAL_EFFECTS_OPTIONS.find((o) => o.value === DEFAULT_PREFERENCES.visual_effects);
        expect(chosen?.label).toBe('Frosted Acrylic');
    });
});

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
