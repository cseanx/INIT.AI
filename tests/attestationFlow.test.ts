import { describe, expect, it, vi } from 'vitest';
import { TransactionPendingError } from '../src/services/stellar/attestation';
import { classifyAttestationError } from '../src/services/stellar/errors';
import {
    INITIAL_ATTESTATION_FLOW_STATE,
    attestationFlowReducer,
    isAttestationPhaseInFlight,
    runAttestationFlow,
    runRecheckFlow,
    shouldKeepPendingRecovery,
    type AttestationAttemptContext,
    type AttestationFlowAction,
    type AttestationFlowDeps,
} from '../src/services/stellar/flow';
import type { ChainAttestation, XdrPrepareParams } from '../src/types/stellar';

const REPORT_ID = 7;
const WALLET = 'G' + 'B'.repeat(55);
const CONTRACT = 'C' + 'A'.repeat(55);
const HASH = 'a'.repeat(64);
const PREV = 'b'.repeat(64);
const TX = 'c'.repeat(64);

const PREP: XdrPrepareParams = {
    reportId: String(REPORT_ID),
    hash: HASH,
    prevHash: PREV,
    contractId: CONTRACT,
    network: 'testnet',
    function: 'attest',
    args: [],
    fee: '10000',
    timeoutSeconds: 120,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    canonicalPayload: '{"title":"Test"}',
};

const CHAIN: ChainAttestation = {
    hash: HASH,
    reportId: String(REPORT_ID),
    submitter: WALLET,
    ledgerSequence: 321,
    recordedAt: 1_700_000_000,
    prevHash: PREV,
};

function createDeps(overrides: Partial<AttestationFlowDeps> = {}): AttestationFlowDeps {
    return {
        connect: vi.fn(async () => ({ address: WALLET, error: null })),
        createAttempt: vi.fn(async () => 55),
        failAttempt: vi.fn(async () => undefined),
        prepare: vi.fn(async ({ onBeforeSign }) => {
            onBeforeSign();
            return 'signed-xdr';
        }),
        submit: vi.fn(async (_xdr, onPhase, onTxHash) => {
            onPhase('confirming');
            onTxHash(TX);
            return TX;
        }),
        fetchChain: vi.fn(async () => CHAIN),
        persist: vi.fn(async () => undefined),
        networkConfig: () => ({ label: 'Testnet', isMainnet: false }),
        savePending: vi.fn(),
        updatePending: vi.fn(),
        clearPending: vi.fn(),
        onAttemptCreated: vi.fn(),
        onAttemptFailed: vi.fn(),
        onPersisted: vi.fn(),
        onAttemptContext: vi.fn(),
        ...overrides,
    };
}

function createDispatch() {
    const actions: AttestationFlowAction[] = [];
    const dispatch = (action: AttestationFlowAction) => actions.push(action);
    return { actions, dispatch };
}

const REQUEST = {
    reportId: REPORT_ID,
    prep: PREP,
    network: 'testnet' as const,
    walletAddress: WALLET,
};

