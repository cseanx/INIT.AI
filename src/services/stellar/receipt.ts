/* ==========================
   PROOF RECEIPT
   Stable, portable JSON evidence for one verified attestation. Reviewers can
   keep it with audit notes and re-check the digest / transaction on Stellar
   Expert or the public /verify page.
========================== */

import type { StellarNetwork } from './client';

export const TRUST_BOUNDARY_STATEMENT =
    'This receipt records that a wallet submitted this SHA-256 digest to the INIT.AI SpatialAttestationRegistry contract on Stellar at the recorded ledger time. It proves existence and time, not the scientific accuracy of the heat data, the identity or LGU authorization of the signer, or government endorsement. Raw report content, place names, and coordinates remain off-chain with INIT.AI.';

export interface ProofReceiptInput {
    network: StellarNetwork;
    contractId: string;
    reportDigest: string;
    previousDigest: string | null;
    transactionHash: string | null;
    submittingWallet: string;
    reportReference: string | null;
    reportTitle: string | null;
    ledgerSequence: number | null;
    recordedAt: string | null;
    matchesCurrentContent: boolean | null;
    integrity: {
        checked: boolean;
        ok: boolean;
        issues: string[];
    };
    mirrorLookup: 'found' | 'missing' | 'unavailable';
    contractReadback: 'verified' | 'missing' | 'unavailable';
    generatedAt?: string;
}

export interface ProofReceipt {
    schema: 'initai-proof-receipt/v1';
    generatedAt: string;
    network: StellarNetwork;
    contractId: string;
    reportDigest: string;
    previousDigest: string | null;
    transactionHash: string | null;
    submittingWallet: string;
    reportReference: string | null;
    reportTitle: string | null;
    ledgerSequence: number | null;
    recordedAt: string | null;
    matchesCurrentContent: boolean | null;
    verification: {
        mirrorLookup: ProofReceiptInput['mirrorLookup'];
        contractReadback: ProofReceiptInput['contractReadback'];
        integrity: ProofReceiptInput['integrity'];
    };
    explorer: {
        transaction: string | null;
        contract: string;
        wallet: string;
    };
    publicVerifyPath: string;
    previousProofPath: string | null;
    trustBoundary: string;
}

function explorerBase(network: StellarNetwork): string {
    return `https://stellar.expert/explorer/${network === 'mainnet' ? 'public' : 'testnet'}`;
}

function verifyPath(digest: string, network: StellarNetwork): string {
    return `/verify?hash=${digest}&network=${network}`;
}

export function buildProofReceipt(input: ProofReceiptInput): ProofReceipt {
    const base = explorerBase(input.network);
    return {
        schema: 'initai-proof-receipt/v1',
        generatedAt: input.generatedAt ?? new Date().toISOString(),
        network: input.network,
        contractId: input.contractId,
        reportDigest: input.reportDigest,
        previousDigest: input.previousDigest,
        transactionHash: input.transactionHash,
        submittingWallet: input.submittingWallet,
        reportReference: input.reportReference,
        reportTitle: input.reportTitle,
        ledgerSequence: input.ledgerSequence,
        recordedAt: input.recordedAt,
        matchesCurrentContent: input.matchesCurrentContent,
        verification: {
            mirrorLookup: input.mirrorLookup,
            contractReadback: input.contractReadback,
            integrity: {
                checked: input.integrity.checked,
                ok: input.integrity.ok,
                issues: [...input.integrity.issues],
            },
        },
        explorer: {
            transaction: input.transactionHash ? `${base}/tx/${input.transactionHash}` : null,
            contract: `${base}/contract/${input.contractId}`,
            wallet: `${base}/account/${input.submittingWallet}`,
        },
        publicVerifyPath: verifyPath(input.reportDigest, input.network),
        previousProofPath: input.previousDigest
            ? verifyPath(input.previousDigest, input.network)
            : null,
        trustBoundary: TRUST_BOUNDARY_STATEMENT,
    };
}

export function receiptFilename(receipt: ProofReceipt): string {
    return `initai-proof-${receipt.reportDigest.slice(0, 12)}.json`;
}

/* ---------- receipt validation + live comparison ---------- */

const HEX64 = /^[0-9a-f]{64}$/i;
const CONTRACT_ID = /^C[A-Z2-7]{55}$/;
const ACCOUNT_ID = /^G[A-Z2-7]{55}$/;
const MIRROR_STATES = new Set(['found', 'missing', 'unavailable']);
const READBACK_STATES = new Set(['verified', 'missing', 'unavailable']);

