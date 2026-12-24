#!/usr/bin/env node
/**
 * Week 4 reviewer CLI: verify an INIT.AI proof by report digest, Stellar
 * transaction hash, or downloaded initai-proof-receipt/v1 JSON file.
 *
 * Usage:
 *   node scripts/verify-proof.mjs --hash <64-hex> [--network testnet] [--contract <C...>] [--json]
 *   node scripts/verify-proof.mjs --tx <64-hex> [...]
 *   node scripts/verify-proof.mjs --receipt <path.json> [--offline] [...]
 *   node scripts/verify-proof.mjs --all [--network testnet] [--contract <C...>] [--out audit.json] [--json]
 *   node scripts/verify-proof.mjs --receipt-dir <folder> [--offline] [--out batch.json] [--json]
 *   node scripts/verify-proof.mjs <64-hex | path.json>
 *
 * No keys or credentials are used. Verification combines the public INIT.AI
 * mirror lookup with a direct Soroban `verify(hash)` simulation. `--offline`
 * checks only the receipt's schema, fixed links, and trust-boundary disclosure.
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = (process.env.INITAI_API ?? 'https://api.initai.site').replace(/\/$/, '');
const WEB = (process.env.INITAI_WEB ?? 'https://www.initai.site').replace(/\/$/, '');
const RPC_URLS = {
    testnet: (process.env.SOROBAN_RPC ?? 'https://soroban-testnet.stellar.org').replace(/\/$/, ''),
    mainnet: (
        process.env.SOROBAN_MAINNET_RPC ?? 'https://soroban-mainnet.stellar.org'
    ).replace(/\/$/, ''),
};
const DEFAULT_CONTRACTS = {
    testnet:
        process.env.STELLAR_TESTNET_CONTRACT_ID ??
        'CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3',
    mainnet: process.env.STELLAR_MAINNET_CONTRACT_ID ?? '',
};
const EXPLORER = {
    testnet: 'https://stellar.expert/explorer/testnet',
    mainnet: 'https://stellar.expert/explorer/public',
};
const READ_ONLY_SOURCE = 'GAVQ7SYP6ZTGDASVMOVA3SNO2IAJIJYH6F6BOFWX465CPMQ4GVIO43LS';
const TRUST_BOUNDARY =
    'This receipt records that a wallet submitted this SHA-256 digest to the INIT.AI SpatialAttestationRegistry contract on Stellar at the recorded ledger time. It proves existence and time, not the scientific accuracy of the heat data, the identity or LGU authorization of the signer, or government endorsement. Raw report content, place names, and coordinates remain off-chain with INIT.AI.';
const HEX64 = /^[0-9a-f]{64}$/i;
const CONTRACT_ID = /^C[A-Z2-7]{55}$/;
const ACCOUNT_ID = /^G[A-Z2-7]{55}$/;
const MIRROR_STATES = new Set(['found', 'missing', 'unavailable']);
const READBACK_STATES = new Set(['verified', 'missing', 'unavailable']);

function printHelp() {
    console.log(`Usage:
  node scripts/verify-proof.mjs --hash <64-hex> [--network testnet|mainnet] [--contract <C...>] [--json]
  node scripts/verify-proof.mjs --tx <64-hex> [--network testnet|mainnet] [--contract <C...>] [--json]
  node scripts/verify-proof.mjs --receipt <path.json> [--offline] [--network ...] [--contract ...] [--json]
  node scripts/verify-proof.mjs --all [--network testnet|mainnet] [--contract <C...>] [--out <path>] [--json]
  node scripts/verify-proof.mjs --receipt-dir <folder> [--offline] [--out <path>] [--json]
  node scripts/verify-proof.mjs <64-hex | path.json>

Options:
  --hash <hex>       Verify a report SHA-256 digest.
  --tx <hex>         Resolve a Stellar transaction hash, then verify its digest.
  --receipt <file>   Validate a downloaded initai-proof-receipt/v1 JSON file and compare it live.
  --receipt-dir <d>  Validate/verify every .json receipt in a folder (offline or live).
  --offline          With --receipt/--receipt-dir: structural validation only (no network calls).
  --all              Audit every confirmed proof in the public directory against Soroban RPC.
  --out <path>       Write the machine-readable result artifact to this path.
  --network <name>   testnet (default) or mainnet.
  --contract <id>    Contract id override (defaults to the active deployment / receipt contract).
  --json             Print a machine-readable report.
  --help             Show this help.

Environment overrides: INITAI_API, INITAI_WEB, SOROBAN_RPC, SOROBAN_MAINNET_RPC,
STELLAR_TESTNET_CONTRACT_ID, STELLAR_MAINNET_CONTRACT_ID`);
}

/* ---------- pure argument + receipt helpers (tested by tests/verifyProof.test.ts) ---------- */

