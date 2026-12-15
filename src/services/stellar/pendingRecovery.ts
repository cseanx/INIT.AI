/* ==========================
   PENDING ATTESTATION RECOVERY
   Re-checks verify(hash) for a stored pending attestation and, when the proof
   exists on-chain, persists the off-chain mirror record and clears the local
   pending entry. Never asks for a new signature.
========================== */

import { api } from '../api';
import { fetchChainAttestation } from './attestation';
import { notifyTransactionsChanged } from './events';
import { clearPendingAttestation, type PendingAttestation } from './pending';

export type PendingRecoveryResult =
    | { status: 'recovered'; ledgerSequence: number | null }
    | { status: 'pending'; message: string }
    | { status: 'error'; message: string };

function networkLabel(network: PendingAttestation['network']): string {
    return network === 'mainnet' ? 'Mainnet' : 'Testnet';
}

export async function recoverPendingAttestation(
    pending: PendingAttestation,
): Promise<PendingRecoveryResult> {
    let record;
    try {
        record = await fetchChainAttestation(
            pending.reportHash,
            pending.wallet,
            pending.network,
            pending.contractId || undefined,
        );
    } catch (err) {
        return {
            status: 'error',
            message:
                err instanceof Error
                    ? err.message
                    : `Could not read the Stellar ${networkLabel(pending.network)} contract.`,
        };
    }

    if (!record) {
        return {
            status: 'pending',
            message: `Stellar ${networkLabel(pending.network)} has not shown this proof yet. It may still be confirming — wait a moment and check again.`,
        };
    }

    if (!pending.txHash) {
        return {
            status: 'pending',
            message:
                'The proof exists on-chain, but the transaction hash was not saved before the page closed. You can dismiss this entry and view the proof in Stellar Expert.',
        };
    }

    try {
        await api.reports.recordAttestation(pending.reportId, {
            reportHash: pending.reportHash,
            prevHash: pending.prevHash ?? undefined,
            txHash: pending.txHash,
            contractId: pending.contractId,
            network: pending.network,
            wallet: pending.wallet,
            attemptId: pending.attemptId ?? undefined,
            meta: {
                source: 'web',
                recovered: true,
                prevHash: pending.prevHash ?? null,
            },
        });
    } catch (err) {
        return {
            status: 'error',
            message:
                err instanceof Error
                    ? err.message
                    : 'The proof is on-chain, but saving it to INIT.AI failed.',
        };
    }

    clearPendingAttestation(pending.network, pending.reportId);
    notifyTransactionsChanged();
    return { status: 'recovered', ledgerSequence: record.ledgerSequence };
}
