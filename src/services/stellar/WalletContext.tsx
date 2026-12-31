/* ==========================
   StellarWalletContext
   Global wallet connection state so the header indicator, the report
   attestation panel, and the attestation hook all share ONE session:
   connecting from the header is recognized everywhere, and disconnecting
   updates the whole app. Wraps the existing wallet service — this is not
   a second wallet implementation.
========================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import WalletChooser, { type WalletChoice } from '../../components/wallets/WalletChooser';
import { STELLAR_ENABLED } from './client';
import {
    ALBEDO_WALLET_ID,
    connect as connectFromList,
    connectWallet,
    disconnect as walletDisconnect,
    fetchAddress,
    getStoredAddress,
    getStoredWalletId,
    normalizeWalletError,
    preloadWalletKit,
} from './wallet';
import type { StellarWalletState } from '../../types/stellar';

export interface StellarWalletContextValue extends StellarWalletState {
    /** Whether this deployment has Stellar enabled at all. */
    enabled: boolean;
    /** User-friendly failure message from the last connect attempt. */
    error: string | null;
    /** Kit id of the connected wallet, when known. */
    walletId: string | null;
    /** Asks which wallet to use, then connects it. Null if cancelled or failed. */
    connect: () => Promise<string | null>;
    disconnect: () => void;
}

const StellarWalletContext = createContext<StellarWalletContextValue | null>(null);

export function StellarWalletProvider({ children }: { children: ReactNode }) {
    const [address, setAddress] = useState<string | null>(() => getStoredAddress());
    const [connecting, setConnecting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [choosing, setChoosing] = useState(false);
    const pending = useRef<((address: string | null) => void)[]>([]);

    const settle = useCallback((result: string | null): void => {
        setConnecting(false);
        pending.current.splice(0).forEach((resolve) => resolve(result));
    }, []);

    // Re-validate a remembered address on mount (extension may have been
    // locked/removed since). Failures clear the stored session quietly.
    useEffect(() => {
        if (!STELLAR_ENABLED || !getStoredAddress()) return;
        let active = true;
        void (async () => {
            try {
                const fresh = await fetchAddress();
                if (active && fresh) setAddress(fresh);
            } catch {
                if (active) setAddress(null);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const connect = useCallback((): Promise<string | null> => {
        if (!STELLAR_ENABLED) return Promise.resolve(null);
        setError(null);
        setConnecting(true);
        setChoosing(true);
        preloadWalletKit();
        return new Promise((resolve) => pending.current.push(resolve));
    }, []);

    const choose = useCallback(
        async (choice: WalletChoice | null): Promise<void> => {
            // The chooser closes first: the kit's own list cannot sit above it.
            setChoosing(false);
            if (!choice) {
                settle(null);
                return;
            }
            try {
                const addr =
                    choice === 'new'
                        ? await connectWallet(ALBEDO_WALLET_ID)
                        : await connectFromList();
                setAddress(addr);
                settle(addr);
            } catch (err) {
                // Friendly message goes to the UI; technical detail to the console.
                console.warn('[stellar] wallet connect failed:', err);
                // Closing the pop-up or list is a change of mind, not a failure.
                const { message } = normalizeWalletError(err);
                setError(/declined|closed the modal/i.test(message) ? null : message);
                setAddress(null);
                settle(null);
            }
        },
        [settle],
    );

    const disconnect = useCallback((): void => {
        void walletDisconnect();
        setAddress(null);
        setError(null);
    }, []);

    const value = useMemo(
        () => ({
            enabled: STELLAR_ENABLED,
            address,
            connecting,
            error,
            walletId: address ? getStoredWalletId() : null,
            connect,
            disconnect,
        }),
        [address, connecting, error, connect, disconnect],
    );

    return (
        <StellarWalletContext.Provider value={value}>
            {children}
            {choosing ? <WalletChooser onChoose={(choice) => void choose(choice)} /> : null}
        </StellarWalletContext.Provider>
    );
}

export function useStellarWallet(): StellarWalletContextValue {
    const context = useContext(StellarWalletContext);
    if (!context) {
        throw new Error('useStellarWallet must be used within a StellarWalletProvider');
    }
    return context;
}