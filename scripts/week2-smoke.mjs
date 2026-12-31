#!/usr/bin/env node
/**
 * Week 2 smoke check: prepare the unsigned `attest` XDR from the
 * xdr-prepare endpoint, simulate it through Soroban RPC and the backend
 * simulation proxy, and print the structured results.
 *
 * Usage:
 *   INITAI_SESSION=<initai_session cookie> node scripts/week2-smoke.mjs [reportId]
 *
 * No keys are used. The source account only reads its sequence number so the
 * transaction can be built; the XDR remains unsigned.
 */

import {
    Address,
    Contract,
    Networks,
    TransactionBuilder,
    nativeToScVal,
    rpc,
    xdr,
} from '@stellar/stellar-sdk';

const API = process.env.INITAI_API ?? 'https://api.initai.site';
const RPC = process.env.SOROBAN_RPC ?? 'https://soroban-testnet.stellar.org';
const SOURCE =
    process.env.STELLAR_SOURCE ??
    'GBBU32EB3VNOIGDS6GUJ6JWWONQ6NP73BRG6IVE5D4BV3LCTYEJJFAHY';
const reportId = process.argv[2] ?? '13';

async function json(url, options) {
    const res = await fetch(url, options);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(`${res.status} ${url}: ${JSON.stringify(body)}`);
    }
    return body;
}

if (!process.env.INITAI_SESSION) {
    throw new Error('Set INITAI_SESSION to your initai_session cookie: report reads need a session.');
}
const prep = await json(`${API}/api/reports/${reportId}/xdr-prepare`, {
    headers: { cookie: `initai_session=${process.env.INITAI_SESSION}` },
});
if (!prep.contractId || !prep.hash) {
    throw new Error(`xdr-prepare returned an incomplete payload: ${JSON.stringify(prep)}`);
}

const server = new rpc.Server(RPC);
const account = await server.getAccount(SOURCE);
const contract = new Contract(prep.contractId);

const submitter = new Address(SOURCE).toScVal();
const hash = xdr.ScVal.scvBytes(Buffer.from(prep.hash, 'hex'));
const reportRef = nativeToScVal(prep.reportId, { type: 'string' });
const prevHash = prep.prevHash
    ? xdr.ScVal.scvBytes(Buffer.from(prep.prevHash, 'hex'))
    : xdr.ScVal.scvVoid();

const tx = new TransactionBuilder(account, {
    fee: prep.fee,
    networkPassphrase: Networks.TESTNET,
})
    .addOperation(contract.call('attest', submitter, hash, reportRef, prevHash))
    .setTimeout(prep.timeoutSeconds)
    .build();

const unsignedXdr = tx.toXdr();

let rpcSimulation;
try {
    rpcSimulation = await server.simulateTransaction(tx);
} catch (error) {
    rpcSimulation = { error: String(error) };
}

let backendSimulation;
try {
    backendSimulation = await json(`${API}/api/stellar/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xdr: unsignedXdr }),
    });
} catch (error) {
    backendSimulation = { error: String(error) };
}

console.log(
    JSON.stringify(
        {
            version: 'initai-canonical-v1',
            api: API,
            reportId: prep.reportId,
            contractId: prep.contractId,
            hash: prep.hash,
            prevHash: prep.prevHash,
            source: SOURCE,
            unsignedXdr,
            rpcSimulation,
            backendSimulation,
        },
        null,
        2,
    ),
);
