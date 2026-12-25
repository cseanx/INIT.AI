import type {
    TrackedMitigationCategory,
    TrackedMitigationStatus,
} from '../types';

/* ==========================
   DECISION DATA FORMATTERS
   Shared readouts for WorldPop exposure, canopy/proxy changes, and tracked budgets.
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

export function formatPhp(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return 'Budget not set';
    const hasCentavos = Math.abs(value % 1) > 0.004;
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        maximumFractionDigits: hasCentavos ? 2 : 0,
        minimumFractionDigits: hasCentavos ? 2 : 0,
    }).format(value);
}

export function formatCanopyChange(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return `${sign}${Math.abs(value).toFixed(1)} pp`;
}

export const TRACKED_STATUS_ORDER: TrackedMitigationStatus[] = [
    'planned',
    'in_progress',
    'completed',
];

export const TRACKED_STATUS_LABEL: Record<TrackedMitigationStatus, string> = {
    planned: 'Planned',
    in_progress: 'In progress',
    completed: 'Completed',
};

export const TRACKED_STATUS_BADGE: Record<TrackedMitigationStatus, string> = {
    planned: 'border-white/12 bg-white/[.05] text-[#bbb]',
    in_progress: 'border-[#ffd23f]/25 bg-[#ffd23f]/10 text-gold',
    completed: 'border-mint/25 bg-mint/10 text-mint',
};

export const CATEGORY_LABEL: Record<TrackedMitigationCategory, string> = {
    'tree-canopy': 'Tree canopy',
    'cool-surfaces': 'Cool surfaces',
};

export const CATEGORY_ICON: Record<TrackedMitigationCategory, string> = {
    'tree-canopy': 'fa-tree',
    'cool-surfaces': 'fa-building',
};