export function parseArgs(argv) {
    const args = {
        hash: null,
        tx: null,
        receipt: null,
        receiptDir: null,
        all: false,
        network: null,
        contractId: null,
        offline: false,
        out: null,
        json: false,
        help: false,
        error: null,
    };
    const targets = [];
    const nextValue = (index, flag) => {
        const value = argv[index + 1];
        if (!value || value.startsWith('--')) {
            args.error = `Missing value for ${flag}.`;
            return [null, index];
        }
        return [value, index + 1];
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--help') {
            args.help = true;
        } else if (arg === '--offline') {
            args.offline = true;
        } else if (arg === '--all') {
            args.all = true;
            targets.push('all');
        } else if (arg === '--json') {
            args.json = true;
        } else if (arg === '--hash') {
            const [value, next] = nextValue(i, '--hash');
            if (value === null) return args;
            args.hash = value.trim().toLowerCase();
            targets.push('hash');
            i = next;
        } else if (arg === '--tx') {
            const [value, next] = nextValue(i, '--tx');
            if (value === null) return args;
            args.tx = value.trim().toLowerCase();
            targets.push('tx');
            i = next;
        } else if (arg === '--receipt') {
            const [value, next] = nextValue(i, '--receipt');
            if (value === null) return args;
            args.receipt = value;
            targets.push('receipt');
            i = next;
        } else if (arg === '--receipt-dir') {
            const [value, next] = nextValue(i, '--receipt-dir');
            if (value === null) return args;
            args.receiptDir = value;
            targets.push('receipt-dir');
            i = next;
        } else if (arg === '--out') {
            const [value, next] = nextValue(i, '--out');
            if (value === null) return args;
            args.out = value;
            i = next;
        } else if (arg === '--network') {
            const [value, next] = nextValue(i, '--network');
            if (value === null) return args;
            const normalized = value.trim().toLowerCase();
            if (normalized !== 'testnet' && normalized !== 'mainnet') {
                args.error = '--network must be testnet or mainnet.';
                return args;
            }
            args.network = normalized;
            i = next;
        } else if (arg === '--contract') {
            const [value, next] = nextValue(i, '--contract');
            if (value === null) return args;
            args.contractId = value.trim();
            i = next;
        } else if (arg.startsWith('-')) {
            args.error = `Unknown option: ${arg}`;
            return args;
        } else if (HEX64.test(arg.trim())) {
            args.hash = arg.trim().toLowerCase();
            targets.push('hash');
        } else if (arg.trim().toLowerCase().endsWith('.json')) {
            args.receipt = arg.trim();
            targets.push('receipt');
        } else {
            args.error = `Unrecognized target: ${arg}`;
            return args;
        }
    }

    if (args.error || args.help) return args;
    if (targets.length === 0) {
        args.error = 'Provide a digest, transaction hash, receipt file, receipt folder, or --all.';
    } else if (targets.length > 1) {
        args.error = 'Provide exactly one target: --hash, --tx, --receipt, --receipt-dir, or --all.';
    } else if (args.offline && !args.receipt && !args.receiptDir) {
        args.error = '--offline is only valid with --receipt or --receipt-dir.';
    }
    return args;
}

function asRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function explorerBase(network) {
    if (network !== 'testnet' && network !== 'mainnet') return null;
    return EXPLORER[network];
}

/** Validate an untrusted initai-proof-receipt/v1 object. */
export function validateReceipt(value) {
    const root = asRecord(value);
    if (!root) {
        return {
            ok: false,
            issues: [{ field: 'receipt', message: 'Receipt must be a JSON object.' }],
        };
    }
    const issues = [];
    const add = (field, message) => issues.push({ field, message });

    if (root.schema !== 'initai-proof-receipt/v1') {
        add('schema', 'Receipt schema must be initai-proof-receipt/v1.');
    }
    if (typeof root.generatedAt !== 'string' || Number.isNaN(Date.parse(root.generatedAt))) {
        add('generatedAt', 'Receipt generatedAt must be a valid ISO timestamp.');
    }
    const network = root.network;
    if (network !== 'testnet' && network !== 'mainnet') {
        add('network', 'Receipt network must be testnet or mainnet.');
    }
    const contractId = typeof root.contractId === 'string' ? root.contractId : '';
    if (!CONTRACT_ID.test(contractId)) {
        add('contractId', 'Receipt contractId must be a 56-character Stellar contract id.');
    }
    const reportDigest = typeof root.reportDigest === 'string' ? root.reportDigest : '';
    if (!HEX64.test(reportDigest)) {
        add('reportDigest', 'Receipt reportDigest must be a 64-character hex SHA-256.');
    }
    const previousDigest = root.previousDigest;
    if (previousDigest !== null) {
        if (typeof previousDigest !== 'string' || !HEX64.test(previousDigest)) {
            add('previousDigest', 'Receipt previousDigest must be null or a 64-character hex digest.');
        } else if (HEX64.test(reportDigest) && previousDigest.toLowerCase() === reportDigest.toLowerCase()) {
            add('previousDigest', 'Receipt previousDigest cannot equal the report digest.');
        }
    }
    const transactionHash = root.transactionHash;
    if (transactionHash !== null && (typeof transactionHash !== 'string' || !HEX64.test(transactionHash))) {
        add('transactionHash', 'Receipt transactionHash must be null or a 64-character hex hash.');
    }
    const submittingWallet = typeof root.submittingWallet === 'string' ? root.submittingWallet : '';
    if (!ACCOUNT_ID.test(submittingWallet)) {
        add('submittingWallet', 'Receipt submittingWallet must be a 56-character Stellar account id.');
    }
    if (root.reportReference !== null && typeof root.reportReference !== 'string') {
        add('reportReference', 'Receipt reportReference must be a string or null.');
    }
    if (root.reportTitle !== null && typeof root.reportTitle !== 'string') {
        add('reportTitle', 'Receipt reportTitle must be a string or null.');
    }
    if (
        root.ledgerSequence !== null &&
        (typeof root.ledgerSequence !== 'number' ||
            !Number.isInteger(root.ledgerSequence) ||
            root.ledgerSequence < 0)
    ) {
        add('ledgerSequence', 'Receipt ledgerSequence must be a non-negative integer or null.');
    }
    if (
        root.recordedAt !== null &&
        (typeof root.recordedAt !== 'string' || Number.isNaN(Date.parse(root.recordedAt)))
    ) {
        add('recordedAt', 'Receipt recordedAt must be a valid ISO timestamp or null.');
    }
    if (root.matchesCurrentContent !== null && typeof root.matchesCurrentContent !== 'boolean') {
        add('matchesCurrentContent', 'Receipt matchesCurrentContent must be a boolean or null.');
    }

    const verification = asRecord(root.verification);
    if (!verification) {
        add('verification', 'Receipt verification object is required.');
    } else {
        if (typeof verification.mirrorLookup !== 'string' || !MIRROR_STATES.has(verification.mirrorLookup)) {
            add('verification.mirrorLookup', 'Receipt mirrorLookup is not a recognized state.');
        }
        if (
            typeof verification.contractReadback !== 'string' ||
            !READBACK_STATES.has(verification.contractReadback)
        ) {
            add('verification.contractReadback', 'Receipt contractReadback is not a recognized state.');
        }
        const integrity = asRecord(verification.integrity);
        if (!integrity) {
            add('verification.integrity', 'Receipt verification.integrity object is required.');
        } else {
            if (typeof integrity.checked !== 'boolean') {
                add('verification.integrity.checked', 'Receipt integrity.checked must be a boolean.');
            }
            if (typeof integrity.ok !== 'boolean') {
                add('verification.integrity.ok', 'Receipt integrity.ok must be a boolean.');
            }
            if (
                !Array.isArray(integrity.issues) ||
                !integrity.issues.every((issue) => typeof issue === 'string')
            ) {
                add('verification.integrity.issues', 'Receipt integrity.issues must be a string array.');
            }
        }
    }

    const base = explorerBase(network);
    const explorer = asRecord(root.explorer);
    if (!explorer) {
        add('explorer', 'Receipt explorer links are required.');
    } else if (base) {
        const expectedTx =
            typeof transactionHash === 'string' && HEX64.test(transactionHash)
                ? `${base}/tx/${transactionHash}`
                : null;
        if (explorer.transaction !== expectedTx) {
            add('explorer.transaction', 'Receipt explorer.transaction does not match the transaction hash.');
        }
        const expectedContract = contractId ? `${base}/contract/${contractId}` : null;
        if (explorer.contract !== expectedContract) {
            add('explorer.contract', 'Receipt explorer.contract does not match the contract id.');
        }
        const expectedWallet = submittingWallet ? `${base}/account/${submittingWallet}` : null;
        if (explorer.wallet !== expectedWallet) {
            add('explorer.wallet', 'Receipt explorer.wallet does not match the submitting wallet.');
        }
    }

    if (typeof root.publicVerifyPath !== 'string') {
        add('publicVerifyPath', 'Receipt publicVerifyPath must be a string.');
    } else if ((network === 'testnet' || network === 'mainnet') && reportDigest.length > 0) {
        const expected = `/verify?hash=${reportDigest.toLowerCase()}&network=${network}`;
        if (root.publicVerifyPath !== expected) {
            add('publicVerifyPath', 'Receipt publicVerifyPath does not match its digest and network.');
        }
    }
    if (previousDigest === null) {
        if (root.previousProofPath !== null) {
            add('previousProofPath', 'Receipt previousProofPath must be null when there is no previous digest.');
        }
    } else if (typeof root.previousProofPath !== 'string') {
        add('previousProofPath', 'Receipt previousProofPath must be a string or null.');
    } else if (
        (network === 'testnet' || network === 'mainnet') &&
        typeof previousDigest === 'string' &&
        previousDigest.length > 0
    ) {
        const expected = `/verify?hash=${previousDigest.toLowerCase()}&network=${network}`;
        if (root.previousProofPath !== expected) {
            add('previousProofPath', 'Receipt previousProofPath does not match its previous digest and network.');
        }
    }

    if (typeof root.trustBoundary !== 'string' || root.trustBoundary.trim().length === 0) {
        add('trustBoundary', 'Receipt must include the trust-boundary disclosure.');
    } else if (root.trustBoundary !== TRUST_BOUNDARY) {
        add('trustBoundary', 'Receipt trustBoundary does not match the initai-proof-receipt/v1 statement.');
    }

    return { ok: issues.length === 0, issues };
}

