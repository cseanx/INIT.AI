import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

/* ==========================
   ROUTE METADATA
   Drives the sidebar navigation and the topbar title/subtitle.
========================== */

export interface RouteMeta {
    path: string;
    label: string;
    icon: string;
    title: string;
    sub: string;
}

export const ROUTES: RouteMeta[] = [
    {
        path: '/dashboard',
        label: 'Dashboard',
        icon: 'fa-chart-line',
        title: 'Dashboard',
        sub: 'City heat briefing',
    },
    {
        path: '/heatmap',
        label: 'Heat Map',
        icon: 'fa-earth-americas',
        title: 'Heat Map',
        sub: 'MODIS & VIIRS LST · daily/8-day · NASA GIBS, 1 km',
    },
    {
        path: '/hotspots',
        label: 'Hotspots',
        icon: 'fa-location-dot',
        title: 'Hotspots',
        sub: 'AI-detected urban heat islands requiring attention',
    },
    {
        path: '/province',
        label: 'Province View',
        icon: 'fa-ranking-star',
        title: 'Province View',
        sub: 'Cities and towns compared by heat and residents exposed',
    },
    {
        path: '/canopy',
        label: 'Canopy Analysis',
        icon: 'fa-tree',
        title: 'Canopy Analysis',
        sub: 'Sentinel-2 annual canopy proxy explorer (2019–2026)',
    },
    {
        path: '/mitigation',
        label: 'Mitigation',
        icon: 'fa-seedling',
        title: 'Mitigation',
        sub: 'Rule-based actions from real heat and canopy data',
    },
    {
        path: '/climate-intelligence',
        label: 'Climate Intelligence',
        icon: 'fa-wand-magic-sparkles',
        title: 'Climate Intelligence',
        sub: 'Grounded AI assistant over NCR and Oriental Mindoro snapshots',
    },
    {
        path: '/reports',
        label: 'Reports',
        icon: 'fa-file-lines',
        title: 'Reports',
        sub: 'Generated intelligence briefs for stakeholders',
    },
    {
        path: '/transactions',
        label: 'Transactions',
        icon: 'fa-receipt',
        title: 'Transactions',
        sub: 'Linked wallets and Stellar attestation history',
    },
];

function routesForPaths(paths: string[]): RouteMeta[] {
    return paths
        .map((path) => ROUTES.find((route) => route.path === path))
        .filter((route): route is RouteMeta => !!route);
}

/** Workflow grouping for the sidebar; all roles can still reach every route. */
export const NAV_GROUPS: Array<{ label: string; routes: RouteMeta[] }> = [
    {
        label: 'Monitor',
        routes: routesForPaths(['/dashboard', '/heatmap', '/hotspots', '/province']),
    },
    {
        label: 'Analyze & act',
        routes: routesForPaths(['/canopy', '/mitigation', '/climate-intelligence']),
    },
    {
        label: 'Report & verify',
        routes: routesForPaths(['/reports', '/transactions']),
    },
];

export const SETTINGS_ROUTE: RouteMeta = {
    path: '/settings',
    label: 'Settings',
    icon: 'fa-gear',
    title: 'Settings',
    sub: 'Manage your profile, security, and preferences',
};

export const CREATE_REPORT_ROUTE: RouteMeta = {
    path: '/reports/new',
    label: 'Create Report',
    icon: 'fa-file-circle-plus',
    title: 'Create Report',
    sub: 'Compose a new report from INIT.AI datasets',
};

export const REPORT_EDIT_ROUTE: RouteMeta = {
    path: '/report/edit',
    label: 'Report',
    icon: 'fa-pen-to-square',
    title: 'Report',
    sub: 'Review, edit, and attest a generated report',
};

export function metaFor(pathname: string): RouteMeta {
    const meta = [
        ...ROUTES,
        SETTINGS_ROUTE,
        CREATE_REPORT_ROUTE,
        REPORT_EDIT_ROUTE,
    ].find((r) => r.path === pathname);
    return meta ?? ROUTES[0];
}

/* Shared link styling for the sidebar nav anchors. */
/** Stable key for a workspace path: "/reports/new" becomes "reports-new". */
export function pageKey(pathname: string): string {
    const parts = pathname.split('/').filter(Boolean);
    return parts.length >= 2 ? `${parts[0]}-${parts[1]}` : (parts[0] ?? 'dashboard');
}

export const NAV_LINK_CLASSES =
    'relative flex items-center gap-3 rounded-[18px] p-3 text-[15px] font-medium leading-snug text-[#b4b4b4] no-underline transition-all duration-[.35s] hover:bg-white/5 hover:text-white';

export function SidebarNavLink({
    to,
    icon,
    children,
    onClick,
}: {
    to: string;
    icon: string;
    children: ReactNode;
    onClick?: () => void;
}) {
    return (
        <NavLink
            to={to}
            onClick={onClick}
            className={({ isActive }) =>
                isActive ? `${NAV_LINK_CLASSES} active` : NAV_LINK_CLASSES
            }
        >
            <i className={`fa-solid ${icon} w-[22px] shrink-0 text-center text-lg`}></i>
            <span className="whitespace-nowrap transition-all duration-[.25s]">{children}</span>
            <div className="nav-tooltip" role="tooltip">
                {children}
            </div>
        </NavLink>
    );
}
