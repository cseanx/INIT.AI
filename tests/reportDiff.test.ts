import { describe, expect, it } from 'vitest';
import {
    diffCanonicalPayloads,
    fieldLabel,
    formatFieldValue,
    snapshotFromRecord,
} from '../src/services/stellar/proof';

const previous = JSON.stringify({
    areas: ['Barangay A'],
    avgSurfaceTemp: 36,
    datasets: ['Surface Temp'],
    recommendations: 'Plant more trees.',
    title: 'Q3 Urban Heat Island Summary',
});

describe('snapshotFromRecord', () => {
    it('reads snake_case and camelCase snapshot keys', () => {
        expect(
            snapshotFromRecord({ meta: { canonical_payload: '{"a":1}' } }),
        ).toBe('{"a":1}');
        expect(snapshotFromRecord({ meta: { canonicalPayload: '{"b":2}' } })).toBe(
            '{"b":2}',
        );
    });

    it('returns null when a legacy record has no snapshot', () => {
        expect(snapshotFromRecord({ meta: null })).toBeNull();
        expect(snapshotFromRecord({ meta: { source: 'web' } })).toBeNull();
        expect(snapshotFromRecord({ meta: { canonical_payload: '' } })).toBeNull();
        expect(snapshotFromRecord(null)).toBeNull();
    });
});

describe('diffCanonicalPayloads', () => {
    it('lists changed fields with labels and readable before/after values', () => {
        const current = JSON.stringify({
            areas: ['Barangay A', 'Barangay B'],
            avgSurfaceTemp: 37,
            datasets: ['Surface Temp'],
            recommendations: 'Plant more trees and add shade.',
            title: 'Q3 Urban Heat Island Summary',
        });
        const diff = diffCanonicalPayloads(previous, current);
        expect(diff.available).toBe(true);
        if (!diff.available) return;

        expect(diff.changes.map((change) => change.field)).toEqual([
            'areas',
            'avgSurfaceTemp',
            'recommendations',
        ]);
        expect(diff.changes[0]).toMatchObject({
            label: 'Areas',
            beforeText: 'Barangay A',
            afterText: 'Barangay A, Barangay B',
        });
        expect(diff.changes[1]).toMatchObject({
            label: 'Average surface temperature',
            beforeText: '36',
            afterText: '37',
        });
        expect(diff.changes[2].label).toBe('Recommendations');
    });

    it('reports added and removed fields and treats integral floats as unchanged', () => {
        const diff = diffCanonicalPayloads(
            JSON.stringify({ a: 1, removed: 'old' }),
            JSON.stringify({ a: 1.0, added: 'new' }),
        );
        expect(diff.available).toBe(true);
        if (!diff.available) return;
        expect(diff.changes.map((change) => change.field)).toEqual(['added', 'removed']);
        expect(diff.changes[1]).toMatchObject({ beforeText: 'old', afterText: '—' });
    });

    it('returns no changes when canonical content matches', () => {
        const diff = diffCanonicalPayloads(previous, previous);
        expect(diff).toEqual({ available: true, changes: [] });
    });

    it('degrades gracefully when snapshots are missing or malformed', () => {
        expect(diffCanonicalPayloads(null, previous)).toEqual({
            available: false,
            reason: 'missing-snapshot',
        });
        expect(diffCanonicalPayloads(previous, undefined)).toEqual({
            available: false,
            reason: 'missing-snapshot',
        });
        expect(diffCanonicalPayloads('not json', previous)).toEqual({
            available: false,
            reason: 'invalid-snapshot',
        });
        expect(diffCanonicalPayloads('[]', previous)).toEqual({
            available: false,
            reason: 'invalid-snapshot',
        });
    });
});

describe('field labels and formatting', () => {
    it('humanizes unknown camelCase fields', () => {
        expect(fieldLabel('customFieldName')).toBe('Custom Field Name');
        expect(fieldLabel('peakTemp')).toBe('Peak surface temperature');
    });

    it('formats empty and complex values', () => {
        expect(formatFieldValue(null)).toBe('—');
        expect(formatFieldValue('')).toBe('(empty)');
        expect(formatFieldValue([])).toBe('None');
        expect(formatFieldValue(['A', 'B'])).toBe('A, B');
        expect(formatFieldValue({ b: 2, a: 1 })).toBe('{"a":1,"b":2}');
        expect(formatFieldValue(false)).toBe('false');
    });
});