function normalizeHex(value) {
    return value ? String(value).toLowerCase() : null;
}

/** Compare a validated receipt with live mirror + Soroban readback values. */
export function compareReceiptToLive(receipt, live) {
    const issues = [];
    const add = (field, message) => issues.push({ field, message });

    if (receipt.network !== live.network) {
        add('network', `Receipt network (${receipt.network}) differs from the live network (${live.network}).`);
    }
    if (receipt.contractId !== live.contractId) {
        add('contractId', 'Receipt contract id differs from the live contract.');
    }
    if (normalizeHex(receipt.reportDigest) !== normalizeHex(live.reportDigest)) {
        add('reportDigest', 'Receipt report digest differs from the live proof.');
    }
    if (normalizeHex(receipt.previousDigest) !== normalizeHex(live.previousDigest)) {
        add('previousDigest', 'Receipt previous digest differs from the live proof.');
    }
    if (
        receipt.transactionHash &&
        (!live.transactionHash || normalizeHex(receipt.transactionHash) !== normalizeHex(live.transactionHash))
    ) {
        add(
            'transactionHash',
            live.transactionHash
                ? 'Receipt transaction hash differs from the live mirror record.'
                : 'Live transaction hash is unavailable, so the receipt transaction hash could not be verified.',
        );
    }
    if (receipt.submittingWallet !== live.submittingWallet) {
        add('submittingWallet', 'Receipt submitting wallet differs from the live proof.');
    }
    if ((receipt.reportReference ?? null) !== (live.reportReference ?? null)) {
        add('reportReference', 'Receipt report reference differs from the live proof.');
    }
    if (
        receipt.reportTitle !== null &&
        live.reportTitle !== null &&
        receipt.reportTitle !== live.reportTitle
    ) {
        add('reportTitle', 'Receipt report title differs from the public mirror record.');
    }
    if (
        receipt.ledgerSequence !== null &&
        (live.ledgerSequence === null || receipt.ledgerSequence !== live.ledgerSequence)
    ) {
        add('ledgerSequence', 'Receipt ledger sequence differs from the live proof.');
    }
    if (
        receipt.matchesCurrentContent !== null &&
        live.matchesCurrentContent !== null &&
        receipt.matchesCurrentContent !== live.matchesCurrentContent
    ) {
        add('matchesCurrentContent', 'Receipt content-match status differs from the public mirror record.');
    }
    if (receipt.verification.contractReadback === 'verified' && !live.contractVerified) {
        add('contractReadback', 'Receipt claims a verified contract readback, but the live contract readback is unavailable.');
    }
    if (receipt.verification.mirrorLookup === 'found' && !live.mirrorFound) {
        add('mirrorLookup', 'Receipt claims a public mirror record, but the live lookup did not return one.');
    }

    return { checked: live.mirrorFound || live.contractVerified, ok: issues.length === 0, issues };
}

