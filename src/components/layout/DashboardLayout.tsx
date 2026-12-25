import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentType,
    type LazyExoticComponent,
    type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { AtlasShellContext } from './AtlasShellContext';
import { BentoSection } from '../common/BentoCard';
import { usePreferences } from '../../preferences/PreferencesContext';

/**
 * Shared application shell: sidebar + topbar + routed page content.
 *
 * Pages are lazy-loaded, but once visited they stay mounted (hidden with
 * CSS) so charts and data survive navigation — returning to a page is
 * instant instead of rebuilding everything from scratch.
 *
 * The Heat Map keeps the same shell: the sidebar collapses to a 64px icon
 * rail by default and expands as an overlay, so the map container only
 * resizes when the rail is explicitly hidden.
 *
 * Under 900px the sidebar becomes an off-canvas drawer. The content column
 * is the only scroller on every size.
 */
const ATLAS_RAIL_KEY = 'initai_heatmap_sidebar_expanded';

function loadAtlasRailExpanded(): boolean {
    try {
        return sessionStorage.getItem(ATLAS_RAIL_KEY) === '1';
    } catch {
        return false;
    }
}
const PAGES: Record<string, LazyExoticComponent<ComponentType>> = {
    dashboard: lazy(() => import('../../pages/Dashboard')),
    heatmap: lazy(() => import('../../pages/HeatMap')),
    hotspots: lazy(() => import('../../pages/Hotspots')),
    canopy: lazy(() => import('../../pages/Canopy')),
    mitigation: lazy(() => import('../../pages/Mitigation')),
    'climate-intelligence': lazy(() => import('../../pages/ClimateIntelligence')),
    reports: lazy(() => import('../../pages/Reports')),
    transactions: lazy(() => import('../../pages/Transactions')),
    'reports-new': lazy(() => import('../../pages/CreateReport')),
    'report-edit': lazy(() => import('../../pages/ReportEditor')),
    settings: lazy(() => import('../../pages/Settings')),
};

function pageKey(pathname: string): string {
    const parts = pathname.split('/').filter(Boolean);
    return parts.length >= 2 ? `${parts[0]}-${parts[1]}` : (parts[0] ?? 'dashboard');
}

/**
 * Keeps a visited page mounted while hiding it. When the page becomes
 * visible again (a page switch), it fires a bubbling `page-visible` event
 * so nested charts can replay their entrance animation.
 */