describe('attestation flow reducer', () => {
    it('moves through the explicit phases to verified and clears errors', () => {
        let state = INITIAL_ATTESTATION_FLOW_STATE;
        state = attestationFlowReducer(state, { type: 'begin' });
        expect(state.phase).toBe('idle');

        for (const phase of [
            'preparing',
            'signing',
            'submitting',
            'confirming',
            'verifying',
        ] as const) {
            state = attestationFlowReducer(state, { type: 'phase', phase });
            expect(state.phase).toBe(phase);
        }

        const result = {
            txHash: TX,
            reportHash: HASH,
            prevHash: PREV,
            wallet: WALLET,
            attemptId: 55,
            chainRecord: CHAIN,
            readback: 'verified' as const,
            persistWarning: null,
        };
        state = attestationFlowReducer(state, { type: 'succeed', result });
        expect(state.phase).toBe('verified');
        expect(state.result).toEqual(result);
        expect(state.chainRecord).toEqual(CHAIN);
        expect(state.error).toBeNull();
    });

    it('records failures, clears on a non-failed phase, and resets', () => {
        const failure = classifyAttestationError('The signature request was declined in your wallet.', {
            networkLabel: 'Testnet',
            isMainnet: false,
        });
        let state = attestationFlowReducer(INITIAL_ATTESTATION_FLOW_STATE, {
            type: 'phase',
            phase: 'signing',
        });
        state = attestationFlowReducer(state, { type: 'fail', failure });
        expect(state.phase).toBe('failed');
        expect(state.error?.code).toBe('USER_DECLINED');
        expect(state.result).toBeNull();

        state = attestationFlowReducer(state, { type: 'phase', phase: 'verifying' });
        expect(state.phase).toBe('verifying');
        expect(state.error).toBeNull();

        state = attestationFlowReducer(state, { type: 'reset' });
        expect(state).toEqual(INITIAL_ATTESTATION_FLOW_STATE);
    });

    it('identifies in-flight phases and recovery-worthy failures', () => {
        expect(isAttestationPhaseInFlight('signing')).toBe(true);
        expect(isAttestationPhaseInFlight('verifying')).toBe(true);
        expect(isAttestationPhaseInFlight('idle')).toBe(false);
        expect(isAttestationPhaseInFlight('verified')).toBe(false);
        expect(isAttestationPhaseInFlight('failed')).toBe(false);

        const ctx = { networkLabel: 'Testnet', isMainnet: false };
        expect(
            shouldKeepPendingRecovery(
                classifyAttestationError('Timed out waiting for Stellar Testnet confirmation.', {
                    ...ctx,
                    txHash: TX,
                }),
            ),
        ).toBe(true);
        expect(
            shouldKeepPendingRecovery(
                classifyAttestationError('Timed out waiting for Stellar Testnet confirmation.', ctx),
            ),
        ).toBe(false);
        expect(
            shouldKeepPendingRecovery(
                classifyAttestationError('The signature request was declined in your wallet.', ctx),
            ),
        ).toBe(false);
        expect(
            shouldKeepPendingRecovery(
                classifyAttestationError('The transaction failed on-chain.', {
                    ...ctx,
                    txHash: TX,
                }),
            ),
        ).toBe(false);
    });
});

