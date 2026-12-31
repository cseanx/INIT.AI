import { describe, expect, it } from 'vitest';
import {
    DEFAULT_PREFERENCES,
    normalizePreferences,
} from '../src/preferences/PreferencesContext';
import { landingPath } from '../src/utils/landing';
import {
    REQUIRED_SECTIONS,
    newDraft,
    withRequiredSections,
} from '../src/reports/reportService';

describe('normalizePreferences', () => {
    it('fills new workspace defaults for older stored payloads', () => {
        const prefs = normalizePreferences({ theme: 'dark', sidebar_collapsed: true });
        expect(prefs.theme).toBe('dark');
        expect(prefs.sidebar_collapsed).toBe(true);
        expect(prefs.default_landing).toBe(DEFAULT_PREFERENCES.default_landing);
        expect(prefs.visual_effects).toBe('auto');
        expect(prefs.reduce_motion).toBe(false);
        expect(prefs.heatmap_layer).toBe('surface');
        expect(prefs.heatmap_cadence).toBe('daily');
        expect(prefs.report_type).toBe('Heat Assessment');
        expect(prefs.report_datasets).toEqual(['lst', 'hotspots']);
        expect(prefs.report_sections).toEqual(DEFAULT_PREFERENCES.report_sections);
    });

    it('drops invalid and duplicate option values', () => {
        const prefs = normalizePreferences({
            default_landing: 'somewhere-else' as never,
            visual_effects: 'ultra' as never,
            heatmap_layer: 'lst-pass',
            report_datasets: ['canopy', 'canopy', 'bogus'] as never,
            report_sections: [] as never,
        });
        expect(prefs.default_landing).toBe('dashboard');
        expect(prefs.visual_effects).toBe('auto');
        expect(prefs.heatmap_layer).toBe('lst-pass');
        expect(prefs.report_datasets).toEqual(['canopy']);
        expect(prefs.report_sections).toEqual(DEFAULT_PREFERENCES.report_sections);
    });
});

describe('landingPath', () => {
    it('maps saved landing views to workspace routes', () => {
        expect(landingPath('heatmap')).toBe('/heatmap');
        expect(landingPath('reports')).toBe('/reports');
        expect(landingPath('unknown')).toBe('/dashboard');
    });
});

describe('report evidence sections', () => {
    it('always includes methodology and sources', () => {
        expect(withRequiredSections(['summary'])).toEqual(
            expect.arrayContaining([...REQUIRED_SECTIONS, 'summary']),
        );
        expect(withRequiredSections(['summary', 'summary' as never])).toHaveLength(3);
    });

    it('keeps the default draft neutral', () => {
        const draft = newDraft();
        expect(draft.type).toBe('Heat Assessment');
        expect(draft.datasets).toEqual(['lst', 'hotspots']);
        expect(draft.sections).toEqual(expect.arrayContaining(REQUIRED_SECTIONS));
    });
});
