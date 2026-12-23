import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error -- standalone Node CLI module (no TS declarations needed for runtime tests)
import {
    compareDirectoryEntryToChain,
    compareReceiptToLive,
    parseArgs,
    run,
    validateReceipt,
} from '../scripts/verify-proof.mjs';

const HASH = 'a'.repeat(64);
const PREV = 'b'.repeat(64);
const TX = 'c'.repeat(64);
const WALLET = 'G' + 'B'.repeat(55);
const CONTRACT = 'C' + 'A'.repeat(55);
const TRUST_BOUNDARY =
    'This receipt records that a wallet submitted this SHA-256 digest to the INIT.AI SpatialAttestationRegistry contract on Stellar at the recorded ledger time. It proves existence and time, not the scientific accuracy of the heat data, the identity or LGU authorization of the signer, or government endorsement. Raw report content, place names, and coordinates remain off-chain with INIT.AI.';

function receipt(overrides: Record<string, unknown> = {}) {
    return {
        schema: 'initai-proof-receipt/v1',
        generatedAt: '2026-12-15T10:00:00.000Z',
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
        verification: {
            mirrorLookup: 'found',
            contractReadback: 'verified',
            integrity: { checked: true, ok: true, issues: [] },
        },
        explorer: {
            transaction: `https://stellar.expert/explorer/testnet/tx/${TX}`,
            contract: `https://stellar.expert/explorer/testnet/contract/${CONTRACT}`,
            wallet: `https://stellar.expert/explorer/testnet/account/${WALLET}`,
        },
        publicVerifyPath: `/verify?hash=${HASH}&network=testnet`,
        previousProofPath: `/verify?hash=${PREV}&network=testnet`,
        trustBoundary: TRUST_BOUNDARY,
        ...overrides,
    };
}

function live(overrides: Record<string, unknown> = {}) {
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
        matchesCurrentContent: true,
        mirrorFound: true,
        contractVerified: true,
        ...overrides,
    };
}

describe('verify-proof CLI arguments', () => {
    it('accepts positional and explicit proof targets', () => {
        expect(parseArgs([HASH]).hash).toBe(HASH);
        expect(parseArgs([`${HASH}.json`]).receipt).toBe(`${HASH}.json`);
        expect(parseArgs(['--hash', HASH, '--network', 'testnet'])).toMatchObject({
            hash: HASH,
            network: 'testnet',
        });
        expect(parseArgs(['--tx', TX, '--json'])).toMatchObject({ tx: TX, json: true });
        expect(parseArgs(['--receipt', 'proof.json', '--offline'])).toMatchObject({
            receipt: 'proof.json',
            offline: true,
        });
        expect(parseArgs(['--all', '--network', 'testnet'])).toMatchObject({
            all: true,
            network: 'testnet',
        });
        expect(parseArgs(['--all', '--out', 'audit.json'])).toMatchObject({
            all: true,
            out: 'audit.json',
        });
        expect(
            parseArgs(['--receipt-dir', 'receipts', '--offline', '--out', 'batch.json']),
        ).toMatchObject({
            receiptDir: 'receipts',
            offline: true,
            out: 'batch.json',
        });
    });

    it('rejects multiple targets and missing option values', () => {
        expect(parseArgs(['--hash', HASH, '--tx', TX]).error).toMatch(/exactly one/i);
        expect(parseArgs([HASH, '--receipt', 'proof.json']).error).toMatch(/exactly one/i);
        expect(parseArgs(['--all', '--hash', HASH]).error).toMatch(/exactly one/i);
        expect(parseArgs(['--receipt-dir', 'receipts', '--hash', HASH]).error).toMatch(
            /exactly one/i,
        );
        expect(parseArgs(['--all', '--offline']).error).toMatch(/offline/i);
        expect(parseArgs(['--all', '--out']).error).toMatch(/missing value/i);
        expect(parseArgs(['--bogus']).error).toMatch(/unknown/i);
        expect(parseArgs([]).error).toMatch(/provide/i);
    });
});

