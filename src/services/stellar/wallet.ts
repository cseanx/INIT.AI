/* ==========================
   STELLAR WALLET (via StellarWalletsKit)
   Connect / disconnect / address / network awareness / transaction signing.
   Supports Freighter, Albedo, xBull, Rabet, LOBSTR, and Hana through one kit
   session. This is NOT a second auth system — the app's session still comes
   from the FastAPI cookie; the wallet only signs Stellar transactions.
========================== */

import {
    getActiveConfig,
    getNetworkConfig,
    requireStellarEnabled,
    type StellarNetwork,
} from './client';

const STORE_KEY = 'initai_stellar_address';
/** Which wallet the address belongs to, so a reload signs with the same one. */
const WALLET_KEY = 'initai_stellar_wallet';

/** The browser-based wallet offered to people who do not have one yet. */
export const ALBEDO_WALLET_ID = 'albedo';

type Kit = typeof import('@creit.tech/stellar-wallets-kit');

let kitLoaded = false;

/** Load + initialize the kit exactly once with the supported wallet set.
 *  Heavy modules (Trezor, Ledger, WalletConnect) are deliberately omitted. */
async function getKit(): Promise<Kit> {
    requireStellarEnabled();
    const [kit, freighter, albedo, xbull, rabet, lobstr, hana] = await Promise.all([
        import('@creit.tech/stellar-wallets-kit'),
        import('@creit.tech/stellar-wallets-kit/modules/freighter'),
        import('@creit.tech/stellar-wallets-kit/modules/albedo'),
        import('@creit.tech/stellar-wallets-kit/modules/xbull'),
        import('@creit.tech/stellar-wallets-kit/modules/rabet'),
        import('@creit.tech/stellar-wallets-kit/modules/lobstr'),
        import('@creit.tech/stellar-wallets-kit/modules/hana'),
    ]);
    if (!kitLoaded) {
        kit.StellarWalletsKit.init({
            modules: [
                new freighter.FreighterModule(),
                new albedo.AlbedoModule(),
                new xbull.xBullModule(),
                new rabet.RabetModule(),
                new lobstr.LobstrModule(),
                new hana.HanaModule(),
            ],
            // Freighter is the primary/demo wallet — highlighted in the modal.
            selectedWalletId: getStoredWalletId() ?? freighter.FREIGHTER_ID,
            // Kit-side network awareness follows the active runtime network so
            // Freighter asks for signatures on the chain the app is showing.
            network: getActiveConfig().isMainnet
                ? kit.Networks.PUBLIC
                : kit.Networks.TESTNET,
        });
        kitLoaded = true;
    }
    return kit;
}

/** Point the already-initialized kit at a new network (no reload needed). */
export async function syncWalletNetwork(network: StellarNetwork): Promise<void> {
    if (!kitLoaded) return;
    try {
        const kit = await getKit();
        kit.StellarWalletsKit.setNetwork(
            getNetworkConfig(network).isMainnet ? kit.Networks.PUBLIC : kit.Networks.TESTNET,
        );
    } catch {
        // Kit not usable yet (e.g. disabled build) — nothing to sync.
    }
}

/** Address remembered from a previous connection (session continuity). */
export function getStoredAddress(): string | null {
    try {
        return localStorage.getItem(STORE_KEY);
    } catch {
        return null;
    }
}

export function getStoredWalletId(): string | null {
    try {
        return localStorage.getItem(WALLET_KEY);
    } catch {
        return null;
    }
}

function remember(address: string, walletId: string): void {
    try {
        localStorage.setItem(STORE_KEY, address);
        localStorage.setItem(WALLET_KEY, walletId);
    } catch {
        /* private mode - session-only persistence */
    }
}

/** Load the kit ahead of a click, so the Albedo pop-up opens while the
 *  browser still treats it as a response to that click. */
export function preloadWalletKit(): void {
    void getKit().catch(() => undefined);
}

/** Connect one specific wallet without showing the kit's wallet list. */
export async function connectWallet(walletId: string): Promise<string> {
    const { StellarWalletsKit } = await getKit();
    try {
        StellarWalletsKit.setWallet(walletId);
        const { address } = await StellarWalletsKit.fetchAddress();
        remember(address, walletId);
        return address;
    } catch (err) {
        throw normalizeWalletError(err);
    }
}

/**
 * Open the StellarWalletsKit selection popup. After the user picks a wallet
 * (Freighter, Albedo, xBull, Rabet, LOBSTR, Hana) the kit requests the
 * public key from that wallet and returns it.
 */
export async function connect(): Promise<string> {
    const kit = await getKit();
    const { StellarWalletsKit } = kit;
    try {
        const { address } = await StellarWalletsKit.authModal();
        remember(address, StellarWalletsKit.selectedModule.productId);
        return address;
    } catch (err) {
        throw normalizeWalletError(err);
    }
}

/** Clear our remembered session. (Freighter itself stays unlocked until
 *  the user locks it — a dapp cannot force that.) */
