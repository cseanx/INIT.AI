/* ==========================
   STELLAR ATTESTATION
   Canonical hashing + SpatialAttestationRegistry invocation + confirmation.
   The heavy SDK is loaded dynamically; every entry point checks the flag.

   Hash input = the exact canonical JSON the report builder produces
   (buildReportPayload), serialized with sorted keys so the same logical
   report always yields the same SHA-256. The FastAPI/PostGIS record remains
   the source of truth; the chain stores only the 32-byte proof.
========================== */

import type { ChainAttestation } from '../../types/stellar';
import {
    getActiveConfig,
    getActiveNetwork,
    getNetworkConfig,
    getServer,
    requireStellarEnabled,
    type StellarNetwork,
} from './client';
import { isExpiredTimeBoundsError } from './errors';
import { assertNetworkSelected, normalizeWalletError, signTransaction } from './wallet';

const CONFIRM_TIMEOUT_MS = 90_000;
const CONFIRM_POLL_MS = 3_000;

/** A transaction that reached the network but did not reach a confirmed
 *  success during the wait window. Carries the hash so the UI can link to
 *  Stellar Expert and offer a readback re-check instead of claiming nothing
 *  was written. */
export class TransactionPendingError extends Error {
    txHash: string;
    reason: 'timeout' | 'failed';

    constructor(message: string, txHash: string, reason: 'timeout' | 'failed') {
        super(message);
        this.name = 'TransactionPendingError';
        this.txHash = txHash;
        this.reason = reason;
    }
}

/* ---------- canonical hashing ---------- */

export { canonicalize, hashReportPayload, sha256Hex } from './canonical';

/* ---------- attestation ---------- */

export interface AttestOptions {
    /** Connected wallet public key (G…). */
    address: string;
    /** 64-char hex SHA-256 of the canonical payload. */
    reportHashHex: string;
    /** Short on-chain reference (the numeric INIT.AI report id). */
    reportRef: string;
    /** Optional previous version hash for on-chain revision chain — null for first version. */
    prevHashHex?: string | null;
    /** Called after simulation succeeds and right before the wallet prompt opens. */
    onBeforeSign?: () => void;
}

/** Prepare the `attest` transaction and obtain a wallet signature.
 *  Stops before submission — the signed XDR is returned for the caller to
 *  submit in a later step. Reuses the single StellarWalletsKit wallet
 *  session; the selected wallet presents the signing prompt. */
