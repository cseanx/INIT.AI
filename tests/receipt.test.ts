import { describe, expect, it } from 'vitest';
import {
    TRUST_BOUNDARY_STATEMENT,
    buildProofReceipt,
    compareProofReceiptToLive,
    parseProofReceipt,
    parseProofReceiptJson,
    receiptFilename,
    type LiveProofSnapshot,
    type ProofReceipt,
} from '../src/services/stellar/receipt';

const HASH = 'a'.repeat(64);
const PREV = 'b'.repeat(64);
const TX = 'c'.repeat(64);
const WALLET = 'G' + 'B'.repeat(55);
const CONTRACT = 'C' + 'A'.repeat(55);

function sampleReceipt(overrides: Partial<ProofReceipt> = {}): ProofReceipt {
    return {
        ...buildProofReceipt({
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
        }),
        ...overrides,
    };
}

function liveSnapshot(overrides: Partial<LiveProofSnapshot> = {}): LiveProofSnapshot {
    return {
        network: 'testnet',
        contractId: CONTRACT,
        reportDigest: HASH,
        previousDigest: PREV,
        transactionHash: TX,
        submittingWallet: WALLET,
        reportReference: '7',
        reportTitle: 'Q3 Urban Heat Island Summary',
        ledgerSequence: 4309716,
        recordedAt: '2026-08-24T11:39:59.000Z',
        matchesCurrentContent: true,
        mirrorFound: true,
        contractVerified: true,
        ...overrides,
    };
}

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

    it('parses a downloaded v1 receipt back into a validated object', () => {
        const parsed = parseProofReceipt(sampleReceipt());
        expect(parsed.ok).toBe(true);
        if (parsed.ok) {
            expect(parsed.receipt.reportDigest).toBe(HASH);
            expect(parsed.receipt.schema).toBe('initai-proof-receipt/v1');
        }
        expect(parseProofReceiptJson(JSON.stringify(sampleReceipt())).ok).toBe(true);
    });

    it('reports malformed JSON and receipt fields with stable field names', () => {
        const badJson = parseProofReceiptJson('{not json');
        expect(badJson.ok).toBe(false);
        if (!badJson.ok) expect(badJson.issues[0].field).toBe('receipt');

        const tampered = {
            ...sampleReceipt(),
            schema: 'other/v2',
            reportDigest: 'not-a-digest',
            trustBoundary: '',
            publicVerifyPath: '/verify?hash=wrong',
            explorer: {
                ...sampleReceipt().explorer,
                contract: 'https://example.test/contract',
            },
        };
        const parsed = parseProofReceipt(tampered);
        expect(parsed.ok).toBe(false);
        if (!parsed.ok) {
            expect(parsed.issues.map((issue) => issue.field)).toEqual(
                expect.arrayContaining([
                    'schema',
                    'reportDigest',
                    'trustBoundary',
                    'publicVerifyPath',
                    'explorer.contract',
                ]),
            );
        }
    });

    it('rejects a receipt whose previous digest equals the report digest', () => {
        const parsed = parseProofReceipt(sampleReceipt({ previousDigest: HASH }));
        expect(parsed.ok).toBe(false);
        if (!parsed.ok) {
            expect(parsed.issues.some((issue) => issue.field === 'previousDigest')).toBe(true);
        }
    });

    it('passes when a receipt matches the live mirror and contract readback', () => {
        const result = compareProofReceiptToLive(sampleReceipt(), liveSnapshot());
        expect(result).toEqual({ checked: true, ok: true, issues: [] });
    });

    it('reports each live field that differs from the receipt', () => {
        const result = compareProofReceiptToLive(
            sampleReceipt(),
            liveSnapshot({
                network: 'mainnet',
                contractId: 'C' + 'Z'.repeat(55),
                reportDigest: '1'.repeat(64),
                previousDigest: '2'.repeat(64),
                transactionHash: '3'.repeat(64),
                submittingWallet: 'G' + 'D'.repeat(55),
                reportReference: '8',
                reportTitle: 'Different Report',
                ledgerSequence: 99,
                matchesCurrentContent: false,
                mirrorFound: true,
                contractVerified: true,
            }),
        );
        expect(result.checked).toBe(true);
        expect(result.ok).toBe(false);
        expect(result.issues.map((issue) => issue.field)).toEqual(
            expect.arrayContaining([
                'network',
                'contractId',
                'reportDigest',
                'previousDigest',
                'transactionHash',
                'submittingWallet',
                'reportReference',
                'reportTitle',
                'ledgerSequence',
                'matchesCurrentContent',
            ]),
        );
    });

    it('flags a receipt claiming verification when live readbacks are unavailable', () => {
        const result = compareProofReceiptToLive(
            sampleReceipt(),
            liveSnapshot({
                transactionHash: null,
                reportTitle: null,
                matchesCurrentContent: null,
                mirrorFound: false,
                contractVerified: false,
            }),
        );
        expect(result.ok).toBe(false);
        expect(result.issues.map((issue) => issue.field)).toEqual(
            expect.arrayContaining(['contractReadback', 'mirrorLookup']),
        );
    });

    it('validates chain-only receipts without requiring mirror or transaction fields', () => {
        const chainOnly = buildProofReceipt({
            network: 'testnet',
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
        expect(parseProofReceipt(chainOnly).ok).toBe(true);
        const result = compareProofReceiptToLive(
            chainOnly,
            liveSnapshot({
                previousDigest: null,
                transactionHash: null,
                reportReference: 'smoke-test',
                reportTitle: null,
                ledgerSequence: 10,
                matchesCurrentContent: null,
                mirrorFound: false,
                contractVerified: true,
            }),
        );
        expect(result).toEqual({ checked: true, ok: true, issues: [] });
    });
});
