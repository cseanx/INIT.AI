import { describe, expect, it } from 'vitest';
import {
    buildRevisionTimeline,
    confirmedChronological,
    crossCheckProof,
    summarizeProof,
} from '../src/services/stellar/proof';
import type { ChainAttestation, ReportAttestationRecord } from '../src/types/stellar';

function record(
    id: number,
    hash: string,
    prevHash: string | null,
    createdAt: string,
    overrides: Partial<ReportAttestationRecord> = {},
): ReportAttestationRecord {
    return {
        id,
        reportId: 7,
        stellarHash: hash,
        prevHash,
        txHash: `tx-${id}`,
        contractId: 'C' + 'A'.repeat(55),
        network: 'testnet',
        wallet: 'G' + 'B'.repeat(55),
        status: 'confirmed',
        meta: null,
        lastVerifiedAt: null,
        createdAt,
        ...overrides,
    };
}

const H1 = '1'.repeat(64);
const H2 = '2'.repeat(64);
const H3 = '3'.repeat(64);

const chain = (overrides: Partial<ChainAttestation> = {}): ChainAttestation => ({
    hash: H2,
    reportId: '7',
    submitter: 'G' + 'B'.repeat(55),
    ledgerSequence: 123,
    recordedAt: 1_700_000_000,
    prevHash: H1,
    ...overrides,
});

describe('proof summary', () => {
    it('finds the current proof and revision number', () => {
        const summary = summarizeProof(
            [record(2, H2, H1, '2026-12-02T00:00:00Z'), record(1, H1, null, '2026-12-01T00:00:00Z')],
            H2,
        );
        expect(summary.confirmed.map((r) => r.id)).toEqual([1, 2]);
        expect(summary.currentProof?.id).toBe(2);
        expect(summary.activeRevision).toBe(2);
        expect(summary.editedSinceProof).toBe(false);
    });

    it('flags edited content when only an older digest is attested', () => {
        const summary = summarizeProof([record(1, H1, null, '2026-12-01T00:00:00Z')], H2);
        expect(summary.currentProof).toBeNull();
        expect(summary.latestProof?.id).toBe(1);
        expect(summary.editedSinceProof).toBe(true);
        expect(summary.activeRevision).toBe(0);
    });

    it('ignores non-confirmed records and deduplicates digests', () => {
        const rows = [
            record(1, H1, null, '2026-12-01T00:00:00Z'),
            record(2, H1, null, '2026-12-03T00:00:00Z'),
            record(3, H2, H1, '2026-12-04T00:00:00Z', { status: 'failed' }),
        ];
        expect(confirmedChronological(rows).map((r) => r.id)).toEqual([1]);
    });
});

describe('revision timeline', () => {
    it('links sequential revisions and marks the active content', () => {
        const entries = buildRevisionTimeline(
            [record(1, H1, null, '2026-12-01T00:00:00Z'), record(2, H2, H1, '2026-12-02T00:00:00Z')],
            H2,
        );
        expect(entries.map((entry) => entry.linkStatus)).toEqual(['first', 'linked']);
        expect(entries.map((entry) => entry.revision)).toEqual([1, 2]);
        expect(entries.map((entry) => entry.isActive)).toEqual([false, true]);
    });

    it('flags a later version with no prev_hash and an unknown prev_hash', () => {
        const entries = buildRevisionTimeline(
            [
                record(1, H1, null, '2026-12-01T00:00:00Z'),
                record(2, H2, null, '2026-12-02T00:00:00Z'),
                record(3, H3, 'f'.repeat(64), '2026-12-03T00:00:00Z'),
            ],
            H3,
        );
        expect(entries.map((entry) => entry.linkStatus)).toEqual(['first', 'unlinked', 'mismatch']);
        expect(entries[2].isActive).toBe(true);
    });

    it('accepts a link to an earlier (non-immediate) version of the same report', () => {
        const entries = buildRevisionTimeline(
            [
                record(1, H1, null, '2026-12-01T00:00:00Z'),
                record(2, H2, H1, '2026-12-02T00:00:00Z'),
                record(3, H3, H1, '2026-12-03T00:00:00Z'),
            ],
            H3,
        );
        expect(entries[2].linkStatus).toBe('linked');
    });
});

describe('database vs chain integrity check', () => {
    it('passes when all fields match', () => {
        const report = crossCheckProof(record(2, H2, H1, '2026-12-02T00:00:00Z'), chain());
        expect(report.checked).toBe(true);
        expect(report.ok).toBe(true);
        expect(report.issues).toEqual([]);
    });

    it('reports every mismatched field', () => {
        const report = crossCheckProof(
            record(2, H2, H1, '2026-12-02T00:00:00Z', {
                wallet: 'G' + 'C'.repeat(55),
                reportId: 8,
                prevHash: null,
            }),
            chain(),
        );
        expect(report.ok).toBe(false);
        expect(report.issues.map((issue) => issue.field)).toEqual([
            'submitter',
            'reportRef',
            'prevHash',
        ]);
    });

    it('is not checked when either side is missing', () => {
        expect(crossCheckProof(null, chain())).toEqual({ checked: false, ok: true, issues: [] });
        expect(crossCheckProof(record(1, H1, null, '2026-12-01T00:00:00Z'), null).checked).toBe(false);
    });
});