function PageSlot({ active, children }: { active: boolean; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const prevActive = useRef(active);

    useEffect(() => {
        if (active && !prevActive.current) {
            ref.current?.dispatchEvent(new Event('page-visible', { bubbles: true }));
        }
        prevActive.current = active;
    }, [active]);

    return (
        <div ref={ref} className={`flex min-h-0 flex-1 flex-col ${active ? '' : 'hidden'}`}>
            {children}
        </div>
    );
}

export default function DashboardLayout() {
    const { pathname } = useLocation();
    const { preferences, setSidebarCollapsed } = usePreferences();
    const standardCollapsed = preferences.sidebar_collapsed;
    const [visited, setVisited] = useState<Set<string>>(
        () => new Set([pageKey(pathname)]),
    );
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [atlasRailExpanded, setAtlasRailExpanded] = useState(loadAtlasRailExpanded);
    const [atlasRailHidden, setAtlasRailHidden] = useState(false);
    const mainRef = useRef<HTMLElement>(null);
    const current = pageKey(pathname);
    const isAtlasRoute = current === 'heatmap';
    const atlasOverlayOpen =
        isAtlasRoute && atlasRailExpanded && !atlasRailHidden;
    const collapsed = isAtlasRoute ? !atlasRailExpanded : standardCollapsed;

    useEffect(() => {
        setVisited((prev) => (prev.has(current) ? prev : new Set(prev).add(current)));
    }, [current]);

    useEffect(() => {
        setMobileNavOpen(false);
        mainRef.current?.scrollTo({ top: 0 });
    }, [pathname]);

    // Fullscreen map mode only belongs to the Heat Map route.
    useEffect(() => {
        if (!isAtlasRoute) setAtlasRailHidden(false);
    }, [isAtlasRoute]);

    const expandAtlasRail = useCallback(() => {
        setAtlasRailExpanded(true);
        try {
            sessionStorage.setItem(ATLAS_RAIL_KEY, '1');
        } catch {
            /* storage unavailable — choice still applies for this mount */
        }
    }, []);

    const collapseAtlasRail = useCallback(() => {
        setAtlasRailExpanded(false);
        try {
            sessionStorage.setItem(ATLAS_RAIL_KEY, '0');
        } catch {
            /* storage unavailable — choice still applies for this mount */
        }
    }, []);

    const toggleAtlasRail = useCallback(() => {
        if (atlasRailExpanded) collapseAtlasRail();
        else expandAtlasRail();
    }, [atlasRailExpanded, collapseAtlasRail, expandAtlasRail]);

    const toggleRailHidden = useCallback(() => {
        setAtlasRailHidden((hidden) => !hidden);
    }, []);

    const openMobileNav = useCallback(() => setMobileNavOpen(true), []);

    // Keep the drawer from surviving a resize into desktop layout.
    useEffect(() => {
        const media = window.matchMedia('(min-width: 900px)');
        const closeOnDesktop = () => {
            if (media.matches) setMobileNavOpen(false);
        };
        media.addEventListener('change', closeOnDesktop);
        return () => media.removeEventListener('change', closeOnDesktop);
    }, []);

    // Escape closes whichever temporary navigation layer is open.
    useEffect(() => {
        if (!mobileNavOpen && !atlasOverlayOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (mobileNavOpen) setMobileNavOpen(false);
            else if (atlasOverlayOpen) collapseAtlasRail();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [mobileNavOpen, atlasOverlayOpen, collapseAtlasRail]);

    const atlasShellValue = useMemo(
        () => ({
            railHidden: atlasRailHidden,
            toggleRailHidden,
            openMobileNav,
        }),
        [atlasRailHidden, toggleRailHidden, openMobileNav],
    );

    function handleSidebarToggle() {
        if (isAtlasRoute) {
            toggleAtlasRail();
            return;
        }
        setSidebarCollapsed(!standardCollapsed);
    }

    return (
        <AtlasShellContext.Provider value={atlasShellValue}>
            <div
                className={`app isolate relative flex h-[100dvh] w-full overflow-hidden bg-[#0a0a0c] ${
                    isAtlasRoute
                        ? 'atlas-route gap-0 p-0'
                        : 'gap-2 p-2 sm:gap-3 sm:p-3'
                }`}
            >
                <a href="#main-content" className="skip-link">
                    Skip to main content
                </a>

                {mobileNavOpen ? (
                    <button
                        type="button"
                        aria-label="Close navigation"
                        className="fixed inset-0 z-50 cursor-default border-none bg-black/65 backdrop-blur-[2px] min-[900px]:hidden"
                        onClick={() => setMobileNavOpen(false)}
                    />
                ) : null}

                {atlasOverlayOpen ? (
                    <button
                        type="button"
                        aria-label="Collapse sidebar"
                        className="atlas-rail-scrim"
                        onClick={collapseAtlasRail}
                    />
                ) : null}

                {isAtlasRoute ? (
                    <div
                        className={`atlas-rail-space${atlasRailHidden ? ' is-hidden' : ''}`}
                        aria-hidden="true"
                    />
                ) : null}

                <Sidebar
                    collapsed={collapsed}
                    mobileOpen={mobileNavOpen}
                    onToggle={handleSidebarToggle}
                    onClose={() => setMobileNavOpen(false)}
                    onNavigate={() => setMobileNavOpen(false)}
                    atlasMode={isAtlasRoute}
                    overlayOpen={atlasOverlayOpen}
                    railHidden={isAtlasRoute && atlasRailHidden}
                />
                <main
                    ref={mainRef}
                    id="main-content"
                    className={`main-content relative flex min-w-0 flex-1 flex-col overflow-x-hidden ${
                        isAtlasRoute ? 'overflow-hidden' : 'overflow-y-auto'
                    }`}
                >
                    <BentoSection
                        className="flex min-h-0 flex-1 flex-col"
                        enableSpotlight={false}
                    >
                        {!isAtlasRoute ? (
                            <Topbar onOpenNav={openMobileNav} />
                        ) : null}
                        {Object.entries(PAGES).map(([key, Page]) => {
                            if (!visited.has(key)) return null;
                            return (
                                <PageSlot key={key} active={key === current}>
                                    <Suspense fallback={null}>
                                        <Page />
                                    </Suspense>
                                </PageSlot>
                            );
                        })}
                    </BentoSection>
                </main>
            </div>
        </AtlasShellContext.Provider>
    );
}
