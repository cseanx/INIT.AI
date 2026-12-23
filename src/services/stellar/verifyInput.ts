/* ==========================
   PASTE-AWARE VERIFIER INPUT
   Accept raw 64-hex digests/tx hashes or full proof links: /verify share
   links, Stellar Expert transaction URLs, and public API lookup URLs.
========================== */

import type { StellarNetwork } from './network';

const HEX64 = /^[0-9a-f]{64}$/i;
const CONTRACT_ID = /^C[A-Z2-7]{55}$/;

export type ParsedProofInput =
    | {
          ok: true;
          mode: 'hash' | 'tx';
          value: string;
          network: StellarNetwork | null;
          contractId: string | null;
      }
    | { ok: false; error: string };

function normalizeHex(raw: string): string {
    return raw.trim().replace(/^0x/i, '').toLowerCase();
}

function parseNetwork(raw: string | null): StellarNetwork | null | 'invalid' {
    if (!raw) return null;
    const value = raw.trim().toLowerCase();
    if (value === 'testnet' || value === 'mainnet') return value;
    if (value === 'public') return 'mainnet';
    return 'invalid';
}

function parseContract(raw: string | null): string | null | 'invalid' {
    if (!raw) return null;
    const value = raw.trim();
    return CONTRACT_ID.test(value) ? value : 'invalid';
}

function fail(error: string): ParsedProofInput {
    return { ok: false, error };
}

/**
 * Parse one verifier input. Raw 64-hex values use `fallbackMode`; links carry
 * their own mode, optional network, and optional contract id.
 */
export function parseProofInput(
    raw: string,
    fallbackMode: 'hash' | 'tx',
): ParsedProofInput {
    const trimmed = raw.trim();
    if (!trimmed) {
        return fail('Paste a 64-character digest, transaction hash, or proof link.');
    }

    const normalizedRaw = normalizeHex(trimmed);
    if (HEX64.test(normalizedRaw)) {
        return {
            ok: true,
            mode: fallbackMode,
            value: normalizedRaw,
            network: null,
            contractId: null,
        };
    }

    let url: URL;
    try {
        if (trimmed.startsWith('?')) {
            url = new URL(`/verify${trimmed}`, 'https://www.initai.site');
        } else if (trimmed.startsWith('/')) {
            url = new URL(trimmed, 'https://www.initai.site');
        } else {
            url = new URL(trimmed);
        }
    } catch {
        return fail(
            fallbackMode === 'tx'
                ? 'Enter a 64-character Stellar transaction hash or paste a supported proof link.'
                : 'Enter a 64-character SHA-256 digest or paste a supported proof link.',
        );
    }

    const network = parseNetwork(url.searchParams.get('network'));
    if (network === 'invalid') {
        return fail('That proof link uses an unsupported Stellar network.');
    }
    const contractId = parseContract(
        url.searchParams.get('contract') ?? url.searchParams.get('contractId'),
    );
    if (contractId === 'invalid') {
        return fail('That proof link has an invalid contract id.');
    }

    const path = url.pathname.replace(/\/+$/, '');

    /* /verify?hash=… | ?tx=… (any host, e.g. www.initai.site or preview) */
    if (path === '/verify') {
        const hashParam = url.searchParams.get('hash') ?? url.searchParams.get('digest');
        const txParam = url.searchParams.get('tx');
        const candidate = hashParam ? normalizeHex(hashParam) : txParam ? normalizeHex(txParam) : '';
        if (!HEX64.test(candidate)) {
            return fail('That proof link does not contain a 64-character digest or transaction hash.');
        }
        return {
            ok: true,
            mode: hashParam ? 'hash' : 'tx',
            value: candidate,
            network,
            contractId,
        };
    }

    /* Stellar Expert: /explorer/testnet/tx/<hash> | /explorer/public/tx/<hash> */
    if (url.hostname.toLowerCase() === 'stellar.expert') {
        const segments = path.split('/').filter(Boolean);
        if (
            segments.length !== 4 ||
            segments[0] !== 'explorer' ||
            segments[2] !== 'tx'
        ) {
            return fail('Unsupported Stellar Expert URL. Paste a transaction link.');
        }
        const expertNetwork = parseNetwork(segments[1]);
        const tx = normalizeHex(segments[3]);
        if (expertNetwork === 'invalid' || expertNetwork === null || !HEX64.test(tx)) {
            return fail('That Stellar Expert link does not contain a valid Testnet/Mainnet transaction hash.');
        }
        return {
            ok: true,
            mode: 'tx',
            value: tx,
            network: expertNetwork,
            contractId: null,
        };
    }

    /* Public API: /api/stellar/attestation/<hash> or …/attestation/tx/<hash> */
    const apiPrefix = '/api/stellar/attestation/';
    if (path.startsWith(apiPrefix)) {
        const rest = path.slice(apiPrefix.length).split('/').filter(Boolean);
        let mode: 'hash' | 'tx';
        let candidate: string;
        if (rest.length === 2 && rest[0] === 'tx') {
            mode = 'tx';
            candidate = normalizeHex(rest[1]);
        } else if (rest.length === 1) {
            mode = 'hash';
            candidate = normalizeHex(rest[0]);
        } else {
            return fail('Unsupported public API lookup URL.');
        }
        if (!HEX64.test(candidate)) {
            return fail('That API lookup URL does not contain a 64-character digest or transaction hash.');
        }
        return {
            ok: true,
            mode,
            value: candidate,
            network,
            contractId,
        };
    }

    return fail(
        'Unsupported proof link. Paste a /verify link, Stellar Expert transaction URL, or public API lookup URL.',
    );
}
