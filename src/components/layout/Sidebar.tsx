import { useEffect, useRef } from 'react';
import {
    NAV_GROUPS,
    NAV_LINK_CLASSES,
    SETTINGS_ROUTE,
    SidebarNavLink,
} from '../../routes';
import { USER_GUIDE_URL } from '../../links';
import AccountMenu from './AccountMenu';

interface SidebarProps {
    collapsed: boolean;
    mobileOpen: boolean;
    onToggle: () => void;
    onClose: () => void;
    onNavigate: () => void;
    /** Heat Map shell: collapses to a 64px rail and expands as an overlay. */
    atlasMode?: boolean;
    overlayOpen?: boolean;
    railHidden?: boolean;
}

export default function Sidebar({
    collapsed,
    mobileOpen,
    onToggle,
    onClose,
    onNavigate,
    atlasMode = false,
    overlayOpen = false,
    railHidden = false,
}: SidebarProps) {
    const navRef = useRef<HTMLElement>(null);

    // Keep the active destination visible when the drawer opens on a short
    // phone viewport (for example 390×667 Transactions).
    useEffect(() => {
        if (!mobileOpen) return;
        const frame = window.requestAnimationFrame(() => {
            const nav = navRef.current;
            if (!nav) return;
            const active = nav.querySelector<HTMLElement>('a.active');
            if (!active) return;
            const navRect = nav.getBoundingClientRect();
            const activeRect = active.getBoundingClientRect();
            if (activeRect.top >= navRect.top && activeRect.bottom <= navRect.bottom) return;
            const centered =
                nav.scrollTop +
                (activeRect.top - navRect.top) -
                (navRect.height - activeRect.height) / 2;
            nav.scrollTop = Math.max(0, centered);
        });
        return () => window.cancelAnimationFrame(frame);
    }, [mobileOpen]);

    return (
        <aside
            id="sidebar"
            className={`sidebar flex w-[230px] shrink-0 flex-col overflow-clip rounded-[30px] border border-white/8 bg-white/5 p-[18px] backdrop-blur-[25px] transition-[width,padding] duration-[.35s] ease-[cubic-bezier(0.32,0.72,0,1)] ${
                collapsed ? 'collapsed' : ''
            } ${mobileOpen ? 'mobile-open' : ''} ${
                atlasMode ? 'atlas-sidebar' : ''
            } ${overlayOpen ? 'is-overlay-open' : ''} ${
                railHidden ? 'is-rail-hidden' : ''
            }`}
            role={mobileOpen ? 'dialog' : undefined}
            aria-modal={mobileOpen ? true : undefined}
            aria-label="Workspace sidebar"
            aria-hidden={railHidden || undefined}
            inert={railHidden || undefined}
        >
            <div className="sidebar-head shrink-0">
                <div className="logo flex items-center">
                    <div className="logo-circle flex h-12 w-12 shrink-0 items-center justify-center">
                        <img
                            src="/assets/images/logo.svg"
                            alt="INIT.AI logo"
                            className="h-full w-full object-contain drop-shadow-[0_0_14px_rgba(var(--accent-glow),.35)]"
                        />
                    </div>
                    <div className="logo-text overflow-hidden whitespace-nowrap transition-all duration-[.25s]">
                        <span className="block text-[16px] font-bold leading-[1.15] tracking-[-0.01em]">
                            INIT.AI
                        </span>
                        <span className="mt-[2px] block text-[11px] font-medium leading-[1.2] text-[#888]">
                            Urban Intelligence
                        </span>
                    </div>
                </div>

                <button
                    type="button"
                    id="toggleSidebar"
                    className="toggle-btn"
                    onClick={onToggle}
                    title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    aria-expanded={!collapsed}
                >
                    <i className="fa-solid fa-chevron-left text-[12px]"></i>
                    <span className="nav-tooltip" role="tooltip">
                        {collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close navigation"
                    className="sidebar-close absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[14px] border-none bg-white/5 text-white transition hover:bg-white/8 min-[900px]:hidden"
                >
                    <i className="fa-solid fa-xmark text-[18px]"></i>
                </button>
            </div>

            <nav
                ref={navRef}
                className="sidebar-nav mt-[18px] flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain"
                aria-label="Primary"
            >
                {NAV_GROUPS.map((group) => (
                    <div
                        key={group.label}
                        role="group"
                        aria-label={group.label}
                        className="nav-group flex flex-col gap-1"
                    >
                        <p
                            className="nav-group-label px-3 text-[12px] font-semibold uppercase tracking-[.08em] text-[#888]"
                            aria-hidden="true"
                        >
                            {group.label}
                        </p>
                        <div className="nav-group-links flex flex-col gap-2">
                            {group.routes.map((route) => (
                                <SidebarNavLink
                                    key={route.path}
                                    to={route.path}
                                    icon={route.icon}
                                    onClick={onNavigate}
                                >
                                    {route.label}
                                </SidebarNavLink>
                            ))}
                        </div>
                    </div>
                ))}
            </nav>

            <div className="sidebar-bottom mt-auto flex shrink-0 flex-col gap-[10px] pt-5">
                <nav aria-label="Utilities" className="flex flex-col gap-[10px]">
                    <a
                        href={USER_GUIDE_URL}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="User Guide (opens in a new tab)"
                        title="User Guide (opens in a new tab)"
                        className={NAV_LINK_CLASSES}
                    >
                        <i className="fa-solid fa-book-open w-[22px] shrink-0 text-center text-lg"></i>
                        <span className="whitespace-nowrap transition-all duration-[.25s]">
                            User Guide
                        </span>
                        <i
                            className="fa-solid fa-arrow-up-right-from-square nav-external-icon ml-auto shrink-0 text-[12px] opacity-80"
                            aria-hidden="true"
                        ></i>
                        <div className="nav-tooltip" role="tooltip">
                            User Guide — opens in a new tab
                        </div>
                    </a>

                    <SidebarNavLink
                        to={SETTINGS_ROUTE.path}
                        icon={SETTINGS_ROUTE.icon}
                        onClick={onNavigate}
                    >
                        {SETTINGS_ROUTE.label}
                    </SidebarNavLink>
                </nav>

                <AccountMenu collapsed={collapsed} drawerOpen={mobileOpen} />
            </div>
        </aside>
    );
}
