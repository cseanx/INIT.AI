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
