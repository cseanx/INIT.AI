/* ==========================
   STELLAR TYPES (Testnet)
   Shared shapes for the Soroban attestation layer. See
   contracts/soroban/README.md for the deployed contract details.
========================== */

/** An attestation record as stored on-chain by SpatialAttestationRegistry. */
export interface ChainAttestation {
    /** SHA-256 hex of the canonical report payload (64 chars). */
    hash: string;
    /** INIT.AI report id (short string reference stored on-chain). */
    reportId: string;
    /** Stellar account (G…) that submitted the attestation. */
    submitter: string;
    /** Ledger sequence at attestation time. */
    ledgerSequence: number;
    /** Ledger unix timestamp (seconds) at attestation time. */
    recordedAt: number;
    /** Optional previous hash for on-chain revision chain — null for first version. */
    prevHash: string | null;
}

/** State machine phases for an in-flight attestation (Week 3: explicit 5-state flow).
 *  idle → connecting → preparing → signing → submitting → confirming → verifying
 *       → verified | failed
 *  `preparing` covers simulation of the unsigned invocation; `verifying` is the
 *  contract-verification readback (`verify(hash)` on-chain). */
export type AttestationPhase =
    | 'idle'
    | 'connecting'
    | 'preparing'
    | 'signing'
    | 'submitting'
    | 'confirming'
    | 'verifying'
    | 'verified'
    | 'failed';

/** Result of a successful attestation. */
export interface AttestationResult {
    /** On-chain transaction hash (explorer link target). */
    txHash: string;
    /** SHA-256 hex of the canonical payload (what was proven). */
    reportHash: string;
    /** Server-derived previous digest for revisions, null for a first version. */
    prevHash: string | null;
    /** Wallet that signed the transaction. */
    wallet: string;
    /** Pending attempt row created before signing (when available). */
    attemptId?: number | null;
    /** On-chain record read back via verify(hash), when available. */
    chainRecord: ChainAttestation | null;
    /** Whether the on-chain readback succeeded after confirmation. */
    readback: 'verified' | 'unavailable';
    /** Non-fatal warning when the off-chain database mirror failed to save. */
    persistWarning: string | null;
}

/** Wallet session exposed to the UI. */
export interface StellarWalletState {
    /** Connected public key (G…), or null when disconnected. */
    address: string | null;
    /** True while waiting on the wallet extension. */
    connecting: boolean;
}

/** Off-chain persisted attestation record (from FastAPI). */
export interface ReportAttestationRecord {
    id: number;
    reportId: number;
    /** SHA-256 hex of the canonical payload at attestation time. */
    stellarHash: string;
    /** Previous hash for revision chain — null for first version. */
    prevHash: string | null;
    txHash: string;
    contractId: string;
    network: string;
    wallet: string;
    status: string;
    meta: Record<string, unknown> | null;
    lastVerifiedAt: string | null;
    createdAt: string;
}

/** Body for POST /api/reports/{id}/attestation. */
export interface RecordAttestationBody {
    reportHash: string;
    prevHash?: string | null;
    txHash: string;
    contractId: string;
    network: string;
    wallet: string;
    meta?: Record<string, unknown>;
    /** Pending attempt id from POST /reports/{id}/attestation-attempts. */
    attemptId?: number | null;
}

/** Server-authoritative hash message (GET …/attestation-message). */
export interface AttestationMessage {
    reportId: string;
    hash: string;
    canonicalPayload: string;
}

/** Week 2: unsigned XDR preparation params (GET …/xdr-prepare). */
export interface XdrPrepareParams {
    reportId: string;
    hash: string;
    prevHash: string | null;
    contractId: string;
    network: string;
    function: string;
    args: { name: string; type: string; value: string | null }[];
    fee: string;
    timeoutSeconds: number;
    rpcUrl: string;
    canonicalPayload: string;
}

/** Public attestation lookup by Stellar transaction hash. */
export interface TxAttestationLookup {
    txHash: string;
    network: string;
    stellarHash: string;
    prevHash: string | null;
    contractId: string;
    wallet: string;
    reportRef: string;
    ledger: number | null;
    recordedAt: string | null;
    /** "mirror" when INIT.AI has a stored row, "horizon" when decoded from chain. */
    source: string;
    mirror: AttestationLookup | null;
}

/** Public attestation lookup (GET /api/stellar/attestation/{hash}). */
export interface AttestationLookup {
    stellarHash: string;
    prevHash: string | null;
    txHash: string;
    contractId: string;
    network: string;
    wallet: string;
    status: string;
    createdAt: string;
    reportId: number;
    reportTitle: string;
    /** True when the attested digest equals the report's CURRENT content hash. */
    matchesCurrentContent: boolean;
}

/** One confirmed proof in the public directory. */
export interface PublicAttestationEntry {
    stellarHash: string;
    prevHash: string | null;
    txHash: string;
    contractId: string;
    network: string;
    wallet: string;
    reportId: number;
    reportTitle: string;
    ledger: number | null;
    createdAt: string;
    matchesCurrentContent: boolean;
    publicVerifyPath: string;
    explorerTxUrl: string;
}

/** Public sprint adoption counts for a network + contract. */
export interface PublicAdoptionSummary {
    network: string;
    targetAttestations: number;
    targetWallets: number;
    confirmedAttestations: number;
    uniqueWallets: number;
    attestationsMet: boolean;
    walletsMet: boolean;
    latestConfirmedAt: string | null;
}

/** GET /api/stellar/attestations (public). */
export interface PublicAttestationDirectory {
    network: string;
    contractId: string;
    /** Total proofs matching the active search/filter (not limited to this page). */
    total: number;
    offset: number;
    limit: number;
    hasMore: boolean;
    nextOffset: number | null;
    adoption: PublicAdoptionSummary;
    attestations: PublicAttestationEntry[];
}

/** Week 2: structured simulation result (POST /stellar/simulate). */
export interface SimulateResult {
    ok: boolean;
    code: string;
    message: string;
    data: Record<string, unknown> | null;
}

/** Week 2: GeoJSON hash result (POST /stellar/geojson-hash). */
export interface GeoJsonHashResult {
    canonicalJson: string;
    hash: string;
}

/* Explorer links are network-aware: import them from
   `src/services/stellar/client.ts` (`explorerTxUrl`, `explorerAccountUrl`,
   `explorerContractUrl`) — they follow VITE_STELLAR_NETWORK. */