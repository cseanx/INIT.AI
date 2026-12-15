import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    PENDING_TTL_MS,
    clearPendingAttestation,
    listPendingAttestations,
    loadPendingAttestation,
    pendingStorageKey,
    savePendingAttestation,
    updatePendingAttestation,
} from '../src/services/stellar/pending';

class MemoryStorage implements Storage {
    private data = new Map<string, string>();

    get length(): number {
        return this.data.size;
    }

    clear(): void {
        this.data.clear();
    }

    getItem(key: string): string | null {
        return this.data.has(key) ? (this.data.get(key) as string) : null;
    }

    key(index: number): string | null {
        return Array.from(this.data.keys())[index] ?? null;
    }

    removeItem(key: string): void {
        this.data.delete(key);
    }

    setItem(key: string, value: string): void {
        this.data.set(key, value);
    }
}

let storage: MemoryStorage;

const base = {
    reportId: 7,
    network: 'testnet' as const,
    wallet: 'G' + 'B'.repeat(55),
    contractId: 'C' + 'A'.repeat(55),
    reportHash: 'A'.repeat(64),
    prevHash: null as string | null,
};

beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('pending attestation storage', () => {
    it('saves and loads a pending record with normalized hashes', () => {
        savePendingAttestation(base);
        const loaded = loadPendingAttestation('testnet', 7);
        expect(loaded).not.toBeNull();
        expect(loaded?.reportHash).toBe('a'.repeat(64));
        expect(loaded?.txHash).toBeNull();
        expect(loaded?.attemptId).toBeNull();
        expect(loaded?.startedAt).toBe('2026-12-15T10:00:00.000Z');
    });

    it('attaches a transaction hash and keeps the original start time', () => {
        savePendingAttestation({ ...base, attemptId: 12 });
        vi.setSystemTime(new Date('2026-12-15T10:00:05Z'));
        const updated = updatePendingAttestation('testnet', 7, {
            txHash: 'f'.repeat(64),
        });
        expect(updated?.txHash).toBe('f'.repeat(64));
        expect(updated?.attemptId).toBe(12);
        expect(updated?.startedAt).toBe('2026-12-15T10:00:00.000Z');
        expect(updated?.updatedAt).toBe('2026-12-15T10:00:05.000Z');
        expect(loadPendingAttestation('testnet', 7)?.txHash).toBe('f'.repeat(64));
    });

    it('lists records across networks newest first and filters by network', () => {
        savePendingAttestation(base);
        vi.setSystemTime(new Date('2026-12-15T10:01:00Z'));
        savePendingAttestation({ ...base, reportId: 8, network: 'mainnet' });
        vi.setSystemTime(new Date('2026-12-15T10:02:00Z'));
        savePendingAttestation({ ...base, reportId: 9 });

        const all = listPendingAttestations();
        expect(all.map((record) => record.reportId)).toEqual([9, 8, 7]);
        const testnetOnly = listPendingAttestations('testnet');
        expect(testnetOnly.map((record) => record.reportId)).toEqual([9, 7]);
    });

    it('ignores and removes records older than the TTL', () => {
        savePendingAttestation(base);
        vi.setSystemTime(new Date(Date.now() + PENDING_TTL_MS + 1));
        expect(loadPendingAttestation('testnet', 7)).toBeNull();
        expect(storage.getItem(pendingStorageKey('testnet', 7))).toBeNull();

        savePendingAttestation(base);
        vi.setSystemTime(Date.now() + PENDING_TTL_MS + 1);
        expect(listPendingAttestations()).toEqual([]);
        expect(storage.length).toBe(0);
    });

    it('ignores malformed or invalid stored records', () => {
        storage.setItem(pendingStorageKey('testnet', 7), '{not json');
        storage.setItem(pendingStorageKey('testnet', 8), JSON.stringify({ ...base, reportId: 8, reportHash: 'bad' }));
        expect(loadPendingAttestation('testnet', 7)).toBeNull();
        expect(loadPendingAttestation('testnet', 8)).toBeNull();
        expect(listPendingAttestations()).toEqual([]);
    });

    it('clears only the targeted report record', () => {
        savePendingAttestation(base);
        savePendingAttestation({ ...base, reportId: 8 });
        clearPendingAttestation('testnet', 7);
        expect(loadPendingAttestation('testnet', 7)).toBeNull();
        expect(loadPendingAttestation('testnet', 8)).not.toBeNull();
    });

    it('degrades safely without localStorage', () => {
        vi.unstubAllGlobals();
        expect(() => savePendingAttestation(base)).not.toThrow();
        expect(loadPendingAttestation('testnet', 7)).toBeNull();
        expect(listPendingAttestations()).toEqual([]);
        expect(() => clearPendingAttestation('testnet', 7)).not.toThrow();
    });
});
