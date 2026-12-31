import { useEffect, useState } from 'react';

const MINUTE_MS = 60_000;

function readClock(): { time: string; date: string } {
    const now = new Date();
    return {
        time: now.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }),
        // 8 Nov 2026 - unambiguous for a Philippine audience.
        date: now.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        }),
    };
}

/** Live clock + date string. Only minutes are shown, so it only updates (and
 *  re-renders the topbar) when the minute changes. */
export function useClock(): { time: string; date: string } {
    const [clock, setClock] = useState(readClock);

    useEffect(() => {
        let timer = 0;
        const schedule = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(
                refresh,
                MINUTE_MS - (Date.now() % MINUTE_MS) + 20,
            );
        };
        function refresh() {
            setClock(readClock());
            schedule();
        }
        // Timers are throttled in hidden tabs; catch up on return.
        const onVisibilityChange = () => {
            if (!document.hidden) refresh();
        };
        schedule();
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, []);

    return clock;
}
