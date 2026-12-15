/* ==========================
   useStellarAttestation
   React binding for the shared attestation flow state machine. One hook drives
   every "Verify on Stellar" surface (Reports modal + report-detail panel):

     idle -> connecting -> preparing -> signing -> submitting
          -> confirming -> verifying -> verified | failed

   The pure state machine + flow runner live in services/stellar/flow.ts so
   transitions and failure paths are unit-testable with mocked dependencies.
   This hook supplies the real API, wallet, chain and browser-storage calls.
========================== */

import { useCallback, useReducer, useRef } from 'react';
import { api } from '../services/api';
import {
    STELLAR_ENABLED,
    getActiveNetwork,
    getNetworkConfig,
} from '../services/stellar/client';
import {
    fetchChainAttestation,
    prepareSignedAttestation,
    submitSignedAttestation,
} from '../services/stellar/attestation';
import type { AttestationFailure } from '../services/stellar/errors';
import { notifyTransactionsChanged } from '../services/stellar/events';
import {
    INITIAL_ATTESTATION_FLOW_STATE,
    attestationFlowReducer,
    runAttestationFlow,
    runRecheckFlow,
    type AttestRequest,
    type AttestationAttemptContext,
    type AttestationFlowDeps,
} from '../services/stellar/flow';
import {
    clearPendingAttestation,
    savePendingAttestation,
    updatePendingAttestation,
} from '../services/stellar/pending';
import type {
    AttestationPhase,
    AttestationResult,
    ChainAttestation,
} from '../types/stellar';
import { useStellarWallet } from './useStellarWallet';

export type { AttestRequest };

export interface UseStellarAttestation {
    enabled: boolean;
    phase: AttestationPhase;
    /** Structured failure when phase === 'failed'. */
    error: AttestationFailure | null;
    /** Set once the flow reaches `verified`. */
    result: AttestationResult | null;
    /** Chain record when it could be read back (best-effort). */
    chainRecord: ChainAttestation | null;
    attest: (request: AttestRequest) => Promise<AttestationResult | null>;
    /** Re-read verify(hash) after a timeout without asking for a new signature. */
    recheckConfirmation: () => Promise<AttestationResult | null>;
    reset: () => void;
}

export function useStellarAttestation(): UseStellarAttestation {
    const wallet = useStellarWallet();
    const [state, dispatch] = useReducer(
        attestationFlowReducer,
        INITIAL_ATTESTATION_FLOW_STATE,
    );
    const lastAttemptRef = useRef<AttestationAttemptContext | null>(null);

    const buildDeps = useCallback(
        (): AttestationFlowDeps => ({
            connect: async () => {
                const address = await wallet.connect();
                return { address, error: wallet.error };
            },
            createAttempt: async (reportId, signer, network) => {
                try {
                    const attempt = await api.reports.createAttestationAttempt(reportId, {
                        wallet: signer,
                        network,
                    });
                    return attempt.id;
                } catch {
                    return null;
                }
            },
            failAttempt: async (reportId, attemptId, failure) => {
                await api.reports.failAttestationAttempt(reportId, attemptId, {
                    errorCode: failure.code,
                    errorMessage: failure.message,
                });
            },
            prepare: (opts) => prepareSignedAttestation(opts),
            submit: (signedXdr, onPhase, onTxHash) =>
                submitSignedAttestation(signedXdr, onPhase, onTxHash),
            fetchChain: (hash, address, network, contractId) =>
                fetchChainAttestation(hash, address, network, contractId),
            persist: async ({
                reportId,
                prep,
                network,
                address,
                attemptId,
                txHash,
                recovered,
            }) => {
                await api.reports.recordAttestation(reportId, {
                    reportHash: prep.hash,
                    prevHash: prep.prevHash ?? undefined,
                    txHash,
                    contractId: prep.contractId,
                    network,
                    wallet: address,
                    attemptId,
                    meta: {
                        source: 'web',
                        prevHash: prep.prevHash ?? null,
                        ...(recovered ? { recovered: true } : {}),
                    },
                });
            },
            networkConfig: (network) => {
                const config = getNetworkConfig(network);
                return { label: config.label, isMainnet: config.isMainnet };
            },
            savePending: (input) => {
                savePendingAttestation(input);
            },
            updatePending: (network, reportId, patch) => {
                updatePendingAttestation(network, reportId, patch);
            },
            clearPending: (network, reportId) => {
                clearPendingAttestation(network, reportId);
            },
            onAttemptCreated: notifyTransactionsChanged,
            onAttemptFailed: notifyTransactionsChanged,
            onPersisted: notifyTransactionsChanged,
            onAttemptContext: (context) => {
                lastAttemptRef.current = context;
            },
        }),
        [wallet],
    );

    const attest = useCallback(
        async (request: AttestRequest): Promise<AttestationResult | null> => {
            if (!STELLAR_ENABLED) return null;
            lastAttemptRef.current = null;
            const resolved: AttestRequest = {
                ...request,
                network: request.network ?? getActiveNetwork(),
            };
            return runAttestationFlow(resolved, dispatch, buildDeps());
        },
        [buildDeps],
    );

    const recheckConfirmation = useCallback(async (): Promise<AttestationResult | null> => {
        const last = lastAttemptRef.current;
        const txHash = state.error?.txHash ?? null;
        if (!last || !txHash) return null;
        return runRecheckFlow(last, txHash, dispatch, buildDeps());
    }, [state.error?.txHash, buildDeps]);

    const reset = useCallback((): void => {
        lastAttemptRef.current = null;
        dispatch({ type: 'reset' });
    }, []);

    return {
        enabled: STELLAR_ENABLED,
        phase: state.phase,
        error: state.error,
        result: state.result,
        chainRecord: state.chainRecord,
        attest,
        recheckConfirmation,
        reset,
    };
}