export interface ProofReceiptIssue {
    field: string;
    message: string;
}

export type ProofReceiptParseResult =
    | { ok: true; receipt: ProofReceipt }
    | { ok: false; issues: ProofReceiptIssue[] };

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function expectedReceiptExplorerBase(network: unknown): string | null {
    if (network !== 'testnet' && network !== 'mainnet') return null;
    return `https://stellar.expert/explorer/${network === 'mainnet' ? 'public' : 'testnet'}`;
}

/**
 * Validate an untrusted downloaded receipt against `initai-proof-receipt/v1`.
 * Checks field shapes, fixed URLs, schema, and the required trust-boundary
 * disclosure. Returns normalized issues instead of throwing.
 */
export function parseProofReceipt(value: unknown): ProofReceiptParseResult {
    const root = asRecord(value);
    if (!root) {
        return {
            ok: false,
            issues: [{ field: 'receipt', message: 'Receipt must be a JSON object.' }],
        };
    }

    const issues: ProofReceiptIssue[] = [];
    const add = (field: string, message: string) => issues.push({ field, message });

    if (root.schema !== 'initai-proof-receipt/v1') {
        add('schema', 'Receipt schema must be initai-proof-receipt/v1.');
    }
    if (typeof root.generatedAt !== 'string' || Number.isNaN(Date.parse(root.generatedAt))) {
        add('generatedAt', 'Receipt generatedAt must be a valid ISO timestamp.');
    }

    const network = root.network;
    if (network !== 'testnet' && network !== 'mainnet') {
        add('network', 'Receipt network must be testnet or mainnet.');
    }

    const contractId = typeof root.contractId === 'string' ? root.contractId : '';
    if (!CONTRACT_ID.test(contractId)) {
        add('contractId', 'Receipt contractId must be a 56-character Stellar contract id.');
    }

    const reportDigest = typeof root.reportDigest === 'string' ? root.reportDigest : '';
    if (!HEX64.test(reportDigest)) {
        add('reportDigest', 'Receipt reportDigest must be a 64-character hex SHA-256.');
    }

    const previousDigest = root.previousDigest;
    if (previousDigest !== null) {
        if (typeof previousDigest !== 'string' || !HEX64.test(previousDigest)) {
            add('previousDigest', 'Receipt previousDigest must be null or a 64-character hex digest.');
        } else if (HEX64.test(reportDigest) && previousDigest.toLowerCase() === reportDigest.toLowerCase()) {
            add('previousDigest', 'Receipt previousDigest cannot equal the report digest.');
        }
    }

    const transactionHash = root.transactionHash;
    if (transactionHash !== null && (typeof transactionHash !== 'string' || !HEX64.test(transactionHash))) {
        add('transactionHash', 'Receipt transactionHash must be null or a 64-character hex hash.');
    }

    const submittingWallet = typeof root.submittingWallet === 'string' ? root.submittingWallet : '';
    if (!ACCOUNT_ID.test(submittingWallet)) {
        add('submittingWallet', 'Receipt submittingWallet must be a 56-character Stellar account id.');
    }

    if (root.reportReference !== null && typeof root.reportReference !== 'string') {
        add('reportReference', 'Receipt reportReference must be a string or null.');
    }
    if (root.reportTitle !== null && typeof root.reportTitle !== 'string') {
        add('reportTitle', 'Receipt reportTitle must be a string or null.');
    }
    if (
        root.ledgerSequence !== null &&
        (typeof root.ledgerSequence !== 'number' ||
            !Number.isInteger(root.ledgerSequence) ||
            root.ledgerSequence < 0)
    ) {
        add('ledgerSequence', 'Receipt ledgerSequence must be a non-negative integer or null.');
    }
    if (
        root.recordedAt !== null &&
        (typeof root.recordedAt !== 'string' || Number.isNaN(Date.parse(root.recordedAt)))
    ) {
        add('recordedAt', 'Receipt recordedAt must be a valid ISO timestamp or null.');
    }
    if (root.matchesCurrentContent !== null && typeof root.matchesCurrentContent !== 'boolean') {
        add('matchesCurrentContent', 'Receipt matchesCurrentContent must be a boolean or null.');
    }

    const verification = asRecord(root.verification);
    if (!verification) {
        add('verification', 'Receipt verification object is required.');
    } else {
        if (typeof verification.mirrorLookup !== 'string' || !MIRROR_STATES.has(verification.mirrorLookup)) {
            add('verification.mirrorLookup', 'Receipt mirrorLookup is not a recognized state.');
        }
        if (
            typeof verification.contractReadback !== 'string' ||
            !READBACK_STATES.has(verification.contractReadback)
        ) {
            add('verification.contractReadback', 'Receipt contractReadback is not a recognized state.');
        }
        const integrity = asRecord(verification.integrity);
        if (!integrity) {
            add('verification.integrity', 'Receipt verification.integrity object is required.');
        } else {
            if (typeof integrity.checked !== 'boolean') {
                add('verification.integrity.checked', 'Receipt integrity.checked must be a boolean.');
            }
            if (typeof integrity.ok !== 'boolean') {
                add('verification.integrity.ok', 'Receipt integrity.ok must be a boolean.');
            }
            if (
                !Array.isArray(integrity.issues) ||
                !integrity.issues.every((issue) => typeof issue === 'string')
            ) {
                add('verification.integrity.issues', 'Receipt integrity.issues must be a string array.');
            }
        }
    }

    const base = expectedReceiptExplorerBase(network);
    const explorer = asRecord(root.explorer);
    if (!explorer) {
        add('explorer', 'Receipt explorer links are required.');
    } else if (base) {
        const expectedTx =
            typeof transactionHash === 'string' && HEX64.test(transactionHash)
                ? `${base}/tx/${transactionHash}`
                : null;
        if (explorer.transaction !== expectedTx) {
            add('explorer.transaction', 'Receipt explorer.transaction does not match the transaction hash.');
        }
        if (
            CONTRACT_ID.test(contractId) &&
            explorer.contract !== `${base}/contract/${contractId}`
        ) {
            add('explorer.contract', 'Receipt explorer.contract does not match the contract id.');
        }
        if (
            ACCOUNT_ID.test(submittingWallet) &&
            explorer.wallet !== `${base}/account/${submittingWallet}`
        ) {
            add('explorer.wallet', 'Receipt explorer.wallet does not match the submitting wallet.');
        }
    }

    if (typeof root.publicVerifyPath !== 'string') {
        add('publicVerifyPath', 'Receipt publicVerifyPath must be a string.');
    } else if ((network === 'testnet' || network === 'mainnet') && reportDigest.length > 0) {
        const expectedVerifyPath = `/verify?hash=${reportDigest.toLowerCase()}&network=${network}`;
        if (root.publicVerifyPath !== expectedVerifyPath) {
            add('publicVerifyPath', 'Receipt publicVerifyPath does not match its digest and network.');
        }
    }
    if (previousDigest === null) {
        if (root.previousProofPath !== null) {
            add('previousProofPath', 'Receipt previousProofPath must be null when there is no previous digest.');
        }
    } else if (typeof root.previousProofPath !== 'string') {
        add('previousProofPath', 'Receipt previousProofPath must be a string or null.');
    } else if (
        (network === 'testnet' || network === 'mainnet') &&
        typeof previousDigest === 'string' &&
        previousDigest.length > 0
    ) {
        const expectedPrevPath = `/verify?hash=${previousDigest.toLowerCase()}&network=${network}`;
        if (root.previousProofPath !== expectedPrevPath) {
            add('previousProofPath', 'Receipt previousProofPath does not match its previous digest and network.');
        }
    }

    if (typeof root.trustBoundary !== 'string' || root.trustBoundary.trim().length === 0) {
        add('trustBoundary', 'Receipt must include the trust-boundary disclosure.');
    } else if (root.trustBoundary !== TRUST_BOUNDARY_STATEMENT) {
        add('trustBoundary', 'Receipt trustBoundary does not match the initai-proof-receipt/v1 statement.');
    }

    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, receipt: root as unknown as ProofReceipt };
}