/** Compare one public-directory entry with the direct Soroban verify(hash) record. */
export function compareDirectoryEntryToChain(entry, chain) {
    if (!chain) {
        return {
            ok: false,
            issues: [{ field: 'chain', message: 'verify(hash) returned no on-chain record.' }],
        };
    }
    const issues = [];
    const add = (field, message) => issues.push({ field, message });
    if (normalizeHex(entry.stellarHash) !== normalizeHex(chain.hash)) {
        add('stellarHash', 'Directory digest differs from the on-chain digest.');
    }
    if (entry.wallet !== chain.submitter) {
        add('wallet', 'Directory submitting wallet differs from the on-chain submitter.');
    }
    if (String(entry.reportId) !== String(chain.reportId)) {
        add('reportId', 'Directory report reference differs from the on-chain report_id.');
    }
    if (normalizeHex(entry.prevHash) !== normalizeHex(chain.prevHash)) {
        add('prevHash', 'Directory previous digest differs from the on-chain prev_hash.');
    }
    if (
        typeof entry.ledger === 'number' &&
        chain.ledgerSequence != null &&
        entry.ledger !== chain.ledgerSequence
    ) {
        add('ledger', 'Directory ledger differs from the on-chain ledger_sequence.');
    }
    return { ok: issues.length === 0, issues };
}

/* ---------- live verification ---------- */

