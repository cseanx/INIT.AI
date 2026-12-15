/* ==========================
   PENDING ATTESTATION STORAGE
   Small, non-sensitive browser record of an in-flight attestation so a user
   can recover after a refresh, a closed tab, or a confirmation timeout.
   Never stores private keys or report content — only ids, addresses, and
   the public digest / transaction hash needed to re-check verify(hash).
========================== */

import type { StellarNetwork } from './client';

export interface PendingAttestation {
    version: 1;
    reportId: number;
    network: StellarNetwork;
    wallet: string;
    contractId: string;
    reportHash: string;
    prevHash: string | null;
    txHash: string | null;
    attemptId: number | null;
    startedAt: string;
    updatedAt: string;
}

export interface PendingAttestationInput {
    reportId: number;
    network: StellarNetwork;
    wallet: string;
    contractId: string;
    reportHash: string;
    prevHash: string | null;
    txHash?: string | null;
    attemptId?: number | null;
}

const KEY_PREFIX = 'initai_pending_attestation_v1:';
/** Records older than this are treated as abandoned and ignored. */
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
/** Dispatched in the current tab whenever the stored pending set changes. */
export const PENDING_ATTESTATION_EVENT = 'initai:pending-attestation-changed';

function getStorage(): Storage | null {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}

function notifyChanged(): void {
    try {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(PENDING_ATTESTATION_EVENT));
        }
    } catch {
        /* non-browser environment */
    }
}

export function pendingStorageKey(network: StellarNetwork, reportId: number): string {
    return `${KEY_PREFIX}${network}:${reportId}`;
}

function parseRecord(raw: string | null): PendingAttestation | null {
    if (!raw) return null;
    try {
        const value = JSON.parse(raw) as Partial<PendingAttestation> | null;
        if (!value || typeof value !== 'object') return null;
        if (value.version !== 1) return null;
        if (typeof value.reportId !== 'number' || !Number.isFinite(value.reportId)) return null;
        if (value.network !== 'testnet' && value.network !== 'mainnet') return null;
        if (typeof value.wallet !== 'string' || !value.wallet) return null;
        if (typeof value.reportHash !== 'string' || !/^[0-9a-f]{64}$/i.test(value.reportHash)) {
            return null;
        }
        if (typeof value.contractId !== 'string') return null;
        if (value.prevHash !== null && typeof value.prevHash !== 'string') return null;
        if (value.txHash !== null && value.txHash !== undefined && typeof value.txHash !== 'string') {
            return null;
        }
        if (
            value.attemptId !== null &&
            value.attemptId !== undefined &&
            typeof value.attemptId !== 'number'
        ) {
            return null;
        }
        if (typeof value.startedAt !== 'string' || typeof value.updatedAt !== 'string') {
            return null;
        }
        return {
            version: 1,
            reportId: value.reportId,
            network: value.network,
            wallet: value.wallet,
            contractId: value.contractId,
            reportHash: value.reportHash.toLowerCase(),
            prevHash: value.prevHash ? value.prevHash.toLowerCase() : null,
            txHash: value.txHash ?? null,
            attemptId: value.attemptId ?? null,
            startedAt: value.startedAt,
            updatedAt: value.updatedAt,
        };
    } catch {
        return null;
    }
}

export function isPendingExpired(record: PendingAttestation, now = Date.now()): boolean {
    const stamp = new Date(record.updatedAt || record.startedAt).getTime();
    if (!Number.isFinite(stamp)) return true;
    return now - stamp > PENDING_TTL_MS;
}

/** Create or update the pending record for this network + report. */
export function savePendingAttestation(
    input: PendingAttestationInput,
    now = Date.now(),
): PendingAttestation {
    const storage = getStorage();
    const key = pendingStorageKey(input.network, input.reportId);
    const nowIso = new Date(now).toISOString();
    const existing = parseRecord(storage?.getItem(key) ?? null);
    const sameAttempt =
        existing &&
        existing.startedAt &&
        existing.reportHash === input.reportHash.toLowerCase();
    const record: PendingAttestation = {
        version: 1,
        reportId: input.reportId,
        network: input.network,
        wallet: input.wallet,
        contractId: input.contractId,
        reportHash: input.reportHash.toLowerCase(),
        prevHash: input.prevHash ? input.prevHash.toLowerCase() : null,
        txHash: input.txHash ?? null,
        attemptId: input.attemptId ?? null,
        startedAt: sameAttempt ? existing.startedAt : nowIso,
        updatedAt: nowIso,
    };
    try {
        storage?.setItem(key, JSON.stringify(record));
    } catch {
        /* storage unavailable or quota exceeded — recovery is best-effort */
    }
    notifyChanged();
    return record;
}

/** Patch an existing record (e.g. attach the transaction hash once accepted). */
export function updatePendingAttestation(
    network: StellarNetwork,
    reportId: number,
    patch: Partial<
        Pick<PendingAttestation, 'wallet' | 'contractId' | 'reportHash' | 'prevHash' | 'txHash' | 'attemptId'>
    >,
    now = Date.now(),
): PendingAttestation | null {
    const storage = getStorage();
    const existing = parseRecord(storage?.getItem(pendingStorageKey(network, reportId)) ?? null);
    if (!existing) return null;
    return savePendingAttestation(
        {
            reportId: existing.reportId,
            network: existing.network,
            wallet: patch.wallet ?? existing.wallet,
            contractId: patch.contractId ?? existing.contractId,
            reportHash: patch.reportHash ?? existing.reportHash,
            prevHash: patch.prevHash !== undefined ? patch.prevHash : existing.prevHash,
            txHash: patch.txHash !== undefined ? patch.txHash : existing.txHash,
            attemptId: patch.attemptId !== undefined ? patch.attemptId : existing.attemptId,
        },
        now,
    );
}

export function loadPendingAttestation(
    network: StellarNetwork,
    reportId: number,
    now = Date.now(),
): PendingAttestation | null {
    const storage = getStorage();
    const key = pendingStorageKey(network, reportId);
    const record = parseRecord(storage?.getItem(key) ?? null);
    if (!record) return null;
    if (isPendingExpired(record, now)) {
        try {
            storage?.removeItem(key);
        } catch {
            /* ignore */
        }
        return null;
    }
    return record;
}

/** All non-expired pending records, newest first, optionally for one network. */
export function listPendingAttestations(
    network?: StellarNetwork,
    now = Date.now(),
): PendingAttestation[] {
    const storage = getStorage();
    if (!storage) return [];
    const records: PendingAttestation[] = [];
    const expiredKeys: string[] = [];
    try {
        for (let index = 0; index < storage.length; index += 1) {
            const key = storage.key(index);
            if (!key || !key.startsWith(KEY_PREFIX)) continue;
            const record = parseRecord(storage.getItem(key));
            if (!record) {
                expiredKeys.push(key);
                continue;
            }
            if (isPendingExpired(record, now)) {
                expiredKeys.push(key);
                continue;
            }
            if (network && record.network !== network) continue;
            records.push(record);
        }
        for (const key of expiredKeys) {
            try {
                storage.removeItem(key);
            } catch {
                /* ignore */
            }
        }
    } catch {
        return records;
    }
    return records.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
}

export function clearPendingAttestation(network: StellarNetwork, reportId: number): void {
    const storage = getStorage();
    const key = pendingStorageKey(network, reportId);
    try {
        if (storage?.getItem(key) !== null && storage !== null) {
            storage.removeItem(key);
            notifyChanged();
        }
    } catch {
        /* ignore */
    }
}
