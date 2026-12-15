import { useCallback, useEffect, useState } from 'react';
import type { StellarNetwork } from '../services/stellar/client';
import {
    PENDING_ATTESTATION_EVENT,
    clearPendingAttestation,
    loadPendingAttestation,
    type PendingAttestation,
} from '../services/stellar/pending';
import { recoverPendingAttestation } from '../services/stellar/pendingRecovery';

export interface UsePendingAttestation {
    pending: PendingAttestation | null;
    busy: boolean;
    notice: string | null;
    error: string | null;
    recover: () => Promise<boolean>;
    dismiss: () => void;
}

/** Pending attestation state for one report on the active network. */
export function usePendingAttestation(
    reportId: number | null | undefined,
    network: StellarNetwork,
): UsePendingAttestation {
    const validId = typeof reportId === 'number' ? reportId : null;
    const [pending, setPending] = useState<PendingAttestation | null>(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback((): void => {
        setPending(validId === null ? null : loadPendingAttestation(network, validId));
    }, [validId, network]);

    useEffect(() => {
        refresh();
        const onChange = () => refresh();
        window.addEventListener(PENDING_ATTESTATION_EVENT, onChange);
        window.addEventListener('storage', onChange);
        return () => {
            window.removeEventListener(PENDING_ATTESTATION_EVENT, onChange);
            window.removeEventListener('storage', onChange);
        };
    }, [refresh]);

    useEffect(() => {
        setNotice(null);
        setError(null);
    }, [validId, network]);

    const recover = useCallback(async (): Promise<boolean> => {
        if (!pending) return false;
        setBusy(true);
        setNotice(null);
        setError(null);
        const result = await recoverPendingAttestation(pending);
        setBusy(false);
        if (result.status === 'recovered') {
            setPending(null);
            setNotice(
                result.ledgerSequence
                    ? `Attestation recovered and saved — confirmed at ledger ${result.ledgerSequence}.`
                    : 'Attestation recovered and saved.',
            );
            return true;
        }
        if (result.status === 'pending') {
            setNotice(result.message);
            return false;
        }
        setError(result.message);
        return false;
    }, [pending]);

    const dismiss = useCallback((): void => {
        if (!pending) return;
        clearPendingAttestation(pending.network, pending.reportId);
        setPending(null);
        setNotice(null);
        setError(null);
    }, [pending]);

    return { pending, busy, notice, error, recover, dismiss };
}
