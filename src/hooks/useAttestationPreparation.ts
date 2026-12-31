/* ==========================
   useAttestationPreparation
   Single source of truth for the "Verify on Stellar" review step.
   Fetches the server-authoritative attestation parameters (xdr-prepare:
   hash, prev_hash, contract, args) and the report's persisted proof history.
   Both the Reports modal and the report-detail panel consume this hook so
   revision linkage never differs between screens.
========================== */

import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { StellarNetwork } from '../services/stellar/client';
import type { ReportAttestationRecord, XdrPrepareParams } from '../types/stellar';

interface PreparationState {
    key: string;
    prep: XdrPrepareParams | null;
    history: ReportAttestationRecord[];
    error: string | null;
}

export interface AttestationPreparation {
    /** Server-authoritative parameters for the current report content, or null. */
    prep: XdrPrepareParams | null;
    /** Persisted attestations for this report on the active network. */
    history: ReportAttestationRecord[];
    loading: boolean;
    error: string | null;
    /** Re-fetch parameters and history (e.g. after a confirmed attestation). */
    refresh: () => void;
}

const EMPTY: PreparationState = { key: '', prep: null, history: [], error: null };

export function useAttestationPreparation(
    reportId: number | null | undefined,
    network: StellarNetwork,
): AttestationPreparation {
    const validId = typeof reportId === 'number' ? reportId : null;
    const key = validId === null ? '' : `${validId}:${network}`;
    const [state, setState] = useState<PreparationState>(EMPTY);
    const [loading, setLoading] = useState(false);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        if (validId === null) {
            setState(EMPTY);
            setLoading(false);
            return;
        }
        let active = true;
        setLoading(true);
        void Promise.allSettled([
            api.reports.xdrPrepare(validId, network),
            api.reports.listAttestations(validId, network),
        ])
            .then(([prepResult, historyResult]) => {
                if (!active) return;
                const prep = prepResult.status === 'fulfilled' ? prepResult.value : null;
                const history =
                    historyResult.status === 'fulfilled' ? historyResult.value : [];
                let error: string | null = null;
                if (prepResult.status === 'rejected') {
                    const reason: unknown = prepResult.reason;
                    error =
                        reason instanceof Error
                            ? reason.message
                            : 'Could not prepare this report for verification.';
                }
                setState({ key, prep, history, error });
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [key, validId, network, revision]);

    const refresh = useCallback((): void => setRevision((value) => value + 1), []);

    // Ignore stale state left over from a previously selected report/network.
    const current = state.key === key ? state : EMPTY;
    return {
        prep: current.prep,
        history: current.history,
        error: current.error,
        loading: loading || (validId !== null && state.key !== key),
        refresh,
    };
}