/** Parse + validate raw receipt JSON text (e.g. from a browser file input). */
export function parseProofReceiptJson(raw: string): ProofReceiptParseResult {
    try {
        return parseProofReceipt(JSON.parse(raw));
    } catch {
        return {
            ok: false,
            issues: [{ field: 'receipt', message: 'Receipt is not valid JSON.' }],
        };
    }
}

/** Live values fetched from the public mirror and direct contract readback. */
export interface LiveProofSnapshot {
    network: StellarNetwork;
    contractId: string;
    reportDigest: string;
    previousDigest: string | null;
    transactionHash: string | null;
    submittingWallet: string;
    reportReference: string | null;
    reportTitle: string | null;
    ledgerSequence: number | null;
    recordedAt: string | null;
    matchesCurrentContent: boolean | null;
    mirrorFound: boolean;
    contractVerified: boolean;
}

export interface ProofReceiptComparison {
    checked: boolean;
    ok: boolean;
    issues: ProofReceiptIssue[];
}

function normalizeHex(value: string | null | undefined): string | null {
    return value ? value.toLowerCase() : null;
}

/**
 * Compare a downloaded receipt with live mirror/contract values. Optional
 * fields are compared only when both sides have a value; on-chain fields are
 * authoritative. A receipt claiming a verified/found state fails when the
 * corresponding live readback is missing/unavailable.
 */
