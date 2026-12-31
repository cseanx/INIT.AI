import type { DefaultLanding } from '../types';

const LANDING_PATHS: Record<DefaultLanding, string> = {
    dashboard: '/dashboard',
    heatmap: '/heatmap',
    hotspots: '/hotspots',
    canopy: '/canopy',
    mitigation: '/mitigation',
    reports: '/reports',
};

/** Resolve a saved default landing view to its workspace route. */
export function landingPath(value: string | null | undefined): string {
    if (value && value in LANDING_PATHS) {
        return LANDING_PATHS[value as DefaultLanding];
    }
    return LANDING_PATHS.dashboard;
}