describe('runAttestationFlow (mocked dependencies)', () => {
    it('runs the happy revision path and persists prev_hash', async () => {
        const deps = createDeps();
        const { actions, dispatch } = createDispatch();

        const result = await runAttestationFlow(REQUEST, dispatch, deps);

        expect(result).not.toBeNull();
        expect(result?.txHash).toBe(TX);
        expect(result?.prevHash).toBe(PREV);
        expect(result?.readback).toBe('verified');
        expect(result?.persistWarning).toBeNull();
        expect(deps.prepare).toHaveBeenCalledWith(
            expect.objectContaining({
                address: WALLET,
                reportHashHex: HASH,
                reportRef: '7',
                prevHashHex: PREV,
            }),
        );
        expect(deps.savePending).toHaveBeenCalledWith(
            expect.objectContaining({
                reportId: REPORT_ID,
                network: 'testnet',
                reportHash: HASH,
                prevHash: PREV,
                txHash: null,
                attemptId: 55,
            }),
        );
        expect(deps.updatePending).toHaveBeenCalledWith('testnet', REPORT_ID, {
            txHash: TX,
            attemptId: 55,
        });
        expect(deps.clearPending).toHaveBeenCalledWith('testnet', REPORT_ID);
        expect(deps.persist).toHaveBeenCalledWith(
            expect.objectContaining({
                txHash: TX,
                recovered: false,
            }),
        );
        expect(deps.onPersisted).toHaveBeenCalled();
        expect(actions.map((action) => action.type)).toEqual([
            'begin',
            'phase',
            'phase',
            'phase',
            'phase',
            'phase',
            'succeed',
        ]);
        expect(
            actions
                .filter((action): action is Extract<AttestationFlowAction, { type: 'phase' }> => action.type === 'phase')
                .map((action) => action.phase),
        ).toEqual(['preparing', 'signing', 'submitting', 'confirming', 'verifying']);
    });

    it('connects a wallet when none is supplied', async () => {
        const deps = createDeps();
        const { dispatch } = createDispatch();
        const result = await runAttestationFlow(
            { ...REQUEST, walletAddress: null },
            dispatch,
            deps,
        );
        expect(deps.connect).toHaveBeenCalledTimes(1);
        expect(deps.prepare).toHaveBeenCalledWith(
            expect.objectContaining({ address: WALLET }),
        );
        expect(result?.wallet).toBe(WALLET);
    });

    it('maps a missing wallet without starting a pending record', async () => {
        const deps = createDeps({
            connect: vi.fn(async () => ({ address: null, error: 'No wallet found.' })),
        });
        const { actions, dispatch } = createDispatch();
        const result = await runAttestationFlow(
            { ...REQUEST, walletAddress: null },
            dispatch,
            deps,
        );
        expect(result).toBeNull();
        const fail = actions[actions.length - 1];
        expect(fail.type).toBe('fail');
        if (fail.type === 'fail') {
            expect(fail.failure.code).toBe('WALLET_UNAVAILABLE');
        }
        expect(deps.savePending).not.toHaveBeenCalled();
        expect(deps.clearPending).not.toHaveBeenCalled();
    });

    it('maps a declined signature and clears the pending record', async () => {
        const deps = createDeps({
            prepare: vi.fn(async () => {
                throw new Error('User rejected the request');
            }),
        });
        const { actions, dispatch } = createDispatch();
        const result = await runAttestationFlow(REQUEST, dispatch, deps);

        expect(result).toBeNull();
        const fail = actions[actions.length - 1];
        expect(fail.type).toBe('fail');
        if (fail.type === 'fail') {
            expect(fail.failure.kind).toBe('declined');
            expect(fail.failure.code).toBe('USER_DECLINED');
            expect(fail.failure.submittedMayConfirm).toBe(false);
        }
        expect(deps.failAttempt).toHaveBeenCalledWith(
            REPORT_ID,
            55,
            expect.objectContaining({ code: 'USER_DECLINED' }),
        );
        expect(deps.savePending).toHaveBeenCalled();
        expect(deps.clearPending).toHaveBeenCalledWith('testnet', REPORT_ID);
        expect(deps.persist).not.toHaveBeenCalled();
    });

    it('maps a duplicate-digest simulation failure', async () => {
        const deps = createDeps({
            prepare: vi.fn(async () => {
                throw new Error(
                    'This report has already been verified on Stellar Testnet. Each report version can only be attested once — edit the report to create a new version to verify.',
                );
            }),
        });
        const { actions, dispatch } = createDispatch();
        const result = await runAttestationFlow(REQUEST, dispatch, deps);
        expect(result).toBeNull();
        const fail = actions[actions.length - 1];
        expect(fail.type).toBe('fail');
        if (fail.type === 'fail') {
            expect(fail.failure.code).toBe('DUPLICATE_HASH');
        }
        expect(deps.clearPending).toHaveBeenCalled();
        expect(deps.persist).not.toHaveBeenCalled();
    });

    it('maps expired time bounds before submission and clears the pending record', async () => {
        const deps = createDeps({
            submit: vi.fn(async () => {
                throw new Error(
                    "The signed transaction's time bounds expired before Stellar Testnet accepted it (txTooLate).",
                );
            }),
        });
        const { actions, dispatch } = createDispatch();
        const result = await runAttestationFlow(REQUEST, dispatch, deps);

        expect(result).toBeNull();
        const fail = actions[actions.length - 1];
        expect(fail.type).toBe('fail');
        if (fail.type === 'fail') {
            expect(fail.failure.kind).toBe('expired');
            expect(fail.failure.code).toBe('TX_EXPIRED');
            expect(fail.failure.submittedMayConfirm).toBe(false);
            expect(fail.failure.txHash).toBeNull();
        }
        expect(deps.failAttempt).toHaveBeenCalledWith(
            REPORT_ID,
            55,
            expect.objectContaining({ code: 'TX_EXPIRED' }),
        );
        expect(deps.clearPending).toHaveBeenCalledWith('testnet', REPORT_ID);
        expect(deps.updatePending).not.toHaveBeenCalledWith(
            'testnet',
            REPORT_ID,
            expect.objectContaining({ txHash: TX }),
        );
        expect(deps.persist).not.toHaveBeenCalled();
    });

    it('keeps the pending record and tx hash on confirmation timeout', async () => {
        const deps = createDeps({
            submit: vi.fn(async (_xdr, _onPhase, onTxHash) => {
                onTxHash(TX);
                throw new TransactionPendingError(
                    'Timed out waiting for Stellar Testnet confirmation.',
                    TX,
                    'timeout',
                );
            }),
        });
        const { actions, dispatch } = createDispatch();
        const result = await runAttestationFlow(REQUEST, dispatch, deps);

        expect(result).toBeNull();
        const fail = actions[actions.length - 1];
        expect(fail.type).toBe('fail');
        if (fail.type === 'fail') {
            expect(fail.failure.code).toBe('CONFIRMATION_TIMEOUT');
            expect(fail.failure.txHash).toBe(TX);
            expect(fail.failure.submittedMayConfirm).toBe(true);
        }
        expect(deps.updatePending).toHaveBeenCalledWith('testnet', REPORT_ID, {
            txHash: TX,
            attemptId: 55,
        });
        expect(deps.clearPending).not.toHaveBeenCalled();
        expect(deps.failAttempt).toHaveBeenCalledWith(
            REPORT_ID,
            55,
            expect.objectContaining({ code: 'CONFIRMATION_TIMEOUT' }),
        );
    });

    it('keeps the pending record when the off-chain mirror save fails', async () => {
        const deps = createDeps({
            persist: vi.fn(async () => {
                throw new Error('database unavailable');
            }),
        });
        const { dispatch } = createDispatch();
        const result = await runAttestationFlow(REQUEST, dispatch, deps);

        expect(result?.persistWarning).toBe('database unavailable');
        expect(result?.readback).toBe('verified');
        expect(deps.updatePending).toHaveBeenCalledWith('testnet', REPORT_ID, {
            txHash: TX,
            attemptId: 55,
        });
        expect(deps.clearPending).not.toHaveBeenCalled();
    });

    it('discloses when the on-chain readback is unavailable', async () => {
        const deps = createDeps({
            fetchChain: vi.fn(async () => null),
        });
        const { dispatch } = createDispatch();
        const result = await runAttestationFlow(REQUEST, dispatch, deps);

        expect(result?.readback).toBe('unavailable');
        expect(result?.chainRecord).toBeNull();
        expect(result?.txHash).toBe(TX);
        expect(deps.clearPending).toHaveBeenCalled();
    });
});

