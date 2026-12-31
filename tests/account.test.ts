import { afterEach, describe, expect, it, vi } from 'vitest';
import { addTestFunds, getFundingState } from '../src/services/stellar/account';

const ADDRESS = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVW';

function respond(...statuses: number[]) {
    const fetchMock = vi.fn();
    for (const status of statuses) {
        fetchMock.mockResolvedValueOnce({ ok: status < 300, status });
    }
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('getFundingState', () => {
    it('reports an existing account as funded', async () => {
        respond(200);
        expect(await getFundingState(ADDRESS, 'testnet')).toBe('funded');
    });

    it('reports a missing account as unfunded', async () => {
        respond(404);
        expect(await getFundingState(ADDRESS, 'testnet')).toBe('unfunded');
    });

    it('does not guess when the network cannot answer', async () => {
        respond(503);
        expect(await getFundingState(ADDRESS, 'testnet')).toBe('unknown');
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
        expect(await getFundingState(ADDRESS, 'testnet')).toBe('unknown');
    });
});

describe('addTestFunds', () => {
    it('asks friendbot to fund the address', async () => {
        const fetchMock = respond(200);
        await addTestFunds(ADDRESS, 'testnet');
        expect(fetchMock).toHaveBeenCalledWith(`https://friendbot.stellar.org?addr=${ADDRESS}`);
    });

    it('succeeds when friendbot refuses an already funded account', async () => {
        respond(400, 200);
        await expect(addTestFunds(ADDRESS, 'testnet')).resolves.toBeUndefined();
    });

    it('fails plainly when the account is still missing', async () => {
        respond(429, 404);
        await expect(addTestFunds(ADDRESS, 'testnet')).rejects.toThrow(/could not add test funds/i);
    });

    it('never calls a faucet on Mainnet', async () => {
        const fetchMock = respond(200);
        await expect(addTestFunds(ADDRESS, 'mainnet')).rejects.toThrow(/only available on testnet/i);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
