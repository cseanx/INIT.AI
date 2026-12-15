/* ==========================
   PROOF INTEGRITY + REVISION HISTORY
   Pure helpers that turn persisted attestation records + the current report
   digest into a proof summary, a revision timeline, and a database-vs-chain
   integrity check. Kept free of React/SDK imports so they are unit-testable.
========================== */

import type { ChainAttestation, ReportAttestationRecord } from '../../types/stellar';
import { canonicalize } from './canonical';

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

/* ---------- field-level snapshot diff ---------- */

export interface FieldChange {
    /** Canonical field name, e.g. "recommendations". */
    field: string;
    /** Human-readable label for display. */
    label: string;
    before: unknown;
    after: unknown;
    beforeText: string;
    afterText: string;
}

export type PayloadDiffResult =
    | { available: true; changes: FieldChange[] }
    | { available: false; reason: 'missing-snapshot' | 'invalid-snapshot' };

const FIELD_LABELS: Record<string, string> = {
    title: 'Title',
    type: 'Report type',
    status: 'Status',
    area: 'Area',
    city: 'City',
    coverage: 'Coverage',
    periodStart: 'Period start',
    periodEnd: 'Period end',
    preparedBy: 'Prepared by',
    autoPriorityAreas: 'Auto priority areas',
    datasets: 'Datasets',
    areas: 'Areas',
    sections: 'Sections',
    recommendations: 'Recommendations',
    avgSurfaceTemp: 'Average surface temperature',
    peakTemp: 'Peak surface temperature',
    peakArea: 'Peak area',
    criticalCount: 'Critical zones',
    highCount: 'High zones',
    moderateCount: 'Moderate zones',
    avgCanopy: 'Average canopy coverage',
    mitigationProjects: 'Mitigation projects',
    generatedAt: 'Generated at',
};

export function fieldLabel(field: string): string {
    if (FIELD_LABELS[field]) return FIELD_LABELS[field];
    return field
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (first) => first.toUpperCase());
}

export function formatFieldValue(value: unknown): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'string') return value.length > 0 ? value : '(empty)';
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) {
        if (value.length === 0) return 'None';
        return value
            .map((item) => (typeof item === 'string' ? item : canonicalize(item)))
            .join(', ');
    }
    if (typeof value === 'object') return canonicalize(value);
    return String(value);
}

/** Off-chain canonical content snapshot stored with a mirror attestation. */
export function snapshotFromRecord(
    record: Pick<ReportAttestationRecord, 'meta'> | null | undefined,
): string | null {
    const meta = record?.meta;
    if (!meta || typeof meta !== 'object') return null;
    const raw =
        (meta as Record<string, unknown>).canonical_payload ??
        (meta as Record<string, unknown>).canonicalPayload;
    return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
}

function parsePayloadObject(raw: string | null | undefined): Record<string, unknown> | null {
    if (!raw) return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        return parsed as Record<string, unknown>;
    } catch {
        return null;
    }
}

export function diffCanonicalPayloads(
    previousJson: string | null | undefined,
    currentJson: string | null | undefined,
): PayloadDiffResult {
    if (!previousJson || !currentJson) {
        return { available: false, reason: 'missing-snapshot' };
    }
    const previous = parsePayloadObject(previousJson);
    const current = parsePayloadObject(currentJson);
    if (!previous || !current) {
        return { available: false, reason: 'invalid-snapshot' };
    }
    const fields = Array.from(new Set([...Object.keys(previous), ...Object.keys(current)])).sort();
    const changes: FieldChange[] = [];
    for (const field of fields) {
        const before = previous[field];
        const after = current[field];
        if (canonicalize({ value: before }) === canonicalize({ value: after })) continue;
        changes.push({
            field,
            label: fieldLabel(field),
            before,
            after,
            beforeText: formatFieldValue(before),
            afterText: formatFieldValue(after),
        });
    }
    return { available: true, changes };
}