describe('runRecheckFlow (mocked dependencies)', () => {
    const context: AttestationAttemptContext = {
        request: {
            ...REQUEST,
            network: 'testnet',
        },
        address: WALLET,
        network: 'testnet',
        attemptId: 55,
    };

    it('recovers a timed-out proof and persists it without a new signature', async () => {
        const deps = createDeps();
        const { actions, dispatch } = createDispatch();
        const result = await runRecheckFlow(context, TX, dispatch, deps);

        expect(result?.readback).toBe('verified');
        expect(result?.wallet).toBe(WALLET);
        expect(result?.prevHash).toBe(PREV);
        expect(deps.prepare).not.toHaveBeenCalled();
        expect(deps.submit).not.toHaveBeenCalled();
        expect(deps.persist).toHaveBeenCalledWith(
            expect.objectContaining({ recovered: true, txHash: TX }),
        );
        expect(deps.clearPending).toHaveBeenCalledWith('testnet', REPORT_ID);
        expect(actions[0]).toEqual({ type: 'phase', phase: 'verifying' });
        expect(actions[actions.length - 1]?.type).toBe('succeed');
    });

    it('stays in the timeout state while the proof is not visible yet', async () => {
        const deps = createDeps({
            fetchChain: vi.fn(async () => null),
        });
        const { actions, dispatch } = createDispatch();
        const result = await runRecheckFlow(context, TX, dispatch, deps);

        expect(result).toBeNull();
        const fail = actions[actions.length - 1];
        expect(fail.type).toBe('fail');
        if (fail.type === 'fail') {
            expect(fail.failure.code).toBe('CONFIRMATION_TIMEOUT');
            expect(fail.failure.txHash).toBe(TX);
            expect(fail.failure.submittedMayConfirm).toBe(true);
        }
        expect(deps.persist).not.toHaveBeenCalled();
        expect(deps.clearPending).not.toHaveBeenCalled();
    });
});