async function requestJson(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: {
            accept: 'application/json',
            'user-agent': 'INIT.AI-verify-proof/1.0',
            ...(options.headers ?? {}),
        },
    });
    const text = await res.text();
    let body = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch {
        body = text;
    }
    if (!res.ok) {
        const err = new Error(`${res.status} ${url}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
        err.status = res.status;
        err.body = body;
        throw err;
    }
    return body;
}

async function fetchMirror(digest, network) {
    try {
        const lookup = await requestJson(
            `${API}/api/stellar/attestation/${digest}?network=${network}`,
        );
        return { found: true, lookup, notFound: false, error: null };
    } catch (err) {
        if (err?.status === 404) {
            return { found: false, lookup: null, notFound: true, error: null };
        }
        return {
            found: false,
            lookup: null,
            notFound: false,
            error: err instanceof Error ? err.message : String(err),
        };
    }
}

function nativeAttestation(native) {
    if (!native || typeof native !== 'object') return null;
    const hashBytes = native.hash;
    const prevBytes = native.prev_hash ?? native.prevHash ?? null;
    const hex = (bytes) =>
        bytes instanceof Uint8Array || Array.isArray(bytes)
            ? Buffer.from(bytes).toString('hex')
            : null;
    return {
        hash: hex(hashBytes),
        reportId: native.report_id != null ? String(native.report_id) : null,
        submitter: native.submitter != null ? String(native.submitter) : null,
        ledgerSequence: native.ledger_sequence != null ? Number(native.ledger_sequence) : null,
        recordedAt: native.recorded_at != null ? Number(native.recorded_at) : null,
        prevHash: prevBytes ? hex(prevBytes) : null,
    };
}

async function fetchChainAttestation(digest, network, contractId) {
    const { Account, Contract, Networks, TransactionBuilder, rpc, scValToNative, xdr } =
        await import('@stellar/stellar-sdk');
    const server = new rpc.Server(RPC_URLS[network], { allowHttp: false });
    const source = await server
        .getAccount(READ_ONLY_SOURCE)
        .catch(() => new Account(READ_ONLY_SOURCE, '0'));
    const tx = new TransactionBuilder(source, {
        fee: '100',
        networkPassphrase: network === 'mainnet' ? Networks.MAINNET : Networks.TESTNET,
    })
        .addOperation(
            new Contract(contractId).call(
                'verify',
                xdr.ScVal.scvBytes(Buffer.from(digest, 'hex')),
            ),
        )
        .setTimeout(60)
        .build();
    const sim = await server.simulateTransaction(tx);
    if (sim.error) throw new Error(sim.error);
    const retval = sim.result?.retval ?? sim.results?.[0]?.retval;
    if (!retval) throw new Error('verify(hash) simulation returned no result');
    return nativeAttestation(scValToNative(retval));
}

function addCheck(checks, name, ok, detail) {
    checks.push({ name, ok: Boolean(ok), detail });
}

function emitOut(args, payload) {
    if (!args.out) return null;
    const absolute = resolve(args.out);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    if (!args.json) console.log(`Wrote ${absolute}`);
    return absolute;
}

function receiptSummaryFields(receipt) {
    return {
        schema: receipt.schema,
        network: receipt.network,
        contractId: receipt.contractId,
        reportDigest: receipt.reportDigest,
        transactionHash: receipt.transactionHash,
        submittingWallet: receipt.submittingWallet,
        reportReference: receipt.reportReference,
        ledgerSequence: receipt.ledgerSequence,
    };
}

async function verifyReceiptLive(receipt, receiptFile, network, contractId) {
    const digest = receipt.reportDigest.toLowerCase();
    const checks = [];
    const mirror = await fetchMirror(digest, network);
    let chain = null;
    let chainError = null;
    try {
        chain = await fetchChainAttestation(digest, network, contractId);
    } catch (err) {
        chainError = err instanceof Error ? err.message : String(err);
    }

    if (mirror.error) {
        addCheck(checks, 'public-mirror', false, mirror.error);
    } else if (!mirror.found) {
        addCheck(checks, 'public-mirror', true, 'not found (chain-only proof)');
    } else {
        const lookup = mirror.lookup;
        const mirrorMatchesChain =
            lookup.stellarHash?.toLowerCase() === digest &&
            lookup.contractId === contractId &&
            lookup.network === network &&
            (!chain ||
                (lookup.wallet === chain.submitter &&
                    String(lookup.reportId) === String(chain.reportId) &&
                    normalizeHex(lookup.prevHash) === normalizeHex(chain.prevHash)));
        addCheck(checks, 'public-mirror', true, {
            reportId: lookup.reportId,
            reportTitle: lookup.reportTitle,
            matchesCurrentContent: lookup.matchesCurrentContent,
            txHash: lookup.txHash,
        });
        addCheck(checks, 'mirror-vs-chain', mirrorMatchesChain, {
            wallet: lookup.wallet,
            reportReference: String(lookup.reportId),
            previousDigest: lookup.prevHash ?? null,
        });
    }

    if (chainError) {
        addCheck(checks, 'soroban-verify', false, chainError);
    } else if (!chain) {
        addCheck(checks, 'soroban-verify', false, 'verify(hash) returned no record on this contract');
    } else {
        addCheck(checks, 'soroban-verify', chain.hash?.toLowerCase() === digest, {
            hash: chain.hash,
            reportId: chain.reportId,
            submitter: chain.submitter,
            ledgerSequence: chain.ledgerSequence,
            recordedAt: chain.recordedAt,
            prevHash: chain.prevHash,
        });
    }

    const integrityOk =
        !receipt.verification.integrity.checked || receipt.verification.integrity.ok;
    addCheck(checks, 'receipt-integrity', integrityOk, {
        checked: receipt.verification.integrity.checked,
        ok: receipt.verification.integrity.ok,
        issues: receipt.verification.integrity.issues,
    });
    const liveSnapshot = {
        network,
        contractId,
        reportDigest: chain?.hash ?? mirror.lookup?.stellarHash ?? digest,
        previousDigest: chain ? chain.prevHash : (mirror.lookup?.prevHash ?? null),
        transactionHash: mirror.lookup?.txHash ?? receipt.transactionHash ?? null,
        submittingWallet: chain?.submitter ?? mirror.lookup?.wallet ?? '',
        reportReference:
            chain?.reportId ?? (mirror.lookup ? String(mirror.lookup.reportId) : receipt.reportReference),
        reportTitle: mirror.lookup?.reportTitle ?? null,
        ledgerSequence: chain?.ledgerSequence ?? null,
        matchesCurrentContent: mirror.lookup?.matchesCurrentContent ?? null,
        mirrorFound: mirror.found,
        contractVerified: Boolean(chain),
    };
    const receiptComparison = compareReceiptToLive(receipt, liveSnapshot);
    addCheck(checks, 'receipt-matches-live', receiptComparison.ok, {
        checked: receiptComparison.checked,
        issues: receiptComparison.issues,
    });

    const ok = checks.every((check) => check.ok);
    const passed = checks.filter((check) => check.ok).length;
    return {
        tool: 'scripts/verify-proof.mjs',
        api: API,
        web: WEB,
        network,
        contractId,
        digest,
        txHash: mirror.lookup?.txHash ?? receipt.transactionHash ?? null,
        mirror: mirror.found
            ? { found: true, lookup: mirror.lookup }
            : { found: false, notFound: mirror.notFound, error: mirror.error },
        txLookup: null,
        chain,
        chainError,
        receipt: {
            file: receiptFile,
            schema: receipt.schema,
            reportDigest: receipt.reportDigest,
            transactionHash: receipt.transactionHash,
            comparison: receiptComparison,
        },
        checks,
        ok,
        summary: { checksPassed: passed, checksTotal: checks.length },
    };
}

async function runReceiptBatch(args) {
    const directory = resolve(args.receiptDir);
    let names;
    try {
        names = readdirSync(directory, { withFileTypes: true })
            .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.json'))
            .map((entry) => entry.name)
            .sort();
    } catch (err) {
        const message = err instanceof Error ? err.message : `Could not read folder ${directory}.`;
        const result = {
            tool: 'scripts/verify-proof.mjs',
            mode: args.offline ? 'batch-receipts-offline' : 'batch-receipts',
            directory,
            ok: false,
            error: message,
            files: [],
            summary: { checked: 0, passed: 0, failed: 0 },
        };
        emitOut(args, result);
        if (args.json) console.log(JSON.stringify(result, null, 2));
        else console.error(`FAIL  receipt-dir — ${message}`);
        return 1;
    }
    if (names.length === 0) {
        const result = {
            tool: 'scripts/verify-proof.mjs',
            mode: args.offline ? 'batch-receipts-offline' : 'batch-receipts',
            directory,
            ok: false,
            error: 'No .json receipt files found.',
            files: [],
            summary: { checked: 0, passed: 0, failed: 0 },
        };
        emitOut(args, result);
        if (args.json) console.log(JSON.stringify(result, null, 2));
        else console.error(`FAIL  receipt-dir — no .json receipt files found in ${directory}`);
        return 1;
    }

    const files = [];
    for (const name of names) {
        const filePath = join(directory, name);
        let raw;
        try {
            raw = readFileSync(filePath, 'utf8');
        } catch (err) {
            files.push({
                file: name,
                ok: false,
                stage: 'read',
                error: err instanceof Error ? err.message : String(err),
            });
            continue;
        }
        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch {
            files.push({ file: name, ok: false, stage: 'json', error: 'Receipt is not valid JSON.' });
            continue;
        }
        const validation = validateReceipt(parsed);
        if (!validation.ok) {
            files.push({ file: name, ok: false, stage: 'schema', issues: validation.issues });
            continue;
        }
        if (args.offline) {
            files.push({ file: name, ok: true, receipt: receiptSummaryFields(parsed) });
            continue;
        }
        const fileNetwork = args.network ?? parsed.network ?? 'testnet';
        if (parsed.network !== fileNetwork) {
            files.push({
                file: name,
                ok: false,
                stage: 'network',
                error: `Receipt network (${parsed.network}) does not match --network ${fileNetwork}.`,
            });
            continue;
        }
        const contractId = args.contractId ?? parsed.contractId ?? DEFAULT_CONTRACTS[fileNetwork];
        if (!contractId || !CONTRACT_ID.test(contractId)) {
            files.push({
                file: name,
                ok: false,
                stage: 'contract',
                error: `A valid contract id is required for ${fileNetwork}.`,
            });
            continue;
        }
        const verification = await verifyReceiptLive(parsed, filePath, fileNetwork, contractId);
        files.push({
            file: name,
            ok: verification.ok,
            receipt: receiptSummaryFields(parsed),
            summary: verification.summary,
            checks: verification.checks,
            verification,
        });
    }

    const passed = files.filter((entry) => entry.ok).length;
    const failed = files.length - passed;
    const result = {
        tool: 'scripts/verify-proof.mjs',
        mode: args.offline ? 'batch-receipts-offline' : 'batch-receipts',
        api: API,
        directory,
        files,
        summary: { checked: files.length, passed, failed },
        ok: files.length > 0 && failed === 0,
    };
    emitOut(args, result);
    if (args.json) {
        console.log(JSON.stringify(result, null, 2));
    } else {
        console.log(
            `${result.ok ? 'PASS' : 'FAIL'}  receipt folder — ${files.length} file(s) in ${directory}`,
        );
        for (const entry of files) {
            if (entry.ok) {
                console.log(
                    `PASS  ${entry.file} — ${entry.verification ? `${entry.summary.checksPassed}/${entry.summary.checksTotal} live checks` : 'valid receipt schema'}`,
                );
            } else {
                console.log(
                    `FAIL  ${entry.file} — ${
                        entry.error ??
                        (entry.issues
                            ? entry.issues.map((issue) => `${issue.field}: ${issue.message}`).join('; ')
                            : 'verification failed')
                    }`,
                );
                if (entry.checks) {
                    for (const check of entry.checks.filter((item) => !item.ok)) {
                        console.log(
                            `        - ${check.name}: ${
                                typeof check.detail === 'string'
                                    ? check.detail
                                    : JSON.stringify(check.detail)
                            }`,
                        );
                    }
                }
            }
        }
        console.log(
            `\nReceipt batch: ${result.ok ? 'PASS' : 'FAIL'} (${passed}/${files.length} passed)`,
        );
    }
    return result.ok ? 0 : 1;
}

async function runAuditAll(args) {
    const network = args.network ?? 'testnet';
    if (network !== 'testnet' && network !== 'mainnet') {
        console.error('Network must be testnet or mainnet.');
        return 2;
    }
    const contractId = args.contractId ?? DEFAULT_CONTRACTS[network];
    if (!contractId || !CONTRACT_ID.test(contractId)) {
        console.error(
            `A valid contract id is required for ${network}. Pass --contract <C...> or set STELLAR_*_CONTRACT_ID.`,
        );
        return 2;
    }

    const entries = [];
    let pages = 0;
    let reportedTotal = null;
    let adoption = null;
    let offset = 0;
    try {
        while (true) {
            const page = await requestJson(
                `${API}/api/stellar/attestations?network=${network}&contractId=${contractId}&limit=100&offset=${offset}`,
            );
            if (pages === 0) {
                reportedTotal = typeof page.total === 'number' ? page.total : null;
                adoption = page.adoption ?? null;
            }
            pages += 1;
            if (Array.isArray(page.attestations)) entries.push(...page.attestations);
            if (!page.hasMore || page.nextOffset == null) break;
            offset = page.nextOffset;
            if (pages >= 100) throw new Error('Directory pagination exceeded 100 pages.');
        }
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (args.json) {
            console.log(
                JSON.stringify(
                    { tool: 'scripts/verify-proof.mjs', mode: 'audit-all', ok: false, error: message },
                    null,
                    2,
                ),
            );
        } else {
            console.error(`FAIL  directory-audit — ${message}`);
        }
        return 1;
    }

    const audits = [];
    for (const entry of entries) {
        let chain = null;
        let chainError = null;
        try {
            chain = await fetchChainAttestation(entry.stellarHash, network, contractId);
        } catch (err) {
            chainError = err instanceof Error ? err.message : String(err);
        }
        const comparison = chainError
            ? { ok: false, issues: [{ field: 'chain', message: chainError }] }
            : compareDirectoryEntryToChain(entry, chain);
        audits.push({
            reportId: entry.reportId ?? null,
            reportTitle: entry.reportTitle ?? null,
            digest: entry.stellarHash,
            wallet: entry.wallet ?? null,
            ledger: entry.ledger ?? null,
            ok: comparison.ok,
            issues: comparison.issues,
            chainRecord: chain,
        });
    }

    const failed = audits.filter((audit) => !audit.ok);
    const countOk =
        reportedTotal === entries.length &&
        (!adoption || adoption.confirmedAttestations === entries.length);
    const ok = countOk && entries.length > 0 && failed.length === 0;
    const result = {
        tool: 'scripts/verify-proof.mjs',
        mode: 'audit-all',
        api: API,
        network,
        contractId,
        directory: {
            pages,
            reportedTotal,
            fetched: entries.length,
            adoption,
        },
        summary: {
            checked: audits.length,
            verified: audits.length - failed.length,
            failed: failed.length,
        },
        audits,
        ok,
    };

    emitOut(args, result);

    if (args.json) {
        console.log(JSON.stringify(result, null, 2));
    } else {
        console.log(`${ok ? 'PASS' : 'FAIL'}  registry audit — Stellar ${network === 'mainnet' ? 'Mainnet' : 'Testnet'}`);
        console.log(`      contract ${contractId}`);
        console.log(
            `      directory ${entries.length} fetched across ${pages} page${pages === 1 ? '' : 's'} (reported total ${reportedTotal ?? '—'})`,
        );
        console.log('');
        console.log(
            `${countOk && entries.length > 0 ? 'PASS' : 'FAIL'}  directory-count — ${entries.length} proof(s) fetched; adoption reports ${adoption?.confirmedAttestations ?? '—'}`,
        );
        for (const audit of audits) {
            const label = `${audit.reportTitle || 'Untitled report'} · report #${audit.reportId ?? '—'} · ${shortHex(audit.digest)}`;
            if (audit.ok) {
                console.log(`PASS  soroban-verify — ${label}`);
            } else {
                console.log(`FAIL  soroban-verify — ${label}`);
                for (const issue of audit.issues) {
                    console.log(`        - ${issue.field}: ${issue.message}`);
                }
            }
        }
        console.log(
            `\nRegistry audit: ${ok ? 'PASS' : 'FAIL'} (${audits.length - failed.length}/${audits.length} proofs verified on-chain)`,
        );
    }
    return ok ? 0 : 1;
}

