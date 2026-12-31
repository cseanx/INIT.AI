#!/usr/bin/env node
/**
 * Week 4 validation: reviewer-facing, keyless checks of the live Stellar
 * integration, public APIs, adoption target, canonicalization determinism,
 * committed contract artifact, and direct Soroban verify(hash) readback.
 *
 * Usage:
 *   node scripts/week4-validate.mjs [--out docs/week-4/validation-output.json]
 *
 * Proof and RPC reads are public. The report checks need a signed-in session:
 * set INITAI_SESSION to the value of your `initai_session` cookie.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    Account,
    Address,
    Contract,
    Networks,
    TransactionBuilder,
    nativeToScVal,
    rpc,
    scValToNative,
    xdr,
} from '@stellar/stellar-sdk';

const API = (process.env.INITAI_API ?? 'https://api.initai.site').replace(/\/$/, '');
const WEB = (process.env.INITAI_WEB ?? 'https://www.initai.site').replace(/\/$/, '');
const RPC = (process.env.SOROBAN_RPC ?? 'https://soroban-testnet.stellar.org').replace(/\/$/, '');
const NETWORK = 'testnet';
const CONTRACT_ID =
    process.env.STELLAR_TESTNET_CONTRACT_ID ??
    'CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3';
const READ_ONLY_SOURCE = 'GAVQ7SYP6ZTGDASVMOVA3SNO2IAJIJYH6F6BOFWX465CPMQ4GVIO43LS';
const SIMULATION_SOURCE =
    process.env.STELLAR_SOURCE ??
    'GBBU32EB3VNOIGDS6GUJ6JWWONQ6NP73BRG6IVE5D4BV3LCTYEJJFAHY';
const MIN_RECEIPTS = 3;
const MIN_WALLETS = 2;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
let outPath = null;
for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') outPath = resolve(argv[++i] ?? '');
    else if (argv[i] === '--help' || argv[i] === '-h') {
        console.log('Usage: node scripts/week4-validate.mjs [--out <path>]');
        process.exit(0);
    }
}

const SESSION = process.env.INITAI_SESSION;
/** The session cookie goes to the API only. */
const sessionHeaders = (url) =>
    SESSION && url.startsWith(`${API}/`) ? { cookie: `initai_session=${SESSION}` } : {};

const checks = [];
function addCheck(name, ok, detail) {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}

async function requestJson(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: {
            accept: 'application/json',
            'user-agent': 'INIT.AI-week4-validate/1.0',
            ...sessionHeaders(url),
            ...(options.headers ?? {}),
        },
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
        throw new Error(`${res.status} ${url}: ${JSON.stringify(body)}`);
    }
    return body;
}

/** Like requestJson, but returns status/body for expected failure-path probes. */
async function requestStatus(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: {
            accept: 'application/json',
            'user-agent': 'INIT.AI-week4-validate/1.0',
            ...(options.headers ?? {}),
        },
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
}

const isHex64 = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);

