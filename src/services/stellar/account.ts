/* ==========================
   STELLAR ACCOUNT FUNDING
   Answers "does this wallet have an account yet?" and, on Testnet, creates
   one with free test funds so newcomers never have to visit a faucet.
========================== */

import { getNetworkConfig, type StellarNetwork } from './network';

export type FundingState = 'funded' | 'unfunded' | 'unknown';

/** A Stellar account only exists on a network once it holds some XLM. */
export async function getFundingState(
    address: string,
    network: StellarNetwork,
): Promise<FundingState> {
    const { horizonUrl } = getNetworkConfig(network);
    try {
        const res = await fetch(`${horizonUrl}/accounts/${encodeURIComponent(address)}`);
        if (res.ok) return 'funded';
        return res.status === 404 ? 'unfunded' : 'unknown';
    } catch {
        return 'unknown';
    }
}

/** Ask friendbot (Testnet only) to create the account with free test funds. */
export async function addTestFunds(address: string, network: StellarNetwork): Promise<void> {
    const { friendbotUrl } = getNetworkConfig(network);
    if (!friendbotUrl) throw new Error('Free test funds are only available on Testnet.');

    const failure = 'We could not add test funds just now. Wait a moment and try again.';
    let res: Response;
    try {
        res = await fetch(`${friendbotUrl}?addr=${encodeURIComponent(address)}`);
    } catch {
        throw new Error(failure);
    }
    if (res.ok) return;
    // Friendbot refuses an account that already exists, which is fine for us.
    if ((await getFundingState(address, network)) === 'funded') return;
    throw new Error(failure);
}