export async function prepareSignedAttestation({
    address,
    reportHashHex,
    reportRef,
    prevHashHex,
    onBeforeSign,
}: AttestOptions): Promise<string> {
    requireStellarEnabled();
    const { Address, Contract, TransactionBuilder, nativeToScVal, xdr } =
        await import('@stellar/stellar-sdk');
    const config = getActiveConfig();
    const server = await getServer(config.network);

    await assertNetworkSelected();

    const source = await server.getAccount(address).catch((err: unknown) => {
        // 404 = the account doesn't exist on the selected network; anything
        // else is RPC/network trouble.
        // The RPC client reports a missing account by message, without a status.
        const status = (err as { status?: number } | null)?.status;
        const missing = err instanceof Error && err.message.includes('Account not found');
        if (status === 404 || missing) {
            throw new Error(
                config.isMainnet
                    ? 'Your Stellar account is not funded on Mainnet. Send real XLM to it, then try again.'
                    : 'Your account is not funded yet. Get free test funds, then try again.',
            );
        }
        throw new Error(
            `Could not reach the Stellar ${config.label} network (RPC error). Check your connection and try again.`,
        );
    });

    const contract = new Contract(config.contractId);
    // prev_hash is Option<BytesN<32>> on-chain: Some(bytes) for revisions, Void for first version.
    // Soroban encodes Option<T> as the inner value or Void — see soroban-env-common/src/option.rs.
    let prevScVal: import('@stellar/stellar-sdk').xdr.ScVal;
    if (prevHashHex) {
        if (!/^[0-9a-fA-F]{64}$/.test(prevHashHex)) {
            throw new Error('Previous report hash must be a 64-character hex SHA-256.');
        }
        prevScVal = xdr.ScVal.scvBytes(hexToBytes32(prevHashHex));
    } else {
        // Void encodes Option::None — Soroban SDK maps None -> Val::VOID -> ScVal void
        const maybeVoid = (xdr.ScVal as unknown as { scvVoid?: () => import('@stellar/stellar-sdk').xdr.ScVal }).scvVoid;
        if (typeof maybeVoid === 'function') {
            prevScVal = maybeVoid.call(xdr.ScVal);
        } else if (typeof (xdr.ScVal as unknown as { scvVoid?: unknown }).scvVoid === 'function') {
            prevScVal = (xdr.ScVal as unknown as { scvVoid: () => import('@stellar/stellar-sdk').xdr.ScVal }).scvVoid();
        } else {
            // Fallback: some SDK versions expose void via nativeToScVal
            try {
                prevScVal = nativeToScVal(null as unknown as string, { type: 'void' } as unknown as { type: 'string' }) as unknown as import('@stellar/stellar-sdk').xdr.ScVal;
            } catch {
                throw new Error('ScVal.scvVoid not available in this SDK version — upgrade @stellar/stellar-sdk.');
            }
        }
    }

    const operation = contract.call(
        'attest',
        new Address(address).toScVal(),
        // scvBytes converts to the contract's BytesN<32> parameter.
        xdr.ScVal.scvBytes(hexToBytes32(reportHashHex)),
        nativeToScVal(reportRef, { type: 'string' }),
        prevScVal,
    );

    let tx = new TransactionBuilder(source, {
        fee: '10000',
        networkPassphrase: config.networkPassphrase,
    })
        .addOperation(operation)
        .setTimeout(120)
        .build();

    // Simulation pass: fills resources/footprint for Soroban ops.
    try {
        tx = await server.prepareTransaction(tx);
    } catch (err) {
        // The contract panics carry stable messages ("attestation already
        // exists...", "prev_hash references unknown attestation",
        // "prev_hash must reference same report_id"). The SDK nests them in
        // different shapes, so flatten before matching.
        const raw = err instanceof Error ? err.message : String(err);
        let flattened = '';
        try {
            flattened = JSON.stringify(err);
        } catch {
            flattened = String(err);
        }
        const haystack = `${raw} ${flattened}`.toLowerCase();
        if (haystack.includes('already exists') || haystack.includes('already attested')) {
            throw new Error(
                `This report has already been verified on Stellar ${config.label}. Each version can only be verified once - edit the report to create a new version.`,
            );
        }
        if (
            haystack.includes('prev_hash references unknown') ||
            (haystack.includes('prev_hash') && haystack.includes('unknown'))
        ) {
            throw new Error(
                'The previous version has not been verified yet - verify it first, then try this version again.',
            );
        }
        if (
            haystack.includes('prev_hash must reference same report') ||
            (haystack.includes('same report') && haystack.includes('prev'))
        ) {
            throw new Error(
                'The previous hash belongs to a different report — revisions must link within the same report.',
            );
        }
        if (
            haystack.includes('insufficient') ||
            haystack.includes('underfunded') ||
            haystack.includes('balance')
        ) {
            throw new Error(
                config.isMainnet
                    ? 'Insufficient XLM for the network fee and storage reserve. Top up your Mainnet wallet with real XLM and try again.'
                    : 'Insufficient test funds for the network fee. Get free test funds, then try again.',
            );
        }
        throw new Error(
            `Stellar ${config.label} could not simulate this request. The contract may be unavailable, or the network is unreachable - try again shortly.`,
        );
    }

    onBeforeSign?.();
    try {
        return await signTransaction(tx.toXdr(), address);
    } catch (err) {
        throw normalizeWalletError(err);
    }
}

/** Submit an already-signed `attest` transaction to the configured network
 *  (Testnet or Mainnet) and wait for ledger confirmation. Does NOT sign —
 *  `prepareSignedAttestation` must run first (Freighter only signs once).
 *  `onPhase` lets the caller
 *  surface the submitting → confirming UI transition during polling.
 *  `onTxHash` fires as soon as the network accepts the transaction, before
 *  confirmation polling begins, so the caller can persist it for recovery.
 *  Returns the transaction hash. */
export async function submitSignedAttestation(
    signedXdr: string,
    onPhase?: (phase: 'submitting' | 'confirming') => void,
    onTxHash?: (txHash: string) => void,
): Promise<string> {
    requireStellarEnabled();
    const { TransactionBuilder } = await import('@stellar/stellar-sdk');
    const config = getActiveConfig();
    const server = await getServer(config.network);

    const signed = TransactionBuilder.fromXdr(signedXdr, config.networkPassphrase);
    onPhase?.('submitting');
    let sent;
    try {
        sent = await server.sendTransaction(signed);
    } catch (err) {
        if (isExpiredTimeBoundsError(err)) {
            throw expiredTimeBoundsMessage(config.label);
        }
        throw new Error(
            `Could not submit the transaction to Stellar ${config.label} (RPC error). Check your connection and try again.`,
        );
    }
    if (sent.status === 'ERROR') {
        if (sent.errorResult?.result?.type === 'txTooLate') {
            throw expiredTimeBoundsMessage(config.label);
        }
        throw new Error('The network rejected the transaction before it entered a ledger.');
    }

    onTxHash?.(sent.hash);
    onPhase?.('confirming');
    await waitForConfirmation(server, sent.hash);
    return sent.hash;
}

/** Sign + submit `attest`, then wait for confirmation on the configured
 *  network. Returns the transaction hash. */
export async function attestOnChain(options: AttestOptions): Promise<string> {
    const signedXdr = await prepareSignedAttestation(options);
    return submitSignedAttestation(signedXdr);
}

