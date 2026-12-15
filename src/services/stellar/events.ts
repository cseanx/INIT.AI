/* ==========================
   STELLAR ACTIVITY EVENTS
   Lightweight in-tab notifications so mounted pages (especially the
   persistent Transactions page) refresh after an attestation attempt or
   recovery changes server-side activity.
========================== */

export const TRANSACTIONS_CHANGED_EVENT = 'initai:transactions-changed';

export function notifyTransactionsChanged(): void {
    try {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(TRANSACTIONS_CHANGED_EVENT));
        }
    } catch {
        /* non-browser environment */
    }
}
