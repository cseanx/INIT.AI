import type { CSSProperties, ReactNode } from 'react';
import './BentoCard.css';

/** Shared positioning for every glass card; the material lives in input.css. */
export const BENTO_STYLE: CSSProperties = {
    position: 'relative',
    overflow: 'hidden',
};

export interface BentoCardProps {
    children: ReactNode;
    className?: string;
}

/** Convenience wrapper applying the bento card surface to arbitrary content. */
export function BentoCard({ children, className = '' }: BentoCardProps) {
    return (
        <div className={`bento-card ${className}`} style={BENTO_STYLE}>
            {children}
        </div>
    );
}