describe('verify-proof batch receipt directory', () => {
    it('validates every JSON receipt in a folder offline and writes an output artifact', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'initai-receipts-'));
        try {
            writeFileSync(join(dir, 'a-valid.json'), JSON.stringify(receipt()), 'utf8');
            writeFileSync(
                join(dir, 'b-tampered.json'),
                JSON.stringify(receipt({ schema: 'initai-proof-receipt/v2' })),
                'utf8',
            );
            writeFileSync(join(dir, 'ignored.txt'), 'not a receipt', 'utf8');
            const out = join(dir, 'batch-summary.json');
            const code = await run([
                '--receipt-dir',
                dir,
                '--offline',
                '--json',
                '--out',
                out,
            ]);
            expect(code).toBe(1);
            const summary = JSON.parse(readFileSync(out, 'utf8'));
            expect(summary).toMatchObject({
                tool: 'scripts/verify-proof.mjs',
                mode: 'batch-receipts-offline',
                ok: false,
                summary: { checked: 2, passed: 1, failed: 1 },
            });
            expect(summary.files.map((file: { file: string }) => file.file)).toEqual([
                'a-valid.json',
                'b-tampered.json',
            ]);
            expect(summary.files[0].ok).toBe(true);
            expect(summary.files[1].ok).toBe(false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('verify-proof receipt validation', () => {
    it('accepts a valid v1 receipt', () => {
        const result = validateReceipt(receipt());
        expect(result.ok).toBe(true);
        expect(result.issues).toEqual([]);
    });

    it('reports tampered fields and broken links', () => {
        const result = validateReceipt(
            receipt({
                schema: 'initai-proof-receipt/v2',
                reportDigest: 'bad',
                contractId: 'bad',
                trustBoundary: '',
                explorer: {
                    transaction: 'https://example.test/tx',
                    contract: 'https://example.test/contract',
                    wallet: 'https://example.test/wallet',
                },
                publicVerifyPath: '/verify?hash=wrong',
            }),
        );
        expect(result.ok).toBe(false);
        expect(result.issues.map((issue: { field: string }) => issue.field)).toEqual(
            expect.arrayContaining([
                'schema',
                'contractId',
                'reportDigest',
                'explorer.transaction',
                'explorer.contract',
                'explorer.wallet',
                'publicVerifyPath',
                'trustBoundary',
            ]),
        );
    });

    it('rejects a revision whose previous digest equals the report digest', () => {
        const result = validateReceipt(receipt({ previousDigest: HASH }));
        expect(result.ok).toBe(false);
        expect(result.issues.some((issue: { field: string }) => issue.field === 'previousDigest')).toBe(
            true,
        );
    });
});

describe('verify-proof live comparison', () => {
    it('passes when the receipt matches the mirror and chain', () => {
        expect(compareReceiptToLive(receipt(), live())).toEqual({
            checked: true,
            ok: true,
            issues: [],
        });
    });

    it('reports wallet, digest, ledger, tx, and readback mismatches', () => {
        const result = compareReceiptToLive(
            receipt(),
            live({
                contractId: 'C' + 'Z'.repeat(55),
                submittingWallet: 'G' + 'D'.repeat(55),
                ledgerSequence: 99,
                transactionHash: 'd'.repeat(64),
                reportDigest: 'e'.repeat(64),
                previousDigest: null,
                mirrorFound: true,
                contractVerified: false,
            }),
        );
        expect(result.ok).toBe(false);
        expect(result.issues.map((issue: { field: string }) => issue.field)).toEqual(
            expect.arrayContaining([
                'contractId',
                'reportDigest',
                'previousDigest',
                'transactionHash',
                'submittingWallet',
                'ledgerSequence',
                'contractReadback',
            ]),
        );
    });
});

describe('verify-proof directory audit comparison', () => {
    const entry = {
        stellarHash: HASH,
        prevHash: PREV,
        txHash: TX,
        contractId: CONTRACT,
        network: 'testnet',
        wallet: WALLET,
        reportId: 22,
        reportTitle: 'Q3 Urban Heat Assessment',
        ledger: 4309716,
        createdAt: '2026-12-17T00:22:59Z',
        matchesCurrentContent: true,
        publicVerifyPath: `/verify?hash=${HASH}&network=testnet`,
        explorerTxUrl: `https://stellar.expert/explorer/testnet/tx/${TX}`,
    };
    const chain = {
        hash: HASH,
        reportId: '22',
        submitter: WALLET,
        ledgerSequence: 4309716,
        recordedAt: 1_797_466_979,
        prevHash: PREV,
    };

    it('passes when a directory entry matches the direct contract record', () => {
        expect(compareDirectoryEntryToChain(entry, chain)).toEqual({ ok: true, issues: [] });
    });

    it('reports every mismatched directory field', () => {
        const result = compareDirectoryEntryToChain(entry, {
            hash: 'e'.repeat(64),
            reportId: '99',
            submitter: 'G' + 'D'.repeat(55),
            ledgerSequence: 99,
            recordedAt: 1,
            prevHash: null,
        });
        expect(result.ok).toBe(false);
        expect(result.issues.map((issue: { field: string }) => issue.field)).toEqual(
            expect.arrayContaining([
                'stellarHash',
                'wallet',
                'reportId',
                'prevHash',
                'ledger',
            ]),
        );
    });

    it('fails when the contract returns no matching proof', () => {
        const result = compareDirectoryEntryToChain(entry, null);
        expect(result.ok).toBe(false);
        expect(result.issues[0].field).toBe('chain');
    });
});
