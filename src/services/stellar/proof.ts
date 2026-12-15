/* ==========================
   PROOF INTEGRITY + REVISION HISTORY
   Pure helpers that turn persisted attestation records + the current report
   digest into a proof summary, a revision timeline, and a database-vs-chain
   integrity check. Kept free of React/SDK imports so they are unit-testable.
========================== */

import type { ChainAttestation, ReportAttestationRecord } from '../../types/stellar';

export type RevisionLinkStatus = 'first' | 'linked' | 'unlinked' | 'mismatch';

export interface RevisionTimelineEntry {
    record: ReportAttestationRecord;
    /** 1-based chronological revision number. */
    revision: number;
    /** True when this record's digest equals the report's current digest. */
    isActive: boolean;
    /** How this version links to the previous version on-chain. */
    linkStatus: RevisionLinkStatus;
}

export interface ProofSummary {
    /** All confirmed records, sorted oldest → newest. */
    confirmed: ReportAttestationRecord[];
    /** Latest confirmed record matching the current report digest, if any. */
    currentProof: ReportAttestationRecord | null;
    /** Latest confirmed record regardless of digest. */
    latestProof: ReportAttestationRecord | null;
    /** True when a prior version exists but the current content is not attested. */
    editedSinceProof: boolean;
    /** 1-based revision number of currentProof, or 0 when not current. */
    activeRevision: number;
}

export type ProofIntegrityField = 'hash' | 'submitter' | 'reportRef' | 'prevHash';

export interface ProofIntegrityIssue {
    field: ProofIntegrityField;
    message: string;
    /** Value recorded in INIT.AI's database mirror. */
    stored: string;
    /** Value read back from the Soroban contract. */
    onChain: string;
}

export interface ProofIntegrityReport {
    /** False when either side was unavailable and no comparison was possible. */
    checked: boolean;
    ok: boolean;
    issues: ProofIntegrityIssue[];
}

function timeOf(record: ReportAttestationRecord): number {
    const parsed = new Date(record.createdAt).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
}

/** Confirmed attestations, oldest first and deduplicated by digest. */
export function confirmedChronological(
    records: readonly ReportAttestationRecord[],
): ReportAttestationRecord[] {
    const seen = new Set<string>();
    return records
        .filter((record) => record.status === 'confirmed')
        .slice()
        .sort((a, b) => timeOf(a) - timeOf(b) || a.id - b.id)
        .filter((record) => {
            const key = record.stellarHash.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
}

export function summarizeProof(
    records: readonly ReportAttestationRecord[],
    currentHash: string | null | undefined,
): ProofSummary {
    const confirmed = confirmedChronological(records);
    const normalizedCurrent = currentHash?.toLowerCase() ?? null;
    let currentIndex = -1;
    if (normalizedCurrent) {
        for (let i = confirmed.length - 1; i >= 0; i -= 1) {
            if (confirmed[i].stellarHash.toLowerCase() === normalizedCurrent) {
                currentIndex = i;
                break;
            }
        }
    }
    const currentProof = currentIndex >= 0 ? confirmed[currentIndex] : null;
    const latestProof = confirmed.length > 0 ? confirmed[confirmed.length - 1] : null;
    return {
        confirmed,
        currentProof,
        latestProof,
        editedSinceProof: !!normalizedCurrent && !currentProof && !!latestProof,
        activeRevision: currentProof ? currentIndex + 1 : 0,
    };
}

export function buildRevisionTimeline(
    records: readonly ReportAttestationRecord[],
    currentHash: string | null | undefined,
): RevisionTimelineEntry[] {
    const confirmed = confirmedChronological(records);
    const normalizedCurrent = currentHash?.toLowerCase() ?? null;
    return confirmed.map((record, index) => {
        const prev = record.prevHash?.toLowerCase() ?? null;
        let linkStatus: RevisionLinkStatus;
        if (!prev) {
            linkStatus = index === 0 ? 'first' : 'unlinked';
        } else if (
            confirmed
                .slice(0, index)
                .some((earlier) => earlier.stellarHash.toLowerCase() === prev)
        ) {
            linkStatus = 'linked';
        } else {
            linkStatus = 'mismatch';
        }
        return {
            record,
            revision: index + 1,
            isActive: !!normalizedCurrent && record.stellarHash.toLowerCase() === normalizedCurrent,
            linkStatus,
        };
    });
}

export function crossCheckProof(
    record: ReportAttestationRecord | null | undefined,
    chain: ChainAttestation | null | undefined,
): ProofIntegrityReport {
    if (!record || !chain) {
        return { checked: false, ok: true, issues: [] };
    }
    const issues: ProofIntegrityIssue[] = [];

    if (record.stellarHash.toLowerCase() !== chain.hash.toLowerCase()) {
        issues.push({
            field: 'hash',
            message: 'Stored digest differs from the on-chain digest.',
            stored: record.stellarHash,
            onChain: chain.hash,
        });
    }
    if (record.wallet !== chain.submitter) {
        issues.push({
            field: 'submitter',
            message: 'Stored submitting wallet differs from the on-chain submitter.',
            stored: record.wallet,
            onChain: chain.submitter,
        });
    }
    if (String(record.reportId) !== String(chain.reportId)) {
        issues.push({
            field: 'reportRef',
            message: 'Stored report reference differs from the on-chain report_id.',
            stored: String(record.reportId),
            onChain: String(chain.reportId),
        });
    }
    const storedPrev = record.prevHash?.toLowerCase() ?? null;
    const chainPrev = chain.prevHash?.toLowerCase() ?? null;
    if (storedPrev !== chainPrev) {
        issues.push({
            field: 'prevHash',
            message: 'Stored previous digest differs from the on-chain prev_hash.',
            stored: record.prevHash ?? 'none',
            onChain: chain.prevHash ?? 'none',
        });
    }
    return { checked: true, ok: issues.length === 0, issues };
}