export async function disconnect(): Promise<void> {
    try {
        localStorage.removeItem(STORE_KEY);
        localStorage.removeItem(WALLET_KEY);
    } catch {
        /* ignore */
    }
    if (!kitLoaded) return;
    const { StellarWalletsKit } = await getKit();
    try {
        await StellarWalletsKit.disconnect();
    } catch {
        /* already disconnected */
    }
}

/** Fetch the address straight from the extension (validates the session). */
export async function fetchAddress(): Promise<string> {
    const { StellarWalletsKit } = await getKit();
    const { address } = await StellarWalletsKit.getAddress();
    return address;
}

/** Network awareness: throws a friendly error when the wallet isn't on the
 *  runtime-selected network (Testnet or Mainnet). */
export async function assertNetworkSelected(): Promise<void> {
    const { StellarWalletsKit } = await getKit();
    const config = getActiveConfig();
    const net = await StellarWalletsKit.getNetwork().catch(() => null);
    if (net && net.networkPassphrase !== config.networkPassphrase) {
        throw new Error(
            `Your wallet is set to the wrong network. Switch it to ${config.label} and try again.`,
        );
    }
}

/** Sign a plain-text message (SEP-53 signed message) with the connected
 *  account. Used to prove wallet ownership when linking a wallet. */
export async function signMessage(message: string, address: string): Promise<string> {
    const { StellarWalletsKit } = await getKit();
    const config = getActiveConfig();
    try {
        const { signedMessage } = await StellarWalletsKit.signMessage(message, {
            networkPassphrase: config.networkPassphrase,
            address,
        });
        if (!signedMessage) {
            throw new Error('The wallet returned an empty signature.');
        }
        return signedMessage;
    } catch (err) {
        throw normalizeWalletError(err);
    }
}

/** Sign a prepared transaction XDR with the connected account. */
export async function signTransaction(xdr: string, address: string): Promise<string> {
    const { StellarWalletsKit } = await getKit();
    const config = getActiveConfig();
    try {
        const { signedTxXdr } = await StellarWalletsKit.signTransaction(xdr, {
            networkPassphrase: config.networkPassphrase,
            address,
        });
        return signedTxXdr;
    } catch (err) {
        // A blocked pop-up surfaces from Albedo as an unreadable null error.
        if (
            getStoredWalletId() === ALBEDO_WALLET_ID &&
            /null|popup|postmessage/i.test(normalizeWalletError(err).message)
        ) {
            throw new Error(
                'The Albedo pop-up is unavailable. Allow pop-ups for this site, then try again.',
            );
        }
        throw err;
    }
}

/* ---------- internals ---------- */


/** Kit/wallet rejections arrive as Error, string, OR plain objects
 *  ({code, message, ext}) — flatten them into one human sentence. */
export function normalizeWalletError(err: unknown): Error {
    let raw: string;
    if (err instanceof Error) raw = err.message;
    else if (typeof err === 'string') raw = err;
    else if (err && typeof err === 'object') {
        const candidate = err as { message?: unknown };
        raw =
            typeof candidate.message === 'string'
                ? candidate.message
                : (() => {
                      try {
                          return JSON.stringify(err);
                      } catch {
                          return String(err);
                      }
                  })();
    } else {
        raw = String(err);
    }

    const msg = raw.toLowerCase();
    const config = getActiveConfig();
    // Week 3: explicit timeout + insufficient-balance mapping (plan: timeout + confirmation states)
    if (msg.includes('timed out') || msg.includes('timeout') || msg.includes('deadline')) {
        return new Error(
            `Timed out waiting for Stellar ${config.label} confirmation \u2014 the network may be slow. The transaction might still confirm; check the explorer before retrying.`,
        );
    }
    if (
        msg.includes('insufficient') ||
        msg.includes('underfunded') ||
        (msg.includes('balance') && !msg.includes('balance check passed')) ||
        (msg.includes('fee') && msg.includes('high'))
    ) {
        return new Error(
            config.isMainnet
                ? 'Insufficient XLM for the network fee and storage reserve. Top up your Mainnet wallet with real XLM and try again.'
                : 'Insufficient test funds for the network fee. Get free test funds, then try again.',
        );
    }
    if (
        msg.includes('declined') ||
        msg.includes('rejected') ||
        msg.includes('denied') ||
        msg.includes('cancelled') ||
        msg.includes('canceled')
    ) {
        return new Error('The signature request was declined in your wallet.');
    }
    if (
        msg.includes('not installed') ||
        msg.includes('no wallet') ||
        msg.includes('extension') ||
        msg.includes('unavailable') ||
        msg.includes('not available') ||
        msg.includes('locked') ||
        msg.includes('wallet not found') ||
        msg.includes('account not found') ||
        msg.includes('no address')
    ) {
        return new Error(
            'Your Stellar wallet is not installed, locked, or unavailable in this browser.',
        );
    }
    if (msg.includes('passphrase') || msg.includes('wrong network') || msg.includes('network mismatch')) {
        return new Error(`Wallet network mismatch \u2014 switch your wallet to Stellar ${config.label}.`);
    }
    return new Error(raw);
}
