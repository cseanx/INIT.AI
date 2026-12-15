import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingAttestation } from '../src/services/stellar/pending';

const mocks = vi.hoisted(() => ({
    recordAttestation: vi.fn(),
    fetchChainAttestation: vi.fn(),
    clearPendingAttestation: vi.fn(),
}));

vi.mock('../src/services/api', () => ({
    api: {
        reports: {
            recordAttestation: mocks.recordAttestation,
        },
    },
}));

vi.mock('../src/services/stellar/attestation', () => ({
    fetchChainAttestation: mocks.fetchChainAttestation,
}));

vi.mock('../src/services/stellar/pending', () => ({
    clearPendingAttestation: mocks.clearPendingAttestation,
}));

import { recoverPendingAttestation } from '../src/services/stellar/pendingRecovery';

const HASH = 'a'.repeat(64);
const TX = 'b'.repeat(64);
const WALLET = 'G' + 'B'.repeat(55);
const CONTRACT = 'C' + 'A'.repeat(55);

const pending: PendingAttestation = {
    version: 1,
    reportId: 7,
    network: 'testnet',
    wallet: WALLET,
    contractId: CONTRACT,
    reportHash: HASH,
    prevHash: null,
    txHash: TX,
    attemptId: 55,
    startedAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:05.000Z',
};

const chainRecord = {
    hash: HASH,
    reportId: '7',
    submitter: WALLET,
    ledgerSequence: 321,
    recordedAt: 1_700_000_000,
    prevHash: null,
};

beforeEach(() => {
    vi.clearAllMocks();
});

describe('recoverPendingAttestation', () => {
    it('saves the recovered proof and clears the pending record', async () => {
        mocks.fetchChainAttestation.mockResolvedValue(chainRecord);
        mocks.recordAttestation.mockResolvedValue({});

        const result = await recoverPendingAttestation(pending);

        expect(result).toEqual({ status: 'recovered', ledgerSequence: 321 });
        expect(mocks.fetchChainAttestation).toHaveBeenCalledWith(
            HASH,
            WALLET,
            'testnet',
            CONTRACT,
        );
        expect(mocks.recordAttestation).toHaveBeenCalledWith(
            7,
            expect.objectContaining({
                reportHash: HASH,
                txHash: TX,
                contractId: CONTRACT,
                wallet: WALLET,
                attemptId: 55,
                meta: expect.objectContaining({ recovered: true }),
            }),
        );
        expect(mocks.clearPendingAttestation).toHaveBeenCalledWith('testnet', 7);
    });

    it('stays pending while the proof is not visible on-chain', async () => {
        mocks.fetchChainAttestation.mockResolvedValue(null);

        const result = await recoverPendingAttestation(pending);

        expect(result.status).toBe('pending');
        if (result.status === 'pending') {
            expect(result.message).toMatch(/has not shown this proof yet/i);
        }
        expect(mocks.recordAttestation).not.toHaveBeenCalled();
        expect(mocks.clearPendingAttestation).not.toHaveBeenCalled();
    });

    it('reports an RPC readback failure without persisting or clearing', async () => {
        mocks.fetchChainAttestation.mockRejectedValue(new Error('RPC unreachable'));

        const result = await recoverPendingAttestation(pending);

        expect(result).toEqual({ status: 'error', message: 'RPC unreachable' });
        expect(mocks.recordAttestation).not.toHaveBeenCalled();
        expect(mocks.clearPendingAttestation).not.toHaveBeenCalled();
    });

    it('stays pending when the proof exists but no tx hash was recorded', async () => {
        mocks.fetchChainAttestation.mockResolvedValue(chainRecord);

        const result = await recoverPendingAttestation({ ...pending, txHash: null });

        expect(result.status).toBe('pending');
        if (result.status === 'pending') {
            expect(result.message).toMatch(/transaction hash was not saved/i);
        }
        expect(mocks.recordAttestation).not.toHaveBeenCalled();
        expect(mocks.clearPendingAttestation).not.toHaveBeenCalled();
    });

    it('keeps the pending record when saving the proof fails', async () => {
        mocks.fetchChainAttestation.mockResolvedValue(chainRecord);
        mocks.recordAttestation.mockRejectedValue(new Error('Report hash mismatch'));

        const result = await recoverPendingAttestation(pending);

        expect(result).toEqual({ status: 'error', message: 'Report hash mismatch' });
        expect(mocks.clearPendingAttestation).not.toHaveBeenCalled();
    });
});
