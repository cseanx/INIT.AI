/* ==========================
   WALLET LINKS + PROJECT TRANSACTIONS
   Shapes returned by /api/wallets and /api/transactions/overview.
========================== */

export interface WalletOwner {
    id: number;
    name: string;
    email: string;
    role: string;
    organization: string | null;
}

export interface LinkedWallet {
    id: number;
    userId: number;
    publicKey: string;
    network: string;
    verifiedVia: 'attestation' | 'signature' | string;
    linkedAt: string;
    lastSyncedAt: string | null;
    owner: WalletOwner | null;
}

export interface WalletLinkChallenge {
    challengeId: number;
    publicKey: string;
    network: string;
    nonce: string;
    message: string;
    expiresAt: string;
}

export interface WalletSyncResult {
    wallet: LinkedWallet;
    scanned: number;
    matched: number;
    created: number;
    confirmed: number;
    pages: number;
}

export type ProjectTransactionStatus = 'pending' | 'confirmed' | 'failed';

export interface ProjectTransactionRecord {
    id: number;
    userId: number | null;
    wallet: string;
    network: string;
    txHash: string | null;
    kind: string;
    reportId: number | null;
    reportTitle: string | null;
    reportHash: string | null;
    prevHash: string | null;
    contractId: string | null;
    status: ProjectTransactionStatus | string;
    errorCode: string | null;
    errorMessage: string | null;
    ledger: number | null;
    ledgerClosedAt: string | null;
    feeCharged: string | null;
    source: 'app' | 'chain_sync' | string;
    meta: Record<string, unknown> | null;
    createdAt: string;
    updatedAt: string | null;
    submittedAt: string | null;
    confirmedAt: string | null;
    owner: WalletOwner | null;
}

export interface TransactionsSummary {
    wallets: number;
    confirmed: number;
    pending: number;
    failed: number;
    usersTotal: number;
    usersWithWallet: number;
    usersWithConfirmedTx: number;
}

export interface AdoptionSnapshot {
    network: string;
    targetAttestations: number;
    targetWallets: number;
    confirmedAttestations: number;
    uniqueWallets: number;
    attestationsMet: boolean;
    walletsMet: boolean;
    latestConfirmedAt: string | null;
}

export interface TransactionsOverview {
    canViewAll: boolean;
    scope: 'mine' | 'all';
    summary: TransactionsSummary;
    /** Developer-only global progress toward the Testnet adoption targets. */
    adoption?: AdoptionSnapshot | null;
    wallets: LinkedWallet[];
    transactions: ProjectTransactionRecord[];
}

export interface AttestationAttempt {
    id: number;
    reportId: number | null;
    wallet: string;
    network: string;
    status: ProjectTransactionStatus | string;
    reportHash: string | null;
    prevHash: string | null;
    contractId: string | null;
    errorCode: string | null;
    errorMessage: string | null;
    createdAt: string;
    updatedAt: string | null;
}
