/* ==========================
   useStellarAttestation
   One shared wallet-signing state machine for every "Verify on Stellar"
   surface (Reports modal + report-detail panel):

     idle -> connecting -> preparing -> signing -> submitting
          -> confirming -> verifying -> verified | failed

   Inputs come from useAttestationPreparation (server-authoritative hash +
   prev_hash + contract). The hook records a pending attempt before signing,
   closes it as failed on rejection/timeout, persists the confirmed proof
   off-chain after readback, and never signs on behalf of the user.

   Failures are classified into stable codes + recovery guidance. When a
   transaction was submitted but not observed as confirmed in time, the hash
   is preserved so the UI can link to Stellar Expert and re-check verify(hash)
   before inviting a retry.
========================== */

import { useCallback, useRef, useState } from 'react';
import { api } from '../services/api';
import {
    STELLAR_ENABLED,
    getActiveNetwork,
    getNetworkConfig,
    type StellarNetwork,
} from '../services/stellar/client';
import {
    TransactionPendingError,
    fetchChainAttestation,
    prepareSignedAttestation,
    submitSignedAttestation,
} from '../services/stellar/attestation';
import {
    classifyAttestationError,
    type AttestationFailure,
} from '../services/stellar/errors';
import { notifyTransactionsChanged } from '../services/stellar/events';
import {
    clearPendingAttestation,
    savePendingAttestation,
    updatePendingAttestation,
} from '../services/stellar/pending';
import { normalizeWalletError } from '../services/stellar/wallet';
import type {
    AttestationPhase,
    AttestationResult,
    ChainAttestation,
    XdrPrepareParams,
} from '../types/stellar';
import { useStellarWallet } from './useStellarWallet';

export interface AttestRequest {
    /** Numeric INIT.AI report id (also the on-chain report reference). */
    reportId: number;
    /** Server-authoritative parameters from GET /api/reports/{id}/xdr-prepare. */
    prep: XdrPrepareParams;
    /** Active runtime network (defaults to the global selection). */
    network?: StellarNetwork;
    /** Currently connected wallet; when omitted the hook opens the wallet modal. */
    walletAddress?: string | null;
}

