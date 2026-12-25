import type { Severity } from '../../types';
import { SEVERITY_HEX } from '../../utils/toneClasses';

/* ==========================
   CITY THERMAL SCALE
   One fixed 28–42°C window used by every temperature instrument on the
   dashboard and hotspot views, so a reading means the same thing wherever
   it is drawn. The map uses NASA's own GIBS colormap instead.
========================== */

export const SCALE_MIN_C = 28;
export const SCALE_MAX_C = 42;

const THERMAL_STOPS: Array<[number, string]> = [
    [28, '#00e676'],
    [32, '#a0ff00'],
    [35, '#ffd23f'],
    [38, '#ff8c42'],
    [42, '#ff2d55'],
];

function hexToRgb(hex: string): [number, number, number] {
    const value = hex.replace('#', '');
    return [
        Number.parseInt(value.slice(0, 2), 16),
        Number.parseInt(value.slice(2, 4), 16),
        Number.parseInt(value.slice(4, 6), 16),
    ];
}

function rgbToHex(r: number, g: number, b: number): string {
    return `#${[r, g, b]
        .map((channel) =>
            Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0'),
        )
        .join('')}`;
}

/** Interpolated fixed-scale color at a temperature, clamped to 28–42°C. */
export function thermalColorAt(temp: number): string {
    const clamped = Math.max(SCALE_MIN_C, Math.min(SCALE_MAX_C, temp));
    for (let index = 0; index < THERMAL_STOPS.length - 1; index += 1) {
        const [startTemp, startColor] = THERMAL_STOPS[index];
        const [endTemp, endColor] = THERMAL_STOPS[index + 1];
        if (clamped <= endTemp) {
            const t = (clamped - startTemp) / (endTemp - startTemp);
            const [r1, g1, b1] = hexToRgb(startColor);
            const [r2, g2, b2] = hexToRgb(endColor);
            return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
        }
    }
    return THERMAL_STOPS[THERMAL_STOPS.length - 1][1];
}

/** CSS gradient over the fixed city window (28–42°C). */
export function thermalGradientCSS(
    dir: 'to top' | 'to bottom' | 'to right' = 'to right',
): string {
    const span = SCALE_MAX_C - SCALE_MIN_C;
    const stops = THERMAL_STOPS.map(
        ([temp, color]) => `${color} ${(((temp - SCALE_MIN_C) / span) * 100).toFixed(1)}%`,
    );
    return `linear-gradient(${dir}, ${stops.join(', ')})`;
}

export interface HeatScaleMarker {
    temp: number;
    severity: Severity;
    /** Used in the accessible summary; no hover-only tooltip is required. */
    label?: string;
}

interface HeatScaleProps {
    markers?: HeatScaleMarker[];
    caption?: string;
    className?: string;
}

/** Compact horizontal heat scale: gradient bar, severity markers, end ticks. */
export default function HeatScale({
    markers = [],
    caption = 'City surface temp',
    className = '',
}: HeatScaleProps) {
    const span = SCALE_MAX_C - SCALE_MIN_C;
    const accessibleLabel =
        markers.length > 0
            ? `${caption}. ${markers
                  .map(
                      (marker) =>
                          `${marker.label ?? 'Marker'}: ${marker.temp.toFixed(1)}°C on the fixed ${SCALE_MIN_C}–${SCALE_MAX_C}°C scale; severity ${marker.severity} relative to this city.`,
                  )
                  .join(' ')}`
            : `${caption}. Fixed ${SCALE_MIN_C}–${SCALE_MAX_C}°C scale.`;
    return (
        <div
            className={`w-full ${className}`}
            role="img"
            aria-label={accessibleLabel}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#999]">
                    {caption}
                </span>
                <span className="rounded-full bg-white/8 px-2 py-0.5 text-[11px] font-semibold text-[#aaa]">
                    °C
                </span>
            </div>
            <div
                className="relative mt-2 h-[10px] rounded-full border border-white/12"
                style={{ background: thermalGradientCSS('to right') }}
            >
                {markers.map((marker) => (
                    <span
                        key={marker.temp}
                        aria-hidden="true"
                        className="absolute top-1/2 z-10 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                        style={{
                            left: `${((marker.temp - SCALE_MIN_C) / span) * 100}%`,
                            background: thermalColorAt(marker.temp),
                            borderColor: SEVERITY_HEX[marker.severity],
                            boxShadow: `0 0 10px ${SEVERITY_HEX[marker.severity]}55`,
                        }}
                    />
                ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[11.5px] font-medium tabular-nums text-[#888]">
                <span>{SCALE_MIN_C}°</span>
                <span>{SCALE_MAX_C}°</span>
            </div>
        </div>
    );
}
