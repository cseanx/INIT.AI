/* ==========================
   useWalletReadiness
   What still stands between this user and a signature: a connected wallet,
   the right network and a funded account. Rechecks when the window regains
   focus, so fixing something inside the wallet ticks the list by itself.
========================== */

import { useCallback, useEffect, useState } from 'react';
import { useStellarNetwork } from '../services/stellar/NetworkContext';
import { useStellarWallet } from '../services/stellar/WalletContext';
import { addTestFunds, getFundingState, type FundingState } from '../services/stellar/account';
import { assertNetworkSelected } from '../services/stellar/wallet';

/** 'unchecked': this wallet cannot say ahead of time which network it uses. */
export type NetworkCheck = 'checking' | 'ok' | 'wrong' | 'unchecked';

export interface WalletReadiness {
    address: string | null;
    networkCheck: NetworkCheck;
    funding: FundingState | 'checking';
    fundingError: string | null;
    adding: boolean;
    /** True while something known would make signing fail. */
    blocked: boolean;
    addFunds: () => void;
    recheck: () => void;
}

export function useWalletReadiness(active: boolean): WalletReadiness {
    const { address, walletId } = useStellarWallet();
    const { network } = useStellarNetwork();
    const [checked, setChecked] = useState<{
        key: string;
        networkCheck: NetworkCheck;
        funding: FundingState;
    } | null>(null);
    const [tick, setTick] = useState(0);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const key = `${address}:${walletId}:${network}`;

    const recheck = useCallback(() => setTick((value) => value + 1), []);

    useEffect(() => {
        if (!active) return;
        window.addEventListener('focus', recheck);
        return () => window.removeEventListener('focus', recheck);
    }, [active, recheck]);

    useEffect(() => {
        setError(null);
    }, [key]);

    useEffect(() => {
        if (!active || !address) return;
        let current = true;
        // Albedo is told the network with each request, so it cannot be wrong.
        const networkCheck: Promise<NetworkCheck> =
            walletId === 'albedo'
                ? Promise.resolve('ok')
                : walletId === 'freighter'
                  ? assertNetworkSelected().then(
                        () => 'ok' as const,
                        () => 'wrong' as const,
                    )
                  : Promise.resolve('unchecked');
        void Promise.all([networkCheck, getFundingState(address, network)]).then(
            ([nextNetwork, funding]) => {
                if (current) setChecked({ key, networkCheck: nextNetwork, funding });
            },
        );
        return () => {
            current = false;
        };
    }, [active, address, walletId, network, key, tick]);

    const addFunds = useCallback(() => {
        if (!address) return;
        setAdding(true);
        setError(null);
        void addTestFunds(address, network)
            .then(recheck)
            .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
            .finally(() => setAdding(false));
    }, [address, network, recheck]);

    const fresh = checked?.key === key ? checked : null;
    const networkCheck = fresh?.networkCheck ?? 'checking';
    const funding = fresh?.funding ?? 'checking';

    return {
        address,
        networkCheck,
        funding,
        fundingError: error,
        adding,
        blocked: !address || !fresh || networkCheck === 'wrong' || funding === 'unfunded',
        addFunds,
        recheck,
    };
}
