/* ==========================
   ATTESTATION FLOW STATE MACHINE
   Pure reducer + dependency-injected flow runner for the wallet attestation
   pipeline. The React hook wraps this with the real API/wallet/storage calls,
   while unit tests exercise every transition and failure path with mocks.
========================== */

import type { StellarNetwork } from './client';
import { TransactionPendingError } from './attestation';
import {
    classifyAttestationError,
    type AttestationFailure,
} from './errors';
import type { PendingAttestationInput } from './pending';
import { normalizeWalletError } from './wallet';
import type {
    AttestationPhase,
    AttestationResult,
    ChainAttestation,
    XdrPrepareParams,
} from '../../types/stellar';

export interface AttestationFlowState {
    phase: AttestationPhase;
    error: AttestationFailure | null;
    result: AttestationResult | null;
    chainRecord: ChainAttestation | null;
}

export const INITIAL_ATTESTATION_FLOW_STATE: AttestationFlowState = {
    phase: 'idle',
    error: null,
    result: null,
    chainRecord: null,
};

export type AttestationFlowAction =
    | { type: 'reset' }
    | { type: 'begin' }
    | { type: 'phase'; phase: AttestationPhase }
    | { type: 'fail'; failure: AttestationFailure }
    | { type: 'succeed'; result: AttestationResult };

export function attestationFlowReducer(
    state: AttestationFlowState,
    action: AttestationFlowAction,
): AttestationFlowState {
    switch (action.type) {
        case 'reset':
        case 'begin':
            return INITIAL_ATTESTATION_FLOW_STATE;
        case 'phase':
            return {
                ...state,
                phase: action.phase,
                error: action.phase === 'failed' ? state.error : null,
            };
        case 'fail':
            return {
                phase: 'failed',
                error: action.failure,
                result: null,
                chainRecord: null,
            };
        case 'succeed':
            return {
                phase: 'verified',
                error: null,
                result: action.result,
                chainRecord: action.result.chainRecord,
            };
        default:
            return state;
    }
}

export function isAttestationPhaseInFlight(phase: AttestationPhase): boolean {
    return (
        phase === 'connecting' ||
        phase === 'preparing' ||
        phase === 'signing' ||
        phase === 'submitting' ||
        phase === 'confirming' ||
        phase === 'verifying'
    );
}

/** True when a failure happened after submission and may still confirm. */
export function shouldKeepPendingRecovery(failure: AttestationFailure): boolean {
    return failure.submittedMayConfirm && !!failure.txHash;
}

export interface AttestRequest {
    /** Numeric INIT.AI report id (also the on-chain report reference). */
    reportId: number;
    /** Server-authoritative parameters from GET /api/reports/{id}/xdr-prepare. */
    prep: XdrPrepareParams;
    /** Active runtime network (defaults to the global selection). */
    network?: StellarNetwork;
    /** Currently connected wallet; when omitted the flow opens the wallet modal. */
    walletAddress?: string | null;
}

export interface ResolvedAttestRequest extends AttestRequest {
    network: StellarNetwork;
}

export interface AttestationAttemptContext {
    request: ResolvedAttestRequest;
    address: string;
    network: StellarNetwork;
    attemptId: number | null;
}

export interface AttestationFlowDeps {
    /** Open the wallet picker and return an address, or null with an error message. */
    connect: () => Promise<{ address: string | null; error: string | null }>;
    createAttempt: (
        reportId: number,
        wallet: string,
        network: StellarNetwork,
    ) => Promise<number | null>;
    failAttempt: (
        reportId: number,
        attemptId: number,
        failure: AttestationFailure,
    ) => Promise<void>;
    prepare: (opts: {
        address: string;
        reportHashHex: string;
        reportRef: string;
        prevHashHex: string | null;
        onBeforeSign: () => void;
    }) => Promise<string>;
    submit: (
        signedXdr: string,
        onPhase: (phase: 'submitting' | 'confirming') => void,
        onTxHash: (hash: string) => void,
    ) => Promise<string>;
    fetchChain: (
        hash: string,
        address: string,
        network: StellarNetwork,
        contractId: string,
    ) => Promise<ChainAttestation | null>;
    persist: (args: {
        reportId: number;
        prep: XdrPrepareParams;
        network: StellarNetwork;
        address: string;
        attemptId: number | null;
        txHash: string;
        recovered: boolean;
    }) => Promise<void>;
    networkConfig: (network: StellarNetwork) => { label: string; isMainnet: boolean };
    savePending: (input: PendingAttestationInput) => void;
    updatePending: (
        network: StellarNetwork,
        reportId: number,
        patch: { txHash?: string | null; attemptId?: number | null },
    ) => void;
    clearPending: (network: StellarNetwork, reportId: number) => void;
    onAttemptCreated?: () => void;
    onAttemptFailed?: () => void;
    onPersisted?: () => void;
    onAttemptContext?: (context: AttestationAttemptContext) => void;
}

type Dispatch = (action: AttestationFlowAction) => void;

async function completeVerification(
    args: {
        request: ResolvedAttestRequest;
        address: string;
        network: StellarNetwork;
        attemptId: number | null;
        txHash: string;
        record: ChainAttestation | null;
        recovered: boolean;
    },
    dispatch: Dispatch,
    deps: AttestationFlowDeps,
): Promise<AttestationResult> {
    const { request, address, network, attemptId, txHash, record, recovered } = args;
    const { prep, reportId } = request;

    let persistWarning: string | null = null;
    try {
        await deps.persist({
            reportId,
            prep,
            network,
            address,
            attemptId,
            txHash,
            recovered,
        });
        deps.onPersisted?.();
    } catch (err) {
        // Chain confirmation is the source of truth; a database hiccup is
        // surfaced as a warning, not a failed verification.
        persistWarning = err instanceof Error ? err.message : String(err);
    }

    // Keep the browser recovery record only when the off-chain mirror did not
    // save, so the user can retry saving from the pending banner.
    if (persistWarning) {
        deps.updatePending(network, reportId, { txHash, attemptId });
    } else {
        deps.clearPending(network, reportId);
    }

    const result: AttestationResult = {
        txHash,
        reportHash: prep.hash,
        prevHash: prep.prevHash,
        wallet: address,
        attemptId,
        chainRecord: record,
        readback: record ? 'verified' : 'unavailable',
        persistWarning,
    };
    dispatch({ type: 'succeed', result });
    return result;
}

