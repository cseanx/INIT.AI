import { describe, expect, it } from 'vitest';
import { parseProofInput } from '../src/services/stellar/verifyInput';

const HASH = 'A'.repeat(64);
const TX = 'b'.repeat(64);
const CONTRACT = 'C' + 'A'.repeat(55);

describe('paste-aware proof input parsing', () => {
    it('normalizes raw 64-hex values using the current lookup mode', () => {
        expect(parseProofInput(`0x${HASH}`, 'hash')).toEqual({
            ok: true,
            mode: 'hash',
            value: HASH.toLowerCase(),
            network: null,
            contractId: null,
        });
        expect(parseProofInput(` ${TX} `, 'tx')).toEqual({
            ok: true,
            mode: 'tx',
            value: TX,
            network: null,
            contractId: null,
        });
    });

    it('parses relative and absolute /verify share links', () => {
        expect(
            parseProofInput(
                `/verify?hash=${HASH}&network=testnet&contract=${CONTRACT}`,
                'tx',
            ),
        ).toEqual({
            ok: true,
            mode: 'hash',
            value: HASH.toLowerCase(),
            network: 'testnet',
            contractId: CONTRACT,
        });

        expect(
            parseProofInput(
                `https://www.initai.site/verify?tx=${TX}&network=testnet`,
                'hash',
            ),
        ).toEqual({
            ok: true,
            mode: 'tx',
            value: TX,
            network: 'testnet',
            contractId: null,
        });
    });

    it('parses Stellar Expert transaction URLs and maps public -> mainnet', () => {
        expect(
            parseProofInput(
                `https://stellar.expert/explorer/testnet/tx/${TX}`,
                'hash',
            ),
        ).toEqual({
            ok: true,
            mode: 'tx',
            value: TX,
            network: 'testnet',
            contractId: null,
        });
        expect(
            parseProofInput(
                `https://stellar.expert/explorer/public/tx/${HASH}`,
                'hash',
            ),
        ).toEqual({
            ok: true,
            mode: 'tx',
            value: HASH.toLowerCase(),
            network: 'mainnet',
            contractId: null,
        });
    });

    it('parses public API lookup URLs', () => {
        expect(
            parseProofInput(
                `https://api.initai.site/api/stellar/attestation/${HASH}?network=testnet`,
                'tx',
            ),
        ).toEqual({
            ok: true,
            mode: 'hash',
            value: HASH.toLowerCase(),
            network: 'testnet',
            contractId: null,
        });
        expect(
            parseProofInput(
                `https://api.initai.site/api/stellar/attestation/tx/${TX}?network=mainnet`,
                'hash',
            ),
        ).toEqual({
            ok: true,
            mode: 'tx',
            value: TX,
            network: 'mainnet',
            contractId: null,
        });
    });

    it('reports absent hashes and invalid links clearly', () => {
        expect(parseProofInput('not-a-proof', 'hash').ok).toBe(false);
        expect(parseProofInput('https://example.test/verify?hash=abc', 'hash').ok).toBe(false);
        expect(
            parseProofInput(`https://stellar.expert/explorer/testnet/contract/${CONTRACT}`, 'hash').ok,
        ).toBe(false);
        expect(
            parseProofInput(`/verify?hash=${HASH}&network=devnet`, 'hash').ok,
        ).toBe(false);
        expect(
            parseProofInput(`/verify?hash=${HASH}&network=testnet&contract=bad`, 'hash').ok,
        ).toBe(false);
    });
});
