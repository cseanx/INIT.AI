import type { HTMLAttributes } from 'react';
import { BENTO_STYLE } from './BentoCard';

const GLASS_CLASSES =
    'glass-panel mb-4 min-w-0 rounded-[20px] border border-white/8 bg-white/5 p-[18px] backdrop-blur-2xl sm:mb-5 sm:rounded-[24px] sm:p-[22px] lg:p-[26px]';

/** Reusable glassmorphism panel (the app's standard card). */
export default function Card({
    className = '',
    children,
    ...rest
}: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            style={BENTO_STYLE}
            className={`${GLASS_CLASSES} bento-card ${className}`}
            {...rest}
        >
            {children}
        </div>
    );
}