export function compareProofReceiptToLive(
    receipt: ProofReceipt,
    live: LiveProofSnapshot,
): ProofReceiptComparison {
    const issues: ProofReceiptIssue[] = [];
    const add = (field: string, message: string) => issues.push({ field, message });

    if (receipt.network !== live.network) {
        add('network', `Receipt network (${receipt.network}) differs from the live network (${live.network}).`);
    }
    if (receipt.contractId !== live.contractId) {
        add('contractId', 'Receipt contract id differs from the live contract.');
    }
    if (normalizeHex(receipt.reportDigest) !== normalizeHex(live.reportDigest)) {
        add('reportDigest', 'Receipt report digest differs from the live proof.');
    }
    if (normalizeHex(receipt.previousDigest) !== normalizeHex(live.previousDigest)) {
        add('previousDigest', 'Receipt previous digest differs from the live proof.');
    }
    if (
        receipt.transactionHash &&
        (!live.transactionHash ||
            normalizeHex(receipt.transactionHash) !== normalizeHex(live.transactionHash))
    ) {
        add(
            'transactionHash',
            live.transactionHash
                ? 'Receipt transaction hash differs from the live mirror record.'
                : 'Live transaction hash is unavailable, so the receipt transaction hash could not be verified.',
        );
    }
    if (receipt.submittingWallet !== live.submittingWallet) {
        add('submittingWallet', 'Receipt submitting wallet differs from the live proof.');
    }
    if ((receipt.reportReference ?? null) !== (live.reportReference ?? null)) {
        add('reportReference', 'Receipt report reference differs from the live proof.');
    }
    if (
        receipt.reportTitle !== null &&
        live.reportTitle !== null &&
        receipt.reportTitle !== live.reportTitle
    ) {
        add('reportTitle', 'Receipt report title differs from the public mirror record.');
    }
    if (
        receipt.ledgerSequence !== null &&
        (live.ledgerSequence === null || receipt.ledgerSequence !== live.ledgerSequence)
    ) {
        add('ledgerSequence', 'Receipt ledger sequence differs from the live proof.');
    }
    if (
        receipt.matchesCurrentContent !== null &&
        live.matchesCurrentContent !== null &&
        receipt.matchesCurrentContent !== live.matchesCurrentContent
    ) {
        add('matchesCurrentContent', 'Receipt content-match status differs from the public mirror record.');
    }
    if (receipt.verification.contractReadback === 'verified' && !live.contractVerified) {
        add('contractReadback', 'Receipt claims a verified contract readback, but the live contract readback is unavailable.');
    }
    if (receipt.verification.mirrorLookup === 'found' && !live.mirrorFound) {
        add('mirrorLookup', 'Receipt claims a public mirror record, but the live lookup did not return one.');
    }

    return {
        checked: live.mirrorFound || live.contractVerified,
        ok: issues.length === 0,
        issues,
    };
}

export type ReceiptComparisonRowStatus =
    | 'match'
    | 'mismatch'
    | 'unavailable'
    | 'not-compared';

export interface ReceiptComparisonRow {
    field: string;
    label: string;
    receiptValue: string;
    liveValue: string;
    status: ReceiptComparisonRowStatus;
}

function yesNo(value: boolean | null): string {
    if (value === null) return 'Unknown';
    return value ? 'Yes' : 'No';
}

/**
 * Build a side-by-side table model for a loaded receipt vs the live proof.
 * Uses the same mismatch rules as `compareProofReceiptToLive` so the table
 * and issue list never disagree.
 */
