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
import { PRIVATE_ROBOTS, setPageRobots } from '../../hooks/usePageSeo';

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

function focusableIn(container: HTMLElement | null): HTMLElement[] {
    if (!container) return [];
    return Array.from(
        container.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
    ).filter(
        (element) =>
            element.getClientRects().length > 0 &&
            !element.closest('[inert]') &&
            element.getAttribute('aria-hidden') !== 'true',
    );
}

function trapTabKey(event: KeyboardEvent, container: HTMLElement | null): void {
    if (event.key !== 'Tab' || !container) return;
    const items = focusableIn(container);
    if (items.length === 0) {
        event.preventDefault();
        container.focus();
        return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
        }
    } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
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
    const {
        preferences,
        setSidebarCollapsed,
        saveError,
        savingPreference,
        retryPreferenceSave,
    } = usePreferences();
    const standardCollapsed = preferences.sidebar_collapsed;
    const [visited, setVisited] = useState<Set<string>>(
        () => new Set([pageKey(pathname)]),
    );
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [atlasRailExpanded, setAtlasRailExpanded] = useState(loadAtlasRailExpanded);
    const [atlasRailHidden, setAtlasRailHidden] = useState(false);
    const mainRef = useRef<HTMLElement>(null);
    const previousMobileFocusRef = useRef<HTMLElement | null>(null);
    const mobileWasOpenRef = useRef(false);
    const current = pageKey(pathname);
    const isAtlasRoute = current === 'heatmap';
    const atlasOverlayOpen =
        isAtlasRoute && atlasRailExpanded && !atlasRailHidden;
    const collapsed = isAtlasRoute ? !atlasRailExpanded : standardCollapsed;

    useEffect(() => {
        // Authenticated workspace routes are private application surfaces.
        setPageRobots(PRIVATE_ROBOTS);
    }, [pathname]);

    useEffect(() => {
        setVisited((prev) => (prev.has(current) ? prev : new Set(prev).add(current)));
    }, [current]);

    const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);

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

    const openMobileNav = useCallback(() => {
        const active = document.activeElement;
        const trigger =
            active instanceof HTMLElement && active !== document.body
                ? active
                : document.querySelector<HTMLElement>(
                      'button[aria-label="Open navigation"]',
                  );
        previousMobileFocusRef.current = trigger;
        setMobileNavOpen(true);
    }, []);

    // Keep the drawer from surviving a resize into desktop layout.
    useEffect(() => {
        const media = window.matchMedia('(min-width: 900px)');
        const closeOnDesktop = () => {
            if (media.matches) closeMobileNav();
        };
        media.addEventListener('change', closeOnDesktop);
        return () => media.removeEventListener('change', closeOnDesktop);
    }, [closeMobileNav]);

    // Mobile drawer: real modal semantics, focus transfer/trap, inert
    // background, Escape handling, and focus restoration to the opener.
    useEffect(() => {
        if (!mobileNavOpen) return;
        const main = mainRef.current;
        const sidebar = document.getElementById('sidebar');
        const previousOverflow = main?.style.overflow ?? '';
        if (main) {
            main.inert = true;
            main.setAttribute('aria-hidden', 'true');
            main.style.overflow = 'hidden';
        }
        const frame = window.requestAnimationFrame(() => {
            const closeButton =
                sidebar?.querySelector<HTMLElement>('.sidebar-close');
            (
                closeButton ??
                focusableIn(sidebar)[0] ??
                sidebar
            )?.focus();
        });
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeMobileNav();
                return;
            }
            if (event.key === 'Tab') trapTabKey(event, sidebar);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener('keydown', onKeyDown);
            if (main) {
                main.inert = false;
                main.removeAttribute('aria-hidden');
                main.style.overflow = previousOverflow;
            }
        };
    }, [mobileNavOpen, closeMobileNav]);

    useEffect(() => {
        if (mobileNavOpen) {
            mobileWasOpenRef.current = true;
            return;
        }
        if (!mobileWasOpenRef.current) return;
        mobileWasOpenRef.current = false;
        const previous = previousMobileFocusRef.current;
        previousMobileFocusRef.current = null;
        if (!previous || !document.contains(previous)) return;
        const frame = window.requestAnimationFrame(() => previous.focus());
        return () => window.cancelAnimationFrame(frame);
    }, [mobileNavOpen]);

    // Heat Map expanded overlay: keep the covered map out of the focus order
    // and restore focus to the rail toggle when the overlay collapses.
    useEffect(() => {
        if (!atlasOverlayOpen) return;
        if (!window.matchMedia('(min-width: 900px)').matches) return;
        const main = mainRef.current;
        const sidebar = document.getElementById('sidebar');
        const previousOverflow = main?.style.overflow ?? '';
        if (main) {
            main.inert = true;
            main.setAttribute('aria-hidden', 'true');
            main.style.overflow = 'hidden';
        }
        const frame = window.requestAnimationFrame(() => {
            const activeLink = sidebar?.querySelector<HTMLElement>('a.active');
            const firstLink = sidebar?.querySelector<HTMLElement>('nav a[href]');
            (
                activeLink ??
                firstLink ??
                document.getElementById('toggleSidebar')
            )?.focus();
        });
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                collapseAtlasRail();
                return;
            }
            if (event.key === 'Tab') trapTabKey(event, sidebar);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener('keydown', onKeyDown);
            if (main) {
                main.inert = false;
                main.removeAttribute('aria-hidden');
                main.style.overflow = previousOverflow;
            }
            const toggle = document.getElementById('toggleSidebar');
            if (toggle && document.contains(toggle)) {
                window.requestAnimationFrame(() => toggle.focus());
            }
        };
    }, [atlasOverlayOpen, collapseAtlasRail]);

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
                        tabIndex={-1}
                        aria-hidden="true"
                        className="fixed inset-0 z-50 cursor-default border-none bg-black/65 backdrop-blur-[2px] min-[900px]:hidden"
                        onClick={closeMobileNav}
                    />
                ) : null}

                {atlasOverlayOpen ? (
                    <button
                        type="button"
                        aria-label="Collapse sidebar"
                        tabIndex={-1}
                        aria-hidden="true"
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
                    onClose={closeMobileNav}
                    onNavigate={closeMobileNav}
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
                {saveError ? (
                    <div
                        role="status"
                        aria-live="polite"
                        className="keep-dark fixed bottom-4 right-4 z-[110] flex max-w-[min(360px,calc(100vw-2rem))] items-start gap-2.5 rounded-[14px] border border-[#ffb03a]/30 bg-[#151011] p-3 text-[12px] leading-relaxed text-[#ffb03a] shadow-[0_16px_40px_rgba(0,0,0,.5)]"
                    >
                        <i
                            className="fa-solid fa-triangle-exclamation mt-0.5 text-[12px]"
                            aria-hidden="true"
                        ></i>
                        <span className="min-w-0 flex-1">{saveError}</span>
                        <button
                            type="button"
                            onClick={retryPreferenceSave}
                            disabled={savingPreference}
                            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-[10px] border border-current bg-transparent px-2.5 text-[12px] font-semibold text-[#ffb03a] transition hover:bg-[#ffb03a]/10 disabled:cursor-wait disabled:opacity-60 lg:min-h-[32px]"
                        >
                            {savingPreference ? 'Retrying…' : 'Retry'}
                        </button>
                    </div>
                ) : null}
            </div>
        </AtlasShellContext.Provider>
    );
}
