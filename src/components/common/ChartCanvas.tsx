import { useEffect, useRef, useState } from 'react';
import {
    Chart,
    LinearScale,
    LineController,
    LineElement,
    PointElement,
    ScatterController,
    Tooltip,
    type ChartConfiguration,
} from 'chart.js';
import { isLitePerf } from '../../utils/perfTier';

// Register only what the app draws. A new chart type or plugin (bars, legend,
// area fill) must be added here, or Chart.js throws when it renders.
Chart.register(
    ScatterController,
    LineController,
    PointElement,
    LineElement,
    LinearScale,
    Tooltip,
);

// Chart.js otherwise falls back to a system sans, so axis labels and
// tooltips read as a different typeface from the rest of the console.
Chart.defaults.font.family = '"Outfit", system-ui, sans-serif';

interface ChartCanvasProps {
    id: string;
    config: ChartConfiguration;
    className?: string;
    /** Accessible description for the rendered chart canvas. */
    ariaLabel?: string;
    /** Replay the entrance when the page becomes visible again. */
    replayOnVisible?: boolean;
}

/**
 * Thin Chart.js wrapper.
 *
 * The chart instance is created lazily, only once its canvas becomes
 * visible (IntersectionObserver). This guarantees the entrance animation
 * is never played off-screen, in a background tab, or below the fold —
 * and that the user always sees it. Page switches replay the entrance
 * via the `page-visible` event. Instances are destroyed on unmount so
 * they never leak.
 */
export default function ChartCanvas({
    id,
    config,
    className,
    ariaLabel,
    replayOnVisible = true,
}: ChartCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const chartRef = useRef<Chart | null>(null);
    const [failed, setFailed] = useState(false);
    const [retryToken, setRetryToken] = useState(0);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || failed) return;

        let created = false;
        const createChart = () => {
            if (created) return;
            created = true;
            let chart: Chart | undefined;
            const lite = isLitePerf();
            try {
                chart = new Chart(
                    canvas,
                    lite
                        ? { ...config, options: { ...config.options, animation: false } }
                        : config,
                );
            } catch (err) {
                console.error(`Chart "${id}" failed to render:`, err);
                setFailed(true);
                return;
            }
            chartRef.current = chart;
            // Low-end devices get the finished chart in a single draw.
            if (lite) return;
            // The constructor may draw the final frame immediately and skip
            // the animator, so play the entrance on our own terms: cancel
            // pending animation work, wipe the canvas, return elements to
            // their initial state, then animate in — always visible.
            chart.stop();
            chart.clear();
            chart.reset();
            chart.update();
        };

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    createChart();
                    observer.disconnect();
                }
            },
            { threshold: 0.01 },
        );
        observer.observe(canvas);

        return () => {
            observer.disconnect();
            if (created) {
                chartRef.current?.destroy();
                chartRef.current = null;
            }
        };
    }, [id, config, failed, retryToken]);

    // Replay the entrance animation whenever the containing page becomes
    // visible again (page switches), without destroying the chart.
    useEffect(() => {
        if (!replayOnVisible) return;
        function onPageVisible(e: Event) {
            const canvas = canvasRef.current;
            const chart = chartRef.current;
            if (!canvas || !chart) return;
            const target = e.target as Node | null;
            if (
                target === canvas ||
                (target instanceof Element && target.contains(canvas))
            ) {
                chart.reset();
                chart.update();
            }
        }
        document.addEventListener('page-visible', onPageVisible);
        return () => document.removeEventListener('page-visible', onPageVisible);
    }, [replayOnVisible]);

    // Pause rendering while the browser tab is hidden. A stopped entrance
    // animation would otherwise freeze at its first frame, so replay it
    // when the tab becomes visible again.
    useEffect(() => {
        function onVisibilityChange() {
            const chart = chartRef.current;
            if (!chart) return;
            if (document.hidden) {
                chart.stop();
            } else {
                // Land on the current data immediately; a returning user
                // should not wait through a replay of the entrance.
                chart.update('none');
            }
        }
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }, []);

    if (failed) {
        return (
            <div className="chart-fallback" role="alert">
                <span className="inline-flex items-center gap-[10px]">
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                    Couldn't render this chart
                </span>
                <button
                    type="button"
                    onClick={() => {
                        setFailed(false);
                        setRetryToken((token) => token + 1);
                    }}
                    className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[36px]"
                >
                    Retry chart
                </button>
            </div>
        );
    }

    return (
        <canvas
            id={id}
            ref={canvasRef}
            role="img"
            aria-label={ariaLabel ?? id}
            className={className ?? 'block h-full w-full max-w-full'}
        />
    );
}