export function buildReceiptComparisonRows(
    receipt: ProofReceipt,
    live: LiveProofSnapshot,
): ReceiptComparisonRow[] {
    const comparison = compareProofReceiptToLive(receipt, live);
    const issueFields = new Set(comparison.issues.map((issue) => issue.field));
    const rows: ReceiptComparisonRow[] = [];

    const add = (
        field: string,
        label: string,
        receiptValue: string,
        liveValue: string,
        equal: boolean,
        liveAvailable = true,
    ) => {
        let status: ReceiptComparisonRowStatus;
        if (issueFields.has(field)) status = 'mismatch';
        else if (!liveAvailable) status = 'unavailable';
        else if (equal) status = 'match';
        else status = 'not-compared';
        rows.push({ field, label, receiptValue, liveValue, status });
    };

    const prevEqual =
        normalizeHex(receipt.previousDigest) === normalizeHex(live.previousDigest);
    const txEqual =
        (receipt.transactionHash === null && live.transactionHash === null) ||
        (receipt.transactionHash !== null &&
            live.transactionHash !== null &&
            normalizeHex(receipt.transactionHash) === normalizeHex(live.transactionHash));
    const txLiveAvailable = live.transactionHash !== null || receipt.transactionHash === null;
    const titleEqual =
        (receipt.reportTitle === null && live.reportTitle === null) ||
        (receipt.reportTitle !== null &&
            live.reportTitle !== null &&
            receipt.reportTitle === live.reportTitle);
    const titleLiveAvailable = live.reportTitle !== null || receipt.reportTitle === null;
    const ledgerEqual = receipt.ledgerSequence === live.ledgerSequence;
    const ledgerLiveAvailable =
        live.ledgerSequence !== null || receipt.ledgerSequence === null;
    const matchesEqual = receipt.matchesCurrentContent === live.matchesCurrentContent;
    const matchesLiveAvailable =
        live.matchesCurrentContent !== null || receipt.matchesCurrentContent === null;

    add(
        'network',
        'Network',
        receipt.network,
        live.network,
        receipt.network === live.network,
    );
    add(
        'contractId',
        'Contract',
        receipt.contractId,
        live.contractId,
        receipt.contractId === live.contractId,
    );
    add(
        'reportDigest',
        'Report digest',
        receipt.reportDigest,
        live.reportDigest,
        normalizeHex(receipt.reportDigest) === normalizeHex(live.reportDigest),
    );
    add(
        'previousDigest',
        'Previous digest',
        receipt.previousDigest ?? 'None',
        live.previousDigest ?? 'None',
        prevEqual,
    );
    add(
        'transactionHash',
        'Transaction hash',
        receipt.transactionHash ?? 'None',
        live.transactionHash ?? (receipt.transactionHash ? 'Unavailable' : 'None'),
        txEqual,
        txLiveAvailable,
    );
    add(
        'submittingWallet',
        'Submitting wallet',
        receipt.submittingWallet,
        live.submittingWallet,
        receipt.submittingWallet === live.submittingWallet,
    );
    add(
        'reportReference',
        'Report reference',
        receipt.reportReference ?? 'None',
        live.reportReference ?? 'None',
        (receipt.reportReference ?? null) === (live.reportReference ?? null),
    );
    add(
        'reportTitle',
        'Report title',
        receipt.reportTitle ?? 'None',
        live.reportTitle ?? (receipt.reportTitle ? 'Unavailable' : 'None'),
        titleEqual,
        titleLiveAvailable,
    );
    add(
        'ledgerSequence',
        'Ledger sequence',
        receipt.ledgerSequence !== null ? String(receipt.ledgerSequence) : 'None',
        live.ledgerSequence !== null
            ? String(live.ledgerSequence)
            : receipt.ledgerSequence !== null
              ? 'Unavailable'
              : 'None',
        ledgerEqual,
        ledgerLiveAvailable,
    );
    add(
        'matchesCurrentContent',
        'Current content match',
        receipt.matchesCurrentContent === null ? 'Unknown' : yesNo(receipt.matchesCurrentContent),
        live.matchesCurrentContent === null
            ? receipt.matchesCurrentContent !== null
                ? 'Unavailable'
                : 'Unknown'
            : yesNo(live.matchesCurrentContent),
        matchesEqual,
        matchesLiveAvailable,
    );

    return rows;
}

/** Trigger a browser download of a JSON receipt (no-op outside the browser). */
export function downloadJsonFile(filename: string, payload: unknown): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], {
        type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
