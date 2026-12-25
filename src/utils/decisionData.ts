/* ==========================
   DECISION DATA FORMATTERS
   Shared readouts for WorldPop exposure.
========================== */

const INTEGER_FORMAT = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
});

const COMPACT_FORMAT = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
});

export function formatPopulation(
    value: number | null | undefined,
    opts: { compact?: boolean } = {},
): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return opts.compact
        ? COMPACT_FORMAT.format(Math.max(0, Math.round(value)))
        : INTEGER_FORMAT.format(Math.max(0, Math.round(value)));
}
