export const REDUCE_MOTION_EVENT = 'initai:reduce-motion-change';

/** True when the OS or the signed-in account asks for reduced motion. */
export function prefersReducedMotion(): boolean {
    if (typeof document === 'undefined') return false;
    if (document.documentElement.dataset.reduceMotion === 'true') return true;
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

/** Apply the account-level motion override to the document root. */
export function applyReduceMotionPreference(enabled: boolean): void {
    if (typeof document === 'undefined') return;
    if (enabled) {
        document.documentElement.dataset.reduceMotion = 'true';
    } else {
        delete document.documentElement.dataset.reduceMotion;
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(REDUCE_MOTION_EVENT));
    }
}