function shortHex(value, head = 8, tail = 6) {
    if (!value) return '—';
    return value.length <= head + tail + 3
        ? value
        : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

async function run(argv) {
    const args = parseArgs(argv);
    if (args.help) {
        printHelp();
        return 0;
    }
    if (args.error) {
        console.error(`Error: ${args.error}\n`);
        printHelp();
        return 2;
    }
    if (args.all) {
        return runAuditAll(args);
    }
    if (args.receiptDir) {
        return runReceiptBatch(args);
    }

    let receipt = null;
    let receiptFile = null;
    if (args.receipt) {
        receiptFile = args.receipt;
        let raw;
        try {
            raw = readFileSync(receiptFile, 'utf8');
        } catch (err) {
            const message =
                err instanceof Error ? err.message : `Could not read receipt ${receiptFile}.`;
            if (args.json) {
                console.log(JSON.stringify({ ok: false, error: message, receiptFile }, null, 2));
            } else {
                console.error(`FAIL  receipt-read — ${message}`);
            }
            return 1;
        }
        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch {
            const message = 'Receipt is not valid JSON.';
            if (args.json) {
                console.log(JSON.stringify({ ok: false, error: message, receiptFile }, null, 2));
            } else {
                console.error(`FAIL  receipt-json — ${message}`);
            }
            return 1;
        }
        const validation = validateReceipt(parsed);
        if (!validation.ok) {
            if (args.json) {
                console.log(
                    JSON.stringify(
                        { ok: false, receiptFile, checks: [{ name: 'receipt-schema', ok: false, detail: validation.issues }] },
                        null,
                        2,
                    ),
                );
            } else {
                console.error('FAIL  receipt-schema — the receipt is not a valid initai-proof-receipt/v1 file:');
                for (const issue of validation.issues) {
                    console.error(`  - ${issue.field}: ${issue.message}`);
                }
            }
            return 1;
        }
        receipt = parsed;
        if (args.offline) {
            const result = {
                tool: 'scripts/verify-proof.mjs',
                mode: 'offline-receipt',
                receiptFile,
                receipt: {
                    schema: receipt.schema,
                    network: receipt.network,
                    contractId: receipt.contractId,
                    reportDigest: receipt.reportDigest,
                    transactionHash: receipt.transactionHash,
                    submittingWallet: receipt.submittingWallet,
                    reportReference: receipt.reportReference,
                    ledgerSequence: receipt.ledgerSequence,
                },
                checks: [{ name: 'receipt-schema', ok: true, detail: 'initai-proof-receipt/v1' }],
                ok: true,
            };
            emitOut(args, result);
            if (args.json) {
                console.log(JSON.stringify(result, null, 2));
            } else {
                console.log(`PASS  receipt-schema — ${receipt.schema}`);
                console.log(`      network ${receipt.network} · contract ${receipt.contractId}`);
                console.log(`      digest ${receipt.reportDigest}`);
                console.log(
                    `      wallet ${receipt.submittingWallet} · report ${receipt.reportReference ?? '—'} · ledger ${receipt.ledgerSequence ?? '—'}`,
                );
                console.log('\nOffline receipt validation: PASS (1/1 checks; live comparison skipped)');
            }
            return 0;
        }
    }

    const network = args.network ?? receipt?.network ?? 'testnet';
    if (network !== 'testnet' && network !== 'mainnet') {
        console.error('Network must be testnet or mainnet.');
        return 2;
    }
    if (receipt && receipt.network !== network) {
        console.error(
            `Error: receipt network (${receipt.network}) does not match --network ${network}.`,
        );
        return 2;
    }

    let txLookup = null;
    let txHash = args.tx ?? receipt?.transactionHash ?? null;
    let digest = args.hash ?? receipt?.reportDigest?.toLowerCase() ?? null;
    if (!digest && args.tx) {
        try {
            txLookup = await requestJson(
                `${API}/api/stellar/attestation/tx/${args.tx}?network=${network}`,
            );
            digest = txLookup.stellarHash?.toLowerCase() ?? null;
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            if (args.json) {
                console.log(JSON.stringify({ ok: false, error: message }, null, 2));
            } else {
                console.error(`FAIL  public-tx-lookup — ${message}`);
            }
            return 1;
        }
    }
    if (!digest || !HEX64.test(digest)) {
        console.error('Could not determine a valid 64-character report digest.');
        return 2;
    }
    digest = digest.toLowerCase();
    txHash = txLookup?.txHash ?? txHash;

    const contractId =
        args.contractId ??
        receipt?.contractId ??
        txLookup?.contractId ??
        DEFAULT_CONTRACTS[network];
    if (!contractId || !CONTRACT_ID.test(contractId)) {
        console.error(
            `A valid contract id is required for ${network}. Pass --contract <C...> or set STELLAR_*_CONTRACT_ID.`,
        );
        return 2;
    }

    const checks = [];
    const mirror = await fetchMirror(digest, network);
    let chain = null;
    let chainError = null;
    try {
        chain = await fetchChainAttestation(digest, network, contractId);
    } catch (err) {
        chainError = err instanceof Error ? err.message : String(err);
    }

    if (args.tx) {
        addCheck(
            checks,
            'public-tx-lookup',
            txLookup?.stellarHash?.toLowerCase() === digest &&
                txLookup?.txHash?.toLowerCase() === args.tx &&
                txLookup?.network === network,
            {
                source: txLookup?.source ?? null,
                resolvedDigest: txLookup?.stellarHash ?? null,
                contractId: txLookup?.contractId ?? null,
            },
        );
        if (txLookup?.contractId) {
            addCheck(
                checks,
                'tx-contract-match',
                txLookup.contractId === contractId,
                { resolvedContract: txLookup.contractId, expectedContract: contractId },
            );
        }
    }

    if (mirror.error) {
        addCheck(checks, 'public-mirror', false, mirror.error);
    } else if (!mirror.found) {
        addCheck(checks, 'public-mirror', true, 'not found (chain-only proof)');
    } else {
        const lookup = mirror.lookup;
        const mirrorMatchesChain =
            lookup.stellarHash?.toLowerCase() === digest &&
            lookup.contractId === contractId &&
            lookup.network === network &&
            (!chain ||
                (lookup.wallet === chain.submitter &&
                    String(lookup.reportId) === String(chain.reportId) &&
                    normalizeHex(lookup.prevHash) === normalizeHex(chain.prevHash)));
        addCheck(checks, 'public-mirror', true, {
            reportId: lookup.reportId,
            reportTitle: lookup.reportTitle,
            matchesCurrentContent: lookup.matchesCurrentContent,
            txHash: lookup.txHash,
        });
        addCheck(checks, 'mirror-vs-chain', mirrorMatchesChain, {
            wallet: lookup.wallet,
            reportReference: String(lookup.reportId),
            previousDigest: lookup.prevHash ?? null,
        });
    }

    if (chainError) {
        addCheck(checks, 'soroban-verify', false, chainError);
    } else if (!chain) {
        addCheck(checks, 'soroban-verify', false, 'verify(hash) returned no record on this contract');
    } else {
        addCheck(
            checks,
            'soroban-verify',
            chain.hash?.toLowerCase() === digest,
            {
                hash: chain.hash,
                reportId: chain.reportId,
                submitter: chain.submitter,
                ledgerSequence: chain.ledgerSequence,
                recordedAt: chain.recordedAt,
                prevHash: chain.prevHash,
            },
        );
    }

    let receiptComparison = null;
    if (receipt) {
        const integrityOk =
            !receipt.verification.integrity.checked || receipt.verification.integrity.ok;
        addCheck(checks, 'receipt-integrity', integrityOk, {
            checked: receipt.verification.integrity.checked,
            ok: receipt.verification.integrity.ok,
            issues: receipt.verification.integrity.issues,
        });
        const liveSnapshot = {
            network,
            contractId,
            reportDigest: chain?.hash ?? mirror.lookup?.stellarHash ?? digest,
            previousDigest: chain
                ? chain.prevHash
                : (mirror.lookup?.prevHash ?? null),
            transactionHash: mirror.lookup?.txHash ?? txLookup?.txHash ?? null,
            submittingWallet: chain?.submitter ?? mirror.lookup?.wallet ?? '',
            reportReference: chain?.reportId ??
                (mirror.lookup ? String(mirror.lookup.reportId) : txLookup?.reportRef ?? null),
            reportTitle: mirror.lookup?.reportTitle ?? null,
            ledgerSequence: chain?.ledgerSequence ??
                (typeof txLookup?.ledger === 'number' ? txLookup.ledger : null),
            matchesCurrentContent: mirror.lookup?.matchesCurrentContent ?? null,
            mirrorFound: mirror.found,
            contractVerified: Boolean(chain),
        };
        receiptComparison = compareReceiptToLive(receipt, liveSnapshot);
        addCheck(checks, 'receipt-matches-live', receiptComparison.ok, {
            checked: receiptComparison.checked,
            issues: receiptComparison.issues,
        });
    }

    const ok = checks.every((check) => check.ok);
    const passed = checks.filter((check) => check.ok).length;
    const result = {
        tool: 'scripts/verify-proof.mjs',
        api: API,
        web: WEB,
        network,
        contractId,
        digest,
        txHash,
        mirror: mirror.found
            ? { found: true, lookup: mirror.lookup }
            : { found: false, notFound: mirror.notFound, error: mirror.error },
        txLookup,
        chain,
        chainError,
        receipt: receipt
            ? {
                  file: receiptFile,
                  schema: receipt.schema,
                  reportDigest: receipt.reportDigest,
                  transactionHash: receipt.transactionHash,
                  comparison: receiptComparison,
              }
            : null,
        checks,
        ok,
        summary: { checksPassed: passed, checksTotal: checks.length },
    };

    emitOut(args, result);

    if (args.json) {
        console.log(JSON.stringify(result, null, 2));
    } else {
        console.log(`${ok ? 'PASS' : 'FAIL'}  proof verification — Stellar ${network === 'mainnet' ? 'Mainnet' : 'Testnet'}`);
        console.log(`      contract ${contractId}`);
        console.log(`      digest   ${digest}`);
        if (txHash) console.log(`      tx       ${txHash}`);
        if (receiptFile) console.log(`      receipt  ${receiptFile}`);
        console.log('');
        for (const check of checks) {
            const detail =
                typeof check.detail === 'string'
                    ? check.detail
                    : JSON.stringify(check.detail);
            console.log(`${check.ok ? 'PASS' : 'FAIL'}  ${check.name} — ${detail}`);
        }
        console.log(`\nProof verification: ${ok ? 'PASS' : 'FAIL'} (${passed}/${checks.length} checks)`);
    }
    return ok ? 0 : 1;
}

const isMain =
    process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
    run(process.argv.slice(2))
        .then((code) => {
            process.exitCode = code;
        })
        .catch((err) => {
            console.error(err);
            process.exitCode = 1;
        });
}

export { run, TRUST_BOUNDARY };