function short(value, head = 8, tail = 6) {
    if (!value) return null;
    return value.length <= head + tail + 3 ? value : `${value.slice(0, head)}...${value.slice(-tail)}`;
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

async function simulateRead(server, operation) {
    const source = await server
        .getAccount(READ_ONLY_SOURCE)
        .catch(() => new Account(READ_ONLY_SOURCE, '0'));
    const tx = new TransactionBuilder(source, {
        fee: '100',
        networkPassphrase: Networks.TESTNET,
    })
        .addOperation(operation)
        .setTimeout(60)
        .build();
    const sim = await server.simulateTransaction(tx);
    if (sim.error) throw new Error(sim.error);
    const retval = sim.result?.retval ?? sim.results?.[0]?.retval;
    if (!retval) throw new Error('Simulation returned no retval');
    return scValToNative(retval);
}

let report = null;
try {
    // 1. Public API health
    const health = await requestJson(`${API}/api/health`);
    addCheck('api-health', health?.status === 'ok', health);

    // 2. Active-v3 production receipts and adoption target
    const reports = await requestJson(`${API}/api/reports?network=${NETWORK}`);
    const receipts = [];
    for (const rep of reports) {
        if (!rep?.id) continue;
        if (!rep.attestationCount && !rep.attestedCurrent) continue;
        const raw = await requestJson(
            `${API}/api/reports/${rep.id}/attestation?network=${NETWORK}`,
        );
        const records = Array.isArray(raw) ? raw : [raw];
        for (const rec of records) {
            if (!rec || rec.contractId !== CONTRACT_ID) continue;
            if (rec.status !== 'confirmed' || rec.network !== NETWORK) continue;
            receipts.push({
                reportId: rep.id,
                title: rep.title,
                digest: rec.stellarHash,
                prevHash: rec.prevHash ?? null,
                txHash: rec.txHash,
                wallet: rec.wallet,
                ledger: rec.meta?.ledger ?? null,
                status: rec.status,
                source: rec.meta?.source ?? null,
                verifiedVia: rec.meta?.verified_via ?? null,
                createdAt: rec.createdAt ?? null,
                explorerTx: `https://stellar.expert/explorer/testnet/tx/${rec.txHash}`,
                verifyUrl: `${WEB}/verify?hash=${rec.stellarHash}&network=${NETWORK}`,
            });
        }
    }
    receipts.sort((a, b) => a.reportId - b.reportId);
    const uniqueWallets = [...new Set(receipts.map((r) => r.wallet))].sort();
    addCheck(
        'adoption-target',
        receipts.length >= MIN_RECEIPTS && uniqueWallets.length >= MIN_WALLETS,
        {
            activeV3ProductionAttestations: receipts.length,
            uniqueWallets: uniqueWallets.length,
            target: `>= ${MIN_RECEIPTS} attestations across >= ${MIN_WALLETS} wallets`,
        },
    );
    addCheck(
        'receipt-fields',
        receipts.length > 0 &&
            receipts.every(
                (r) =>
                    isHex64(r.digest) &&
                    isHex64(r.txHash) &&
                    typeof r.wallet === 'string' &&
                    r.wallet.startsWith('G') &&
                    r.status === 'confirmed',
            ),
        `${receipts.length} confirmed active-v3 receipt(s) have digest, tx hash, and wallet`,
    );

    const sample = receipts.find((r) => r.reportId === 22) ?? receipts[receipts.length - 1];
    if (!sample) throw new Error('No active-v3 production attestation found');

    // 3. Public lookup by digest
    const lookup = await requestJson(
        `${API}/api/stellar/attestation/${sample.digest}?network=${NETWORK}`,
    );
    addCheck(
        'public-lookup-by-digest',
        lookup?.contractId === CONTRACT_ID &&
            lookup?.txHash === sample.txHash &&
            lookup?.wallet === sample.wallet &&
            lookup?.status === 'confirmed' &&
            lookup?.network === NETWORK,
        {
            reportId: lookup?.reportId,
            reportTitle: lookup?.reportTitle,
            matchesCurrentContent: lookup?.matchesCurrentContent,
        },
    );

    // 4. Public transaction-hash lookup
    const txLookup = await requestJson(
        `${API}/api/stellar/attestation/tx/${sample.txHash}?network=${NETWORK}`,
    );
    addCheck(
        'public-lookup-by-tx-hash',
        txLookup?.stellarHash === sample.digest &&
            txLookup?.contractId === CONTRACT_ID &&
            txLookup?.wallet === sample.wallet,
        { source: txLookup?.source ?? null, resolvedDigest: short(txLookup?.stellarHash) },
    );

    // 5. Authoritative unsigned-XDR preparation params
    const prep = await requestJson(
        `${API}/api/reports/${sample.reportId}/xdr-prepare?network=${NETWORK}`,
    );
    addCheck(
        'xdr-prepare-contract',
        prep?.contractId === CONTRACT_ID &&
            prep?.network === NETWORK &&
            isHex64(prep?.hash) &&
            prep?.function === 'attest',
        {
            reportId: prep?.reportId,
            hash: short(prep?.hash),
            prevHash: prep?.prevHash ? short(prep.prevHash) : null,
            contractId: prep?.contractId,
        },
    );

    // 6. GeoJSON canonicalization determinism
    const geojsonBody = JSON.stringify({
        geojson: { type: 'FeatureCollection', features: [] },
    });
    const first = await requestJson(`${API}/api/stellar/geojson-hash`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: geojsonBody,
    });
    const second = await requestJson(`${API}/api/stellar/geojson-hash`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: geojsonBody,
    });
    addCheck(
        'geojson-hash-deterministic',
        isHex64(first?.hash) &&
            first.hash === second?.hash &&
            first.canonicalJson === second?.canonicalJson,
        { canonicalJson: first?.canonicalJson, hash: first?.hash },
    );

    // 7. Direct Soroban verify(hash) readback for every production receipt
    const server = new rpc.Server(RPC);
    const contract = new Contract(CONTRACT_ID);
    const chainByDigest = new Map();
    const chainMismatches = [];
    for (const receipt of receipts) {
        try {
            const chainRecord = nativeAttestation(
                await simulateRead(
                    server,
                    contract.call(
                        'verify',
                        xdr.ScVal.scvBytes(Buffer.from(receipt.digest, 'hex')),
                    ),
                ),
            );
            chainByDigest.set(receipt.digest, chainRecord);
            const matches =
                chainRecord?.hash === receipt.digest &&
                chainRecord?.submitter === receipt.wallet &&
                chainRecord?.reportId === String(receipt.reportId) &&
                (receipt.prevHash
                    ? chainRecord?.prevHash === receipt.prevHash
                    : chainRecord?.prevHash === null);
            if (!matches) {
                chainMismatches.push({
                    reportId: receipt.reportId,
                    digest: short(receipt.digest),
                    chainRecord,
                });
            }
        } catch (err) {
            chainMismatches.push({
                reportId: receipt.reportId,
                digest: short(receipt.digest),
                error: err instanceof Error ? err.message : String(err),
            });
        }
    }
    const chain = chainByDigest.get(sample.digest) ?? null;
    addCheck(
        'soroban-verify-readback',
        chain?.hash === sample.digest &&
            chain?.submitter === sample.wallet &&
            chain?.reportId === String(sample.reportId) &&
            (sample.prevHash ? chain?.prevHash === sample.prevHash : chain?.prevHash === null),
        chain,
    );
    addCheck(
        'soroban-verify-all-receipts',
        receipts.length > 0 && chainMismatches.length === 0,
        {
            verifiedReceipts: receipts.length - chainMismatches.length,
            totalReceipts: receipts.length,
            mismatches: chainMismatches,
        },
    );

    // 8. On-chain total_attestations
    const total = await simulateRead(server, contract.call('total_attestations'));
    addCheck(
        'soroban-total-attestations',
        Number(total) >= receipts.length,
        { totalAttestations: Number(total), activeV3ProductionReceipts: receipts.length },
    );

    // 9. Public verifier page loads
    const pageRes = await fetch(`${WEB}/verify?hash=${sample.digest}&network=${NETWORK}`, {
        headers: { 'user-agent': 'INIT.AI-week4-validate/1.0' },
    });
    addCheck(
        'public-verify-page',
        pageRes.status === 200 && (pageRes.headers.get('content-type') ?? '').includes('text/html'),
        `${WEB}/verify?hash=${short(sample.digest)}&network=${NETWORK} -> HTTP ${pageRes.status}`,
    );

    // 10. Live read-only failure probes (no signatures, no writes)
    const unknownLookup = await requestStatus(
        `${API}/api/stellar/attestation/${'0'.repeat(64)}?network=${NETWORK}`,
    );
    addCheck(
        'failure-unknown-digest-404',
        unknownLookup.status === 404,
        { status: unknownLookup.status, detail: unknownLookup.body?.detail ?? null },
    );

    const invalidLookup = await requestStatus(
        `${API}/api/stellar/attestation/not-a-hash?network=${NETWORK}`,
    );
    addCheck(
        'failure-invalid-digest-422',
        invalidLookup.status === 422,
        { status: invalidLookup.status, detail: invalidLookup.body?.detail ?? null },
    );

    const invalidXdr = await requestStatus(`${API}/api/stellar/simulate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ xdr: '!'.repeat(24), network: NETWORK }),
    });
    const invalidXdrCode = invalidXdr.body?.detail?.code ?? invalidXdr.body?.code ?? null;
    addCheck(
        'failure-invalid-xdr-422',
        invalidXdr.status === 422 && invalidXdrCode === 'INVALID_XDR',
        { status: invalidXdr.status, code: invalidXdrCode },
    );

    const simSource = await server
        .getAccount(SIMULATION_SOURCE)
        .catch(() => new Account(SIMULATION_SOURCE, '0'));
    const duplicateTx = new TransactionBuilder(simSource, {
        fee: prep?.fee ?? '10000',
        networkPassphrase: Networks.TESTNET,
    })
        .addOperation(
            contract.call(
                'attest',
                new Address(SIMULATION_SOURCE).toScVal(),
                xdr.ScVal.scvBytes(Buffer.from(sample.digest, 'hex')),
                nativeToScVal(String(sample.reportId), { type: 'string' }),
                xdr.ScVal.scvVoid(),
            ),
        )
        .setTimeout(prep?.timeoutSeconds ?? 60)
        .build();
    const duplicateSimulation = await requestStatus(`${API}/api/stellar/simulate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ xdr: duplicateTx.toXdr(), network: NETWORK }),
    });
    const duplicateCode = duplicateSimulation.body?.code ?? null;
    addCheck(
        'failure-duplicate-simulation',
        duplicateSimulation.status === 200 &&
            duplicateSimulation.body?.ok === false &&
            ['DUPLICATE_HASH', 'CONTRACT_ERROR'].includes(duplicateCode),
        {
            status: duplicateSimulation.status,
            ok: duplicateSimulation.body?.ok ?? null,
            code: duplicateCode,
            signedOrSubmitted: false,
        },
    );

    // 11. Committed deployment manifest + WASM checksum
    const manifestPath = resolve(ROOT, 'contracts/soroban/deployments/testnet.json');
    const artifactPath = resolve(
        ROOT,
        'contracts/soroban/artifacts/initai_spatial_attestation.wasm',
    );
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const artifact = readFileSync(artifactPath);
    const artifactSha = createHash('sha256').update(artifact).digest('hex');
    addCheck(
        'committed-contract-artifact',
        manifest.contract_id === CONTRACT_ID &&
            manifest.wasm?.sha256 === artifactSha &&
            manifest.wasm?.size === artifact.length,
        {
            contractId: manifest.contract_id,
            artifactBytes: artifact.length,
            artifactSha256: artifactSha,
        },
    );

    const allOk = checks.every((c) => c.ok);
    report = {
        tool: 'scripts/week4-validate.mjs',
        network: NETWORK,
        contractId: CONTRACT_ID,
        api: API,
        web: WEB,
        rpc: RPC,
        summary: {
            ok: allOk,
            checksPassed: checks.filter((c) => c.ok).length,
            checksTotal: checks.length,
        },
        adoption: {
            activeV3ProductionAttestations: receipts.length,
            uniqueWallets: uniqueWallets.length,
            walletAddresses: uniqueWallets,
            onChainVerifiedReceipts: receipts.length - chainMismatches.length,
            onChainTotalAttestations: Number(total),
            targetMet: receipts.length >= MIN_RECEIPTS && uniqueWallets.length >= MIN_WALLETS,
        },
        sampleProof: {
            reportId: sample.reportId,
            title: sample.title,
            digest: sample.digest,
            previousHash: sample.prevHash,
            txHash: sample.txHash,
            wallet: sample.wallet,
            ledger: sample.ledger,
            matchesCurrentContent: lookup?.matchesCurrentContent ?? null,
            chainRecord: chain,
        },
        canonicalization: {
            version: 'initai-canonical-v1',
            geojsonExample: {
                canonicalJson: first.canonicalJson,
                hash: first.hash,
            },
        },
        contractArtifact: {
            manifestContractId: manifest.contract_id,
            wasmBytes: artifact.length,
            sha256: artifactSha,
        },
        failureProbes: {
            unknownDigest: { status: unknownLookup.status },
            invalidDigest: { status: invalidLookup.status },
            invalidXdr: { status: invalidXdr.status, code: invalidXdrCode },
            duplicateSimulation: {
                status: duplicateSimulation.status,
                ok: duplicateSimulation.body?.ok ?? null,
                code: duplicateCode,
                signedOrSubmitted: false,
            },
        },
        checks,
        receipts,
    };

    if (outPath) {
        mkdirSync(dirname(outPath), { recursive: true });
        writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
        console.log(`Wrote ${outPath}`);
    }
    console.log(
        `\nWeek 4 validation: ${allOk ? 'PASS' : 'FAIL'} (${report.summary.checksPassed}/${report.summary.checksTotal} checks)`,
    );
    if (!allOk) process.exitCode = 1;
} catch (err) {
    console.error(err);
    process.exitCode = 1;
}
