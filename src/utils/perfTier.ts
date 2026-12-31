/* ==========================
   RENDERING TIER
   `<html data-perf="full|lite">` decides whether the UI pays for frosted
   glass and looping decoration. The first decision is made by the inline
   script in index.html (before first paint) from device hints. Browsers that
   expose no hints (Safari, Firefox) and machines with a weak GPU behind a
   capable CPU are caught here instead, by measuring real frame times.

   Support override: localStorage.initai_perf = 'lite' | 'full'.
========================== */

const FORCE_KEY = 'initai_perf';
/** Session-scoped so one bad session (battery saver) is not permanent. */
const AUTO_KEY = 'initai_perf_auto';

const SAMPLE_FRAMES = 40;
/** Median frame time above this is under ~33 fps: visibly janky. */
const JANK_MEDIAN_MS = 30;
/** Stop measuring once a device has proven itself. */
const CLEAN_WINDOWS_TO_STOP = 5;
const SCROLL_TAIL_MS = 400;
const FIRST_SAMPLE_DELAY_MS = 3000;
const FIRST_SAMPLE_MS = 2000;

export function isLitePerf(): boolean {
    return (
        typeof document !== 'undefined' &&
        document.documentElement.dataset.perf === 'lite'
    );
}

/**
 * The three looks as Settings names them. The stored values predate the names:
 * `auto` is Frosted Acrylic, the default, which still drops to Lite by itself.
 */
export const VISUAL_EFFECTS_OPTIONS = [
    { value: 'full', label: 'Glass', description: 'Lens edges and drift. Uses more power.' },
    { value: 'auto', label: 'Frosted Acrylic', description: 'Default. Turns Lite on slow devices.' },
    { value: 'lite', label: 'Frosted Acrylic Lite', description: 'No blur or decorative motion.' },
];

/**
 * Apply the signed-in user's visual-effects preference.
 * `auto` falls back to the same device hints + measured-jank signal used at boot.
 */
export function applyVisualEffectsPreference(pref: 'auto' | 'full' | 'lite'): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    // The lens treatment is opt-in: a capable device on Auto does not get it.
    if (pref === 'full') root.dataset.glassFx = 'full';
    else delete root.dataset.glassFx;
    if (pref === 'full' || pref === 'lite') {
        try {
            localStorage.setItem(FORCE_KEY, pref);
        } catch {
            /* storage unavailable: the choice still applies for this page */
        }
        if (pref === 'full') {
            try {
                sessionStorage.removeItem(AUTO_KEY);
            } catch {
                /* ignore */
            }
        }
        root.dataset.perf = pref;
        return;
    }

    try {
        localStorage.removeItem(FORCE_KEY);
    } catch {
        /* ignore */
    }
    let measuredLite = false;
    try {
        measuredLite = sessionStorage.getItem(AUTO_KEY) === 'lite';
    } catch {
        /* ignore */
    }
    const nav = navigator as Navigator & { deviceMemory?: number };
    const memory = nav.deviceMemory;
    const weakDevice =
        !!memory && (memory <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4);
    root.dataset.perf = weakDevice || measuredLite ? 'lite' : 'full';
}

/** Median, not mean: one long task must not demote a healthy device. */
export function isSustainedJank(frameTimes: number[]): boolean {
    if (frameTimes.length < SAMPLE_FRAMES) return false;
    const sorted = [...frameTimes].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] > JANK_MEDIAN_MS;
}

function demote(): void {
    document.documentElement.dataset.perf = 'lite';
    try {
        sessionStorage.setItem(AUTO_KEY, 'lite');
    } catch {
        /* storage unavailable - the choice still applies to this page */
    }
}

/**
 * Measure frame times shortly after load and while the user scrolls, and drop
 * to the lite tier when they stay slow. Idle static pages are not sampled:
 * they always look fast because nothing repaints.
 */
export function watchFrameRate(): void {
    if (isLitePerf()) return;
    try {
        if (localStorage.getItem(FORCE_KEY) === 'full') return;
    } catch {
        /* storage unavailable */
    }

    let samples: number[] = [];
    let cleanWindows = 0;
    let frame = 0;
    let last = 0;
    let until = 0;

    const stop = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener('scroll', onScroll, true);
    };
    const tick = (now: number) => {
        const delta = now - last;
        // A gap over a second is a suspended tab, not a slow frame.
        if (last && delta < 1000) samples.push(delta);
        last = now;
        if (samples.length >= SAMPLE_FRAMES) {
            if (isSustainedJank(samples)) {
                demote();
                stop();
                return;
            }
            samples = [];
            cleanWindows += 1;
            if (cleanWindows >= CLEAN_WINDOWS_TO_STOP) {
                stop();
                return;
            }
        }
        frame = now < until ? requestAnimationFrame(tick) : 0;
    };
    const sampleFor = (ms: number) => {
        until = performance.now() + ms;
        if (frame) return;
        last = 0;
        frame = requestAnimationFrame(tick);
    };
    function onScroll() {
        sampleFor(SCROLL_TAIL_MS);
    }

    // Capture: the app scrolls inside containers, and scroll does not bubble.
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.setTimeout(() => {
        if (cleanWindows < CLEAN_WINDOWS_TO_STOP && !isLitePerf()) {
            sampleFor(FIRST_SAMPLE_MS);
        }
    }, FIRST_SAMPLE_DELAY_MS);
}