interface StoredAttempt {
    request: AttestRequest;
    address: string;
    network: StellarNetwork;
    attemptId: number | null;
}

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
    const [phase, setPhase] = useState<AttestationPhase>('idle');
    const [error, setError] = useState<AttestationFailure | null>(null);
    const [result, setResult] = useState<AttestationResult | null>(null);
    const [chainRecord, setChainRecord] = useState<ChainAttestation | null>(null);
    const lastAttemptRef = useRef<StoredAttempt | null>(null);

    const completeVerification = useCallback(
        async (args: {
            request: AttestRequest;
            address: string;
            network: StellarNetwork;
            attemptId: number | null;
            txHash: string;
            record: ChainAttestation | null;
        }): Promise<AttestationResult> => {
            const { request, address, network, attemptId, txHash, record } = args;
            const { prep, reportId } = request;
            if (record) setChainRecord(record);

            let persistWarning: string | null = null;
            try {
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
                    },
                });
                notifyTransactionsChanged();
            } catch (err) {
                // Chain confirmation is the source of truth; a database hiccup
                // is surfaced as a warning, not a failed verification.
                persistWarning = err instanceof Error ? err.message : String(err);
            }

            // Keep the browser recovery record only when the off-chain mirror
            // did not save, so the user can retry saving from the pending banner.
            if (persistWarning) {
                updatePendingAttestation(network, reportId, { txHash, attemptId });
            } else {
                clearPendingAttestation(network, reportId);
            }

            const res: AttestationResult = {
                txHash,
                reportHash: prep.hash,
                prevHash: prep.prevHash,
                wallet: address,
                attemptId,
                chainRecord: record,
                readback: record ? 'verified' : 'unavailable',
                persistWarning,
            };
            setError(null);
            setResult(res);
            setPhase('verified');
            return res;
        },
        [],
    );

    const attest = useCallback(
        async (request: AttestRequest): Promise<AttestationResult | null> => {
            if (!STELLAR_ENABLED) return null;
            setError(null);
            setResult(null);
            setChainRecord(null);
            lastAttemptRef.current = null;

            const network = request.network ?? getActiveNetwork();
            const networkConfig = getNetworkConfig(network);
            const { prep, reportId } = request;
            let attemptId: number | null = null;
            let pendingSaved = false;

            try {
                let address = request.walletAddress ?? wallet.address;
                if (!address) {
                    setPhase('connecting');
                    address = await wallet.connect();
                    if (!address) {
                        throw new Error(wallet.error ?? 'Could not connect to your Stellar wallet.');
                    }
                }
                const signer = address;

                // Ledger tracking: record the pending attempt before signing.
                // Best-effort — tracking must never block the attestation.
                setPhase('preparing');
                try {
                    const attempt = await api.reports.createAttestationAttempt(reportId, {
                        wallet: signer,
                        network,
                    });
                    attemptId = attempt.id;
                    notifyTransactionsChanged();
                } catch {
                    attemptId = null;
                }

                lastAttemptRef.current = { request, address: signer, network, attemptId };

                // Browser recovery record: lets the user re-check confirmation
                // after a refresh, closed tab, or timeout without re-signing.
                savePendingAttestation({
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

                // Build + simulate the unsigned `attest` invocation, then ask the
                // connected wallet to sign. prev_hash is always the server-derived
                // revision link — never guessed by the UI.
                const signedXdr = await prepareSignedAttestation({
                    address: signer,
                    reportHashHex: prep.hash,
                    reportRef: String(reportId),
                    prevHashHex: prep.prevHash,
                    onBeforeSign: () => setPhase('signing'),
                });

                setPhase('submitting');
                const txHash = await submitSignedAttestation(
                    signedXdr,
                    (next) => setPhase(next),
                    (hash) => {
                        updatePendingAttestation(network, reportId, { txHash: hash, attemptId });
                    },
                );

                // Contract-verification readback: success is only claimed after
                // verify(hash) returns the record (or the UI discloses it could
                // not be read back).
                setPhase('verifying');
                const record = await fetchChainAttestation(
                    prep.hash,
                    signer,
                    network,
                    prep.contractId,
                ).catch(() => null);
                return await completeVerification({
                    request,
                    address: signer,
                    network,
                    attemptId,
                    txHash,
                    record,
                });
            } catch (err) {
                const pending = err instanceof TransactionPendingError ? err : null;
                const normalized = pending ? pending : normalizeWalletError(err);
                const failure = classifyAttestationError(normalized.message, {
                    networkLabel: networkConfig.label,
                    isMainnet: networkConfig.isMainnet,
                    txHash: pending?.txHash ?? null,
                });
                if (attemptId !== null) {
                    void api.reports
                        .failAttestationAttempt(reportId, attemptId, {
                            errorCode: failure.code,
                            errorMessage: failure.message,
                        })
                        .then(
                            () => notifyTransactionsChanged(),
                            () => undefined,
                        );
                }
                if (pendingSaved) {
                    if (failure.submittedMayConfirm && failure.txHash) {
                        updatePendingAttestation(network, reportId, {
                            txHash: failure.txHash,
                            attemptId,
                        });
                    } else {
                        clearPendingAttestation(network, reportId);
                    }
                }
                setError(failure);
                setPhase('failed');
                return null;
            }
        },
        [wallet, completeVerification],
    );

    const recheckConfirmation = useCallback(async (): Promise<AttestationResult | null> => {
        const last = lastAttemptRef.current;
        const txHash = error?.txHash ?? null;
        if (!last || !txHash) return null;
        const networkConfig = getNetworkConfig(last.network);
        setError(null);
        setPhase('verifying');

        const record = await fetchChainAttestation(
            last.request.prep.hash,
            last.address,
            last.network,
            last.request.prep.contractId,
        ).catch(() => null);
        if (!record) {
            setError({
                kind: 'timeout',
                code: 'CONFIRMATION_TIMEOUT',
                message: 'The transaction is still not visible in the contract readback.',
                guidance: `Stellar ${networkConfig.label} has not shown this proof yet. Wait a moment, check the transaction in Stellar Expert, then re-check again.`,
                submittedMayConfirm: true,
                txHash,
            });
            setPhase('failed');
            return null;
        }
        return completeVerification({
            request: last.request,
            address: last.address,
            network: last.network,
            attemptId: last.attemptId,
            txHash,
            record,
        });
    }, [error?.txHash, completeVerification]);

    const reset = useCallback((): void => {
        lastAttemptRef.current = null;
        setPhase('idle');
        setError(null);
        setResult(null);
        setChainRecord(null);
    }, []);

    return {
        enabled: STELLAR_ENABLED,
        phase,
        error,
        result,
        chainRecord,
        attest,
        recheckConfirmation,
        reset,
    };
}
