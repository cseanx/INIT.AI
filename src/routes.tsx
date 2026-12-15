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
        sub: 'Welcome back to INIT.AI',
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
        path: '/canopy',
        label: 'Canopy Analysis',
        icon: 'fa-tree',
        title: 'Canopy Analysis',
        sub: 'Tree cover and green space assessment',
    },
    {
        path: '/mitigation',
        label: 'Mitigation',
        icon: 'fa-seedling',
        title: 'Mitigation',
        sub: 'Rule-based actions from real heat and canopy data',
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

/** Mitigation sub-module: AI assistant (frontend preview, not yet functional). */
export const CLIMATE_INTELLIGENCE_ROUTE: RouteMeta = {
    path: '/mitigation/climate-intelligence',
    label: 'Climate Intelligence',
    icon: 'fa-wand-magic-sparkles',
    title: 'Climate Intelligence',
    sub: 'AI mitigation assistant · prototype — not yet functional',
};

/** Children shown in the sidebar's nested Mitigation group. */
export const MITIGATION_CHILDREN: RouteMeta[] = [CLIMATE_INTELLIGENCE_ROUTE];

export function metaFor(pathname: string): RouteMeta {
    const meta = [
        ...ROUTES,
        SETTINGS_ROUTE,
        CREATE_REPORT_ROUTE,
        REPORT_EDIT_ROUTE,
        CLIMATE_INTELLIGENCE_ROUTE,
    ].find((r) => r.path === pathname);
    return meta ?? ROUTES[0];
}

/* Shared link styling for the sidebar nav anchors. */
export const NAV_LINK_CLASSES =
    'relative flex items-center gap-4 rounded-[18px] p-3 text-[#b4b4b4] no-underline transition-all duration-[.35s] hover:bg-white/5 hover:text-white';

export function NavLinkClasses({ isActive }: { isActive: boolean }): string {
    return isActive ? `${NAV_LINK_CLASSES} active` : NAV_LINK_CLASSES;
}

export function SidebarNavLink({
    to,
    icon,
    children,
    onClick,
    variant = 'top',
}: {
    to: string;
    icon: string;
    children: ReactNode;
    onClick?: () => void;
    /** `top` = primary section row; `child` = nested sub-module row. */
    variant?: 'top' | 'child';
}) {
    const childClasses =
        'relative flex items-center gap-[8px] rounded-[12px] py-[8px] pl-[12px] pr-[6px] text-[12.5px] font-medium text-[#b4b4b4] no-underline transition-all duration-200 hover:bg-white/5 hover:text-white';
    const base = variant === 'child' ? childClasses : NAV_LINK_CLASSES;
    return (
        <NavLink
            to={to}
            onClick={onClick}
            className={({ isActive }) => (isActive ? `${base} active` : base)}
        >
            <i
                className={`fa-solid ${icon} ${
                    variant === 'child' ? 'w-[14px] shrink-0 text-center text-[12px]' : 'w-[22px] shrink-0 text-center text-lg'
                }`}
            ></i>
            <span className="whitespace-nowrap transition-all duration-[.25s]">{children}</span>
            {variant === 'top' ? (
                <div className="nav-tooltip" role="tooltip">
                    {children}
                </div>
            ) : null}
        </NavLink>
    );
}
