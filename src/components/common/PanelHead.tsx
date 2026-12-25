import type { ReactNode } from 'react';

interface PanelHeadProps {
    title: string;
    actions?: ReactNode;
    /** Heading level; defaults to h3 for nested card sections. */
    level?: 2 | 3;
    /** Tighter bottom rhythm for dense dashboard panels. */
    compact?: boolean;
}

/** Consistent card header: title on the left, optional actions on the right. */
export default function PanelHead({
    title,
    actions,
    level = 3,
    compact = false,
}: PanelHeadProps) {
    const Heading = level === 2 ? 'h2' : 'h3';
    return (
        <div
            className={`flex flex-wrap items-center justify-between gap-3 ${
                compact ? 'mb-1.5' : 'mb-5'
            }`}
        >
            <Heading className="text-lg font-semibold">{title}</Heading>
            {actions}
        </div>
    );
}