/**
 * Execute one attestation attempt. Returns the result on success, or null
 * after dispatching a structured failure. Never signs on behalf of the user.
 */
export async function runAttestationFlow(
    request: AttestRequest,
    dispatch: Dispatch,
    deps: AttestationFlowDeps,
): Promise<AttestationResult | null> {
    dispatch({ type: 'begin' });
    const resolvedRequest: ResolvedAttestRequest = {
        ...request,
        network: request.network ?? 'testnet',
    };
    const { prep, reportId, network } = resolvedRequest;
    const networkConfig = deps.networkConfig(network);
    let attemptId: number | null = null;
    let pendingSaved = false;

    try {
        let address = request.walletAddress ?? null;
        if (!address) {
            dispatch({ type: 'phase', phase: 'connecting' });
            const connected = await deps.connect();
            if (!connected.address) {
                throw new Error(connected.error ?? 'Could not connect to your Stellar wallet.');
            }
            address = connected.address;
        }
        const signer = address;

        // Ledger tracking: record the pending attempt before signing.
        // Best-effort — tracking must never block the attestation.
        dispatch({ type: 'phase', phase: 'preparing' });
        try {
            attemptId = await deps.createAttempt(reportId, signer, network);
            deps.onAttemptCreated?.();
        } catch {
            attemptId = null;
        }

        deps.onAttemptContext?.({
            request: resolvedRequest,
            address: signer,
            network,
            attemptId,
        });

        // Browser recovery record: lets the user re-check confirmation after a
        // refresh, closed tab, or timeout without re-signing.
        deps.savePending({
            reportId,
            network,
            wallet: signer,
            contractId: prep.contractId,
            reportHash: prep.hash,
            prevHash: prep.prevHash,
            txHash: null,
            attemptId,
        });
        pendingSaved = true;

        const signedXdr = await deps.prepare({
            address: signer,
            reportHashHex: prep.hash,
            reportRef: String(reportId),
            prevHashHex: prep.prevHash,
            onBeforeSign: () => dispatch({ type: 'phase', phase: 'signing' }),
        });

        dispatch({ type: 'phase', phase: 'submitting' });
        const txHash = await deps.submit(
            signedXdr,
            (phase) => dispatch({ type: 'phase', phase }),
            (hash) => deps.updatePending(network, reportId, { txHash: hash, attemptId }),
        );

        // Contract-verification readback: success is only claimed after
        // verify(hash) returns the record (or the UI discloses it could not be
        // read back).
        dispatch({ type: 'phase', phase: 'verifying' });
        const record = await deps.fetchChain(prep.hash, signer, network, prep.contractId).catch(
            () => null,
        );
        return await completeVerification(
            {
                request: resolvedRequest,
                address: signer,
                network,
                attemptId,
                txHash,
                record,
                recovered: false,
            },
            dispatch,
            deps,
        );
    } catch (err) {
        const pending = err instanceof TransactionPendingError ? err : null;
        const normalized = pending ? pending : normalizeWalletError(err);
        const failure = classifyAttestationError(normalized.message, {
            networkLabel: networkConfig.label,
            isMainnet: networkConfig.isMainnet,
            txHash: pending?.txHash ?? null,
        });
        if (attemptId !== null) {
            void deps.failAttempt(reportId, attemptId, failure).then(
                () => deps.onAttemptFailed?.(),
                () => undefined,
            );
        }
        if (pendingSaved) {
            if (shouldKeepPendingRecovery(failure)) {
                deps.updatePending(network, reportId, {
                    txHash: failure.txHash,
                    attemptId,
                });
            } else {
                deps.clearPending(network, reportId);
            }
        }
        dispatch({ type: 'fail', failure });
        return null;
    }
}

/**
 * Re-check a previously timed-out submission via verify(hash). On success the
 * proof is persisted and the pending recovery record is cleared.
 */
export async function runRecheckFlow(
    context: AttestationAttemptContext,
    txHash: string,
    dispatch: Dispatch,
    deps: AttestationFlowDeps,
): Promise<AttestationResult | null> {
    const networkConfig = deps.networkConfig(context.network);
    dispatch({ type: 'phase', phase: 'verifying' });

    const record = await deps
        .fetchChain(
            context.request.prep.hash,
            context.address,
            context.network,
            context.request.prep.contractId,
        )
        .catch(() => null);

    if (!record) {
        const failure: AttestationFailure = {
            kind: 'timeout',
            code: 'CONFIRMATION_TIMEOUT',
            message: 'The transaction is still not visible in the contract readback.',
            guidance: `Stellar ${networkConfig.label} has not shown this proof yet. Wait a moment, check the transaction in Stellar Expert, then re-check again.`,
            submittedMayConfirm: true,
            txHash,
        };
        dispatch({ type: 'fail', failure });
        return null;
    }

    return completeVerification(
        {
            request: context.request,
            address: context.address,
            network: context.network,
            attemptId: context.attemptId,
            txHash,
            record,
            recovered: true,
        },
        dispatch,
        deps,
    );
}
