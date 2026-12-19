import { describe, expect, it } from 'vitest';
import {
    classifyAttestationError,
    isExpiredTimeBoundsError,
} from '../src/services/stellar/errors';

const ctx = { networkLabel: 'Testnet', isMainnet: false };
const mainnet = { networkLabel: 'Mainnet', isMainnet: true };

describe('classifyAttestationError', () => {
    it('maps a declined signature to USER_DECLINED with no submitted tx', () => {
        const failure = classifyAttestationError(
            'The signature request was declined in your wallet.',
            ctx,
        );
        expect(failure.kind).toBe('declined');
        expect(failure.code).toBe('USER_DECLINED');
        expect(failure.submittedMayConfirm).toBe(false);
        expect(failure.txHash).toBeNull();
    });

    it('maps a missing or locked wallet', () => {
        const failure = classifyAttestationError(
            'Your Stellar wallet is not installed, locked, or unavailable in this browser.',
            ctx,
        );
        expect(failure.kind).toBe('no-wallet');
        expect(failure.code).toBe('WALLET_UNAVAILABLE');
        expect(failure.guidance).toMatch(/connect it from the header/i);
    });

    it('maps a wrong-network rejection', () => {
        const failure = classifyAttestationError(
            'Your wallet is set to the wrong network. Switch it to Testnet and try again.',
            ctx,
        );
        expect(failure.kind).toBe('wrong-network');
        expect(failure.code).toBe('WRONG_NETWORK');
    });

    it('maps insufficient balance differently for Testnet and Mainnet', () => {
        const testnet = classifyAttestationError(
            'Insufficient Testnet XLM for the network fee.',
            ctx,
        );
        const main = classifyAttestationError(
            'Insufficient XLM for the network fee and storage reserve.',
            mainnet,
        );
        expect(testnet.code).toBe('INSUFFICIENT_BALANCE');
        expect(testnet.guidance).toMatch(/friendbot/i);
        expect(main.guidance).toMatch(/real XLM/i);
    });

    it('keeps the tx hash and may-confirm flag on confirmation timeouts', () => {
        const failure = classifyAttestationError(
            'Timed out waiting for Stellar Testnet confirmation — the network may be slow.',
            { ...ctx, txHash: 'abc123' },
        );
        expect(failure.kind).toBe('timeout');
        expect(failure.code).toBe('CONFIRMATION_TIMEOUT');
        expect(failure.submittedMayConfirm).toBe(true);
        expect(failure.txHash).toBe('abc123');
        expect(failure.guidance).toMatch(/still confirm/i);
    });

    it('maps expired time bounds to TX_EXPIRED without pending recovery', () => {
        const failure = classifyAttestationError(
            "The signed transaction's time bounds expired before Stellar Testnet accepted it (txTooLate).",
            ctx,
        );
        expect(failure.kind).toBe('expired');
        expect(failure.code).toBe('TX_EXPIRED');
        expect(failure.submittedMayConfirm).toBe(false);
        expect(failure.txHash).toBeNull();
        expect(failure.guidance).toMatch(/fresh transaction/i);
    });

    it('detects txTooLate, timebounds and expired messages without catching timeouts', () => {
        expect(isExpiredTimeBoundsError('sendTransaction failed: txTooLate')).toBe(true);
        expect(isExpiredTimeBoundsError('transaction timebounds have expired')).toBe(true);
        expect(isExpiredTimeBoundsError('The transaction expired before submission')).toBe(true);
        expect(isExpiredTimeBoundsError('Timed out waiting for Stellar Testnet confirmation')).toBe(false);
        expect(isExpiredTimeBoundsError('Could not reach Stellar Testnet (RPC error)')).toBe(false);
    });

    it('maps contract revision errors to stable codes', () => {
        const unknownPrev = classifyAttestationError(
            'The previous version has not been attested yet — attest the previous version first.',
            ctx,
        );
        const mismatch = classifyAttestationError(
            'The previous hash belongs to a different report — revisions must link within the same report.',
            ctx,
        );
        expect(unknownPrev.code).toBe('UNKNOWN_PREV');
        expect(mismatch.code).toBe('REPORT_MISMATCH');
    });

    it('maps duplicate digests before generic rejection wording', () => {
        const failure = classifyAttestationError(
            'This report has already been verified on Stellar Testnet. Each report version can only be attested once.',
            ctx,
        );
        expect(failure.kind).toBe('duplicate');
        expect(failure.code).toBe('DUPLICATE_HASH');
    });

    it('maps simulation and RPC failures without suggesting nothing was submitted', () => {
        const sim = classifyAttestationError(
            'The attestation transaction could not be simulated on Stellar Testnet.',
            ctx,
        );
        const rpc = classifyAttestationError(
            'Could not reach the Stellar Testnet network (RPC error).',
            ctx,
        );
        expect(sim.code).toBe('SIMULATION_FAILED');
        expect(rpc.code).toBe('RPC_UNREACHABLE');
        expect(rpc.submittedMayConfirm).toBe(false);
    });

    it('maps an on-chain failure as TX_REJECTED with the hash kept', () => {
        const failure = classifyAttestationError(
            'The attestation transaction was included in a ledger but failed on-chain.',
            { ...ctx, txHash: 'deadbeef' },
        );
        expect(failure.kind).toBe('tx-failed');
        expect(failure.code).toBe('TX_REJECTED');
        expect(failure.txHash).toBe('deadbeef');
        expect(failure.submittedMayConfirm).toBe(false);
    });

    it('falls back to UNKNOWN with safe guidance', () => {
        const failure = classifyAttestationError(new Error('something unexpected'), ctx);
        expect(failure.code).toBe('UNKNOWN');
        expect(failure.guidance).toMatch(/nothing was written/i);
    });
});
