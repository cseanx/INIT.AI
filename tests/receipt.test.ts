import { describe, expect, it } from 'vitest';
import {
    TRUST_BOUNDARY_STATEMENT,
    buildProofReceipt,
    receiptFilename,
} from '../src/services/stellar/receipt';

const HASH = 'a'.repeat(64);
const PREV = 'b'.repeat(64);
const TX = 'c'.repeat(64);
const WALLET = 'G' + 'B'.repeat(55);
const CONTRACT = 'C' + 'A'.repeat(55);

describe('proof receipt', () => {
    it('builds a stable receipt with explorer and public verify links', () => {
        const receipt = buildProofReceipt({
            network: 'testnet',
            contractId: CONTRACT,
            reportDigest: HASH,
            previousDigest: PREV,
            transactionHash: TX,
            submittingWallet: WALLET,
            reportReference: '7',
            reportTitle: 'Q3 Urban Heat Island Summary',
            ledgerSequence: 4309716,
            recordedAt: '2026-08-24T11:39:59Z',
            matchesCurrentContent: true,
            integrity: { checked: true, ok: true, issues: [] },
            mirrorLookup: 'found',
            contractReadback: 'verified',
            generatedAt: '2026-12-15T10:00:00.000Z',
        });

        expect(receipt.schema).toBe('initai-proof-receipt/v1');
        expect(receipt.generatedAt).toBe('2026-12-15T10:00:00.000Z');
        expect(receipt.reportDigest).toBe(HASH);
        expect(receipt.previousDigest).toBe(PREV);
        expect(receipt.verification.integrity.issues).toEqual([]);
        expect(receipt.explorer).toEqual({
            transaction: `https://stellar.expert/explorer/testnet/tx/${TX}`,
            contract: `https://stellar.expert/explorer/testnet/contract/${CONTRACT}`,
            wallet: `https://stellar.expert/explorer/testnet/account/${WALLET}`,
        });
        expect(receipt.publicVerifyPath).toBe(`/verify?hash=${HASH}&network=testnet`);
        expect(receipt.previousProofPath).toBe(`/verify?hash=${PREV}&network=testnet`);
        expect(receipt.trustBoundary).toBe(TRUST_BOUNDARY_STATEMENT);
        expect(receiptFilename(receipt)).toBe(`initai-proof-${HASH.slice(0, 12)}.json`);
    });

    it('supports chain-only receipts without a mirror or transaction hash', () => {
        const receipt = buildProofReceipt({
            network: 'mainnet',
            contractId: CONTRACT,
            reportDigest: HASH,
            previousDigest: null,
            transactionHash: null,
            submittingWallet: WALLET,
            reportReference: 'smoke-test',
            reportTitle: null,
            ledgerSequence: 10,
            recordedAt: null,
            matchesCurrentContent: null,
            integrity: { checked: false, ok: true, issues: [] },
            mirrorLookup: 'missing',
            contractReadback: 'verified',
            generatedAt: '2026-12-15T10:00:00.000Z',
        });
        expect(receipt.explorer.transaction).toBeNull();
        expect(receipt.previousProofPath).toBeNull();
        expect(receipt.explorer.contract).toBe(
            `https://stellar.expert/explorer/public/contract/${CONTRACT}`,
        );
        expect(receipt.verification.mirrorLookup).toBe('missing');
        expect(receipt.matchesCurrentContent).toBeNull();
    });
});