/** Poll the RPC until the transaction lands or times out. */
async function waitForConfirmation(
    server: import('@stellar/stellar-sdk').rpc.Server,
    txHash: string,
): Promise<void> {
    const deadline = Date.now() + CONFIRM_TIMEOUT_MS;
    while (Date.now() < deadline) {
        await sleep(CONFIRM_POLL_MS);
        const res = await server.getTransaction(txHash).catch(() => null);
        if (!res) continue;
        if (res.status === 'SUCCESS') return;
        if (res.status === 'FAILED') {
            throw new TransactionPendingError(
                'The attestation transaction was included in a ledger but failed on-chain.',
                txHash,
                'failed',
            );
        }
    }
    throw new TransactionPendingError(
        `Timed out waiting for Stellar ${getActiveConfig().label} confirmation — the network may be slow or unavailable. The transaction was already submitted and might still confirm; check the explorer before retrying.`,
        txHash,
        'timeout',
    );
}

/** Read an attestation back from the chain by report hash (free simulated read).
 *  Defaults to the active network; pass `network` to read a specific chain. */
export async function fetchChainAttestation(
    reportHashHex: string,
    readerAddress?: string,
    network?: StellarNetwork,
    contractIdOverride?: string,
): Promise<ChainAttestation | null> {
    const targetNetwork = network ?? getActiveNetwork();
    requireStellarEnabled(targetNetwork);
    const { Account, Contract, TransactionBuilder, scValToNative, xdr } =
        await import('@stellar/stellar-sdk');
    const config = getNetworkConfig(targetNetwork);
    const server = await getServer(config.network);
    const targetContractId = contractIdOverride?.trim() || config.contractId;

    // Simulated reads don't submit, but the builder needs a plausible
    // account. Contract ids are NOT valid Account ids — use a fixed
    // throwaway G-account; the sequence number is irrelevant for simulation.
    const READ_ONLY_SOURCE_ID = 'GAVQ7SYP6ZTGDASVMOVA3SNO2IAJIJYH6F6BOFWX465CPMQ4GVIO43LS';
    let source;
    try {
        source = await server.getAccount(readerAddress ?? READ_ONLY_SOURCE_ID);
    } catch {
        source = new Account(READ_ONLY_SOURCE_ID, '0');
    }

    const contract = new Contract(targetContractId);
    const tx = new TransactionBuilder(source, {
        fee: '100',
        networkPassphrase: config.networkPassphrase,
    })
        .addOperation(contract.call('verify', xdr.ScVal.scvBytes(hexToBytes32(reportHashHex))))
        .setTimeout(60)
        .build();

    const sim = await server.simulateTransaction(tx);
    // SDK v17 exposes a singular `result`; older shapes used results[].
    const simAny = sim as typeof sim & {
        result?: { retval?: import('@stellar/stellar-sdk').xdr.ScVal };
        results?: { retval?: import('@stellar/stellar-sdk').xdr.ScVal }[];
    };
    const retval = simAny.result?.retval ?? simAny.results?.[0]?.retval;
    if (!retval) return null;

    const native = scValToNative(retval) as {
        hash?: Uint8Array | number[];
        report_id?: string;
        submitter?: string;
        ledger_sequence?: number | bigint;
        recorded_at?: number | bigint;
        prev_hash?: Uint8Array | number[] | null;
        prevHash?: Uint8Array | number[] | null;
    } | null;

    if (!native?.hash) return null;
    const rawPrev = (native as unknown as { prev_hash?: unknown; prevHash?: unknown })?.prev_hash ?? (native as unknown as { prevHash?: unknown })?.prevHash ?? null;
    let prevHex: string | null = null;
    if (rawPrev instanceof Uint8Array || Array.isArray(rawPrev)) {
        prevHex = bytesToHex(rawPrev as Uint8Array | number[]);
    } else if (typeof rawPrev === 'object' && rawPrev !== null) {
        // Some SDK versions return buffer-like object
        try {
            prevHex = bytesToHex(rawPrev as Uint8Array);
        } catch {
            prevHex = null;
        }
    }
    return {
        hash: bytesToHex(native.hash),
        reportId: String(native.report_id ?? ''),
        submitter: String(native.submitter ?? ''),
        ledgerSequence: Number(native.ledger_sequence ?? 0),
        recordedAt: Number(native.recorded_at ?? 0),
        prevHash: prevHex,
    };
}

/* ---------- helpers ---------- */

function expiredTimeBoundsMessage(networkLabel: string): Error {
    return new Error(
        `The signed transaction's time bounds expired before Stellar ${networkLabel} accepted it (txTooLate). Nothing was recorded — try again to build and sign a fresh transaction.`,
    );
}

function hexToBytes32(hex: string): Uint8Array {
    const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
    if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
        throw new Error('Report hash must be a 64-character hex SHA-256.');
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return out;
}

function bytesToHex(bytes: Uint8Array | number[]): string {
    return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}