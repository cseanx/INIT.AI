import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import Page from '../components/layout/Page';
import MapView, {
    type AtlasMapHandle,
    type AtlasMapSelection,
} from '../components/map/MapView';
import { AtlasSkeleton } from '../components/common/Skeleton';
import AtlasTopbar from '../components/heatmap/AtlasTopbar';
import AtlasLayersPanel from '../components/heatmap/AtlasLayersPanel';
import AtlasInspector from '../components/heatmap/AtlasInspector';
import { useAtlasShell } from '../components/layout/AtlasShellContext';
import { useApiResource } from '../hooks/useApiResource';
import { CITY_CONFIG, CITY_NAMES, useCity } from '../contexts/CityContext';
import { usePreferences } from '../preferences/PreferencesContext';
import {
    barangayBoundariesForCity,
    loadAllPilotBoundaries,
    type BarangayBoundaries,
} from '../components/map/barangayBorders';
import {
    buildBarangayCenters,
    loadPilotCityBoundaries,
} from '../components/map/atlasGeo';
import {
    DEFAULT_ATLAS_LAYER,
    cityNameFromSlug,
    citySlugFor,
    loadAtlasSnapshot,
    loadNcrOverview,
    parseAtlasLayer,
    type AtlasLayer,
} from '../services/ncrAtlas';
import {
    LST_DAILY_MAX_DATE,
    LST_DAILY_MIN_DATE,
    LST_WEEKLY_MAX_DATE,
    LST_WEEKLY_MIN_DATE,
    weeklyStartFor,
    type LstCadence,
    type LstMode,
    type LstSourceId,
} from '../components/map/gibsLst';
import { findLatestLstDate } from '../components/map/gibsLstSample';
import {
    atlasSeverityKey,
    formatAtlasDayMonth,
    formatAtlasPeriod,
    rememberAtlasRecent,
} from '../utils/atlas';
import type { SnapshotBarangay } from '../types';
import '../components/map/AtlasMap.css';

const EMPTY_READINGS: SnapshotBarangay[] = [];

function buildAtlasQuery(
    citySlug: string | null,
    barangay: string | null,
    layer: AtlasLayer,
): URLSearchParams {
    const next = new URLSearchParams();
    if (layer !== DEFAULT_ATLAS_LAYER) next.set('layer', layer);
    if (citySlug) next.set('city', citySlug);
    if (citySlug && barangay) next.set('barangay', barangay);
    return next;
}

function clampWeeklyDate(value: string): string {
    const periodStart = weeklyStartFor(value);
    return periodStart < LST_WEEKLY_MIN_DATE
        ? LST_WEEKLY_MIN_DATE
        : periodStart > LST_WEEKLY_MAX_DATE
          ? LST_WEEKLY_MAX_DATE
          : periodStart;
}

/**
 * Heat Map workspace — full-bleed pilot atlas. Starts at the overview,
 * drills into an LGU snapshot, and opens barangay dossiers without leaving the
 * map. The map is the page; controls, search, legend, timeline, and inspector
 * float over it as glass panels.
 */
export default function HeatMap() {
    const [searchParams, setSearchParams] = useSearchParams();
    const { pathname } = useLocation();
    const { selected: activeCity, setSelected } = useCity();
    const { preferences, ready: preferencesReady } = usePreferences();
    const { railHidden, toggleRailHidden, openMobileNav } = useAtlasShell();
    const layer = searchParams.get('layer')
        ? parseAtlasLayer(searchParams.get('layer'))
        : preferences.heatmap_layer;
    const citySlugParam = searchParams.get('city');
    const city = cityNameFromSlug(citySlugParam);
    const barangayParam = searchParams.get('barangay');

    const overviewFetcher = useCallback(() => loadNcrOverview(), []);
    const overviewResource = useApiResource(overviewFetcher);
    const boundariesFetcher = useCallback(() => loadAllPilotBoundaries(), []);
    const boundariesResource = useApiResource(boundariesFetcher);
    const cityBoundariesFetcher = useCallback(
        () => loadPilotCityBoundaries(),
        [],
    );
    const cityBoundariesResource = useApiResource(cityBoundariesFetcher);
    const snapshotFetcher = useCallback(
        () => (city ? loadAtlasSnapshot(city) : Promise.resolve(null)),
        [city],
    );
    const snapshotResource = useApiResource(snapshotFetcher);

    const overview = overviewResource.data;
    const allBoundaries = boundariesResource.data;
    const cityBoundariesData = cityBoundariesResource.data;
    const snapshot = city ? snapshotResource.data : null;

    const mapApiRef = useRef<AtlasMapHandle | null>(null);
    const dateTouchedRef = useRef(false);
    const toastCounterRef = useRef(0);

    const [layersCollapsed, setLayersCollapsed] = useState(
        () => window.innerWidth < 900,
    );
    const [bordersVisible, setBordersVisible] = useState(preferences.heatmap_borders);
    const [mapReady, setMapReady] = useState(false);
    const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

    const [lstSourceId, setLstSourceId] = useState<LstSourceId>('modis-aqua');
    const [lstCadence, setLstCadence] = useState<LstCadence>(preferences.heatmap_cadence);
    const [lstMode, setLstMode] = useState<LstMode>(preferences.heatmap_pass);
    const [lstDate, setLstDate] = useState(() =>
        preferences.heatmap_cadence === 'weekly'
            ? clampWeeklyDate(LST_DAILY_MAX_DATE)
            : LST_DAILY_MAX_DATE,
    );
    const [lstResolving, setLstResolving] = useState(layer === 'lst-pass');
    const cadenceTouchedRef = useRef(false);
    const modeTouchedRef = useRef(false);
    const bordersTouchedRef = useRef(false);

    useEffect(() => {
        if (!preferencesReady) return;
        if (!cadenceTouchedRef.current) {
            setLstCadence(preferences.heatmap_cadence);
            if (!dateTouchedRef.current) {
                setLstDate(
                    preferences.heatmap_cadence === 'weekly'
                        ? clampWeeklyDate(LST_DAILY_MAX_DATE)
                        : LST_DAILY_MAX_DATE,
                );
            }
            if (preferences.heatmap_cadence === 'weekly') setLstResolving(false);
        }
        if (!modeTouchedRef.current) setLstMode(preferences.heatmap_pass);
        if (!bordersTouchedRef.current) setBordersVisible(preferences.heatmap_borders);
    }, [
        preferencesReady,
        preferences.heatmap_cadence,
        preferences.heatmap_pass,
        preferences.heatmap_borders,
    ]);

    const centers = useMemo(
        () => (allBoundaries ? buildBarangayCenters(allBoundaries) : null),
        [allBoundaries],
    );
    const cityBarangayBoundaries = useMemo<BarangayBoundaries | null>(
        () =>
            allBoundaries && city
                ? barangayBoundariesForCity(allBoundaries, city)
                : null,
        [allBoundaries, city],
    );
    const readings = snapshot?.barangays ?? EMPTY_READINGS;
    const selectedBarangay = useMemo(
        () =>
            city && snapshot && barangayParam
                ? snapshot.barangays.find(
                      (row) =>
                          String(row.psgc) === barangayParam ||
                          row.name === barangayParam,
                  ) ?? null
                : null,
        [city, snapshot, barangayParam],
    );
    const selectedPsgc = selectedBarangay ? String(selectedBarangay.psgc) : null;
    const selectedMap = useMemo<AtlasMapSelection | null>(
        () =>
            selectedBarangay
                ? {
                      psgc: String(selectedBarangay.psgc),
                      name: selectedBarangay.name,
                      severityKey: atlasSeverityKey(
                          selectedBarangay.p90_lst,
                          selectedBarangay.severity,
                      ),
                  }
                : null,
        [selectedBarangay],
    );
    const cityStat = city && overview
        ? overview.cities.find((item) => item.name === city) ?? null
        : null;

    const periodLabel = city
        ? formatAtlasPeriod(
              snapshot?.meta.period_start ?? cityStat?.periodStart,
              snapshot?.meta.period_end ?? cityStat?.periodEnd,
          )
        : overview
          ? overview.periodsUniform
              ? formatAtlasPeriod(overview.period.start, overview.period.end)
              : 'Multiple snapshot windows'
          : '';

    const fatalError =
        overviewResource.error ??
        boundariesResource.error ??
        cityBoundariesResource.error;
    // Panels only need the overview, so they appear first; the map and its
    // barangay shapes finish behind them.
    const loading = !fatalError && !overview;
    const mapPending =
        !mapReady || boundariesResource.loading || cityBoundariesResource.loading;

    const handleMapReady = useCallback(() => setMapReady(true), []);

    // Keep the global city context aligned with the atlas city view so linked
    // pages (hotspots, reports, mitigation, assistant) stay in context.
    useEffect(() => {
        if (city) setSelected(city);
    }, [city, setSelected]);

    useEffect(() => {
        // PageSlot keeps visited pages mounted, so re-assert this page's title
        // whenever the route becomes visible again (Dashboard's topbar sets
        // its own title while this workspace is hidden).
        const syncTitle = () => {
            const scope = city
                ? selectedBarangay
                    ? `${selectedBarangay.name} · ${city}`
                    : `${city} Heat Map`
                : 'Pilot Heat Map';
            document.title = `${scope} · INIT.AI | Urban Intelligence Platform`;
        };
        syncTitle();
        document.addEventListener('page-visible', syncTitle);
        return () => document.removeEventListener('page-visible', syncTitle);
    }, [city, selectedBarangay]);

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => setToast(null), 2400);
        return () => window.clearTimeout(timer);
    }, [toast]);

    // Probe for the latest clear daily LST retrieval over the active area. The
    // pass layer stays hidden until a usable date is found instead of requesting
    // a not-yet-published date and showing an empty raster.
    useEffect(() => {
        if (layer !== 'lst-pass' || lstCadence !== 'daily' || dateTouchedRef.current) {
            setLstResolving(false);
            return;
        }
        let cancelled = false;
        const center: [number, number] = CITY_CONFIG[city ?? activeCity].center;
        void findLatestLstDate(
            center,
            lstSourceId,
            lstMode,
            LST_DAILY_MAX_DATE,
        )
            .then((date) => {
                if (cancelled) return;
                if (!dateTouchedRef.current) setLstDate(date);
                setLstResolving(false);
            })
            .catch(() => {
                if (!cancelled) setLstResolving(false);
            });
        return () => {
            cancelled = true;
        };
    }, [layer, lstSourceId, lstCadence, lstMode, city, activeCity]);

    function showToast(text: string) {
        toastCounterRef.current += 1;
        setToast({ id: toastCounterRef.current, text });
    }

    function openCity(slug: string) {
        const name = cityNameFromSlug(slug);
        if (!name) return;
        setSearchParams(buildAtlasQuery(slug, null, layer));
        setSelected(name);
        rememberAtlasRecent(slug);
    }

    function openBarangay(slug: string, psgc: string) {
        const name = cityNameFromSlug(slug);
        if (!name || !psgc) return;
        setSearchParams(buildAtlasQuery(slug, String(psgc), layer));
        setSelected(name);
        rememberAtlasRecent(slug);
    }

    function goOverview() {
        if (!city) {
            mapApiRef.current?.fitOverview();
            return;
        }
        setSearchParams(buildAtlasQuery(null, null, layer));
    }

    // Step back one level: barangay → LGU → overview.
    const stepBack = useCallback(() => {
        if (!city) return;
        if (selectedPsgc || barangayParam) {
            const slug = cityStat?.slug ?? citySlugFor(city);
            if (!slug) return;
            setSearchParams(buildAtlasQuery(slug, null, layer));
            setSelected(city);
            rememberAtlasRecent(slug);
            return;
        }
        setSearchParams(buildAtlasQuery(null, null, layer));
    }, [
        city,
        cityStat?.slug,
        selectedPsgc,
        barangayParam,
        layer,
        setSearchParams,
        setSelected,
    ]);

    // Escape backs out one level once menus, popups, dialogs, and the
    // temporary sidebar overlays have had their chance to close first.
    useEffect(() => {
        if (pathname !== '/heatmap') return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            if (
                event.target instanceof Element &&
                event.target.closest(
                    'input, textarea, select, [contenteditable="true"]',
                )
            ) {
                return;
            }
            if (
                document.querySelector(
                    '.atlas-rail-scrim, .sidebar.mobile-open, .atlas-search-results, .atlas-lst-popup-wrapper, [role="dialog"], .account-menu.open',
                )
            ) {
                return;
            }
            if (!city) return;
            stepBack();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [pathname, city, stepBack]);

    function changeLayer(next: AtlasLayer) {
        if (next === layer) return;
        if (next === 'lst-pass') {
            setLstResolving(lstCadence === 'daily' && !dateTouchedRef.current);
        } else {
            setLstResolving(false);
        }
        const activeSlug = cityStat?.slug ?? (city ? citySlugFor(city) : null);
        const activeBarangay = city
            ? selectedPsgc ?? barangayParam ?? null
            : null;
        setSearchParams(buildAtlasQuery(activeSlug, activeBarangay, next), {
            replace: true,
        });
    }

    async function copyViewLink() {
        const activeSlug = cityStat?.slug ?? (city ? citySlugFor(city) : null);
        const activeBarangay = city
            ? selectedPsgc ?? barangayParam ?? null
            : null;
        const query = buildAtlasQuery(activeSlug, activeBarangay, layer).toString();
        const url = `${window.location.origin}/heatmap${query ? `?${query}` : ''}`;
        let copied = false;
        try {
            await navigator.clipboard.writeText(url);
            copied = true;
        } catch {
            copied = false;
        }
        if (!copied) {
            try {
                const textarea = document.createElement('textarea');
                textarea.value = url;
                textarea.setAttribute('readonly', '');
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                textarea.style.pointerEvents = 'none';
                document.body.appendChild(textarea);
                textarea.select();
                copied = document.execCommand('copy');
                textarea.remove();
            } catch {
                copied = false;
            }
        }
        showToast(
            copied
                ? 'View link copied'
                : 'Copy the page URL from the address bar',
        );
    }

    const dateMin =
        lstCadence === 'weekly' ? LST_WEEKLY_MIN_DATE : LST_DAILY_MIN_DATE;
    const dateMax =
        lstCadence === 'weekly' ? LST_WEEKLY_MAX_DATE : LST_DAILY_MAX_DATE;

    function changeLstDate(date: string) {
        dateTouchedRef.current = true;
        setLstDate(date);
        setLstResolving(false);
    }

    function changeLstSource(next: LstSourceId) {
        if (next === lstSourceId) return;
        setLstSourceId(next);
        dateTouchedRef.current = false;
        setLstResolving(layer === 'lst-pass' && lstCadence === 'daily');
        if (lstCadence === 'daily') setLstDate(LST_DAILY_MAX_DATE);
    }

    function changeLstCadence(next: LstCadence) {
        cadenceTouchedRef.current = true;
        setLstCadence(next);
        if (next === 'weekly') {
            setLstResolving(false);
            const periodStart = weeklyStartFor(lstDate);
            setLstDate(
                periodStart < LST_WEEKLY_MIN_DATE
                    ? LST_WEEKLY_MIN_DATE
                    : periodStart > LST_WEEKLY_MAX_DATE
                      ? LST_WEEKLY_MAX_DATE
                      : periodStart,
            );
            return;
        }
        setLstDate(
            lstDate < LST_DAILY_MIN_DATE
                ? LST_DAILY_MIN_DATE
                : lstDate > LST_DAILY_MAX_DATE
                  ? LST_DAILY_MAX_DATE
                  : lstDate,
        );
        setLstResolving(
            layer === 'lst-pass' && !dateTouchedRef.current,
        );
    }

    function changeLstMode(next: LstMode) {
        if (next === lstMode) return;
        modeTouchedRef.current = true;
        setLstMode(next);
        if (
            layer === 'lst-pass' &&
            lstCadence === 'daily' &&
            !dateTouchedRef.current
        ) {
            setLstResolving(true);
        }
    }

    const timelineStart = city
        ? snapshot?.meta.period_start ?? cityStat?.periodStart
        : overview?.period.start;
    const timelineEnd = city
        ? snapshot?.meta.period_end ?? cityStat?.periodEnd
        : overview?.period.end;

    return (
        <Page className="atlas keep-dark">
            <MapView
                overview={overview}
                city={city}
                layer={layer}
                lstVisible={layer === 'lst-pass' && !lstResolving}
                cityBoundaries={cityBoundariesData}
                barangayBoundaries={cityBarangayBoundaries}
                barangayCenters={centers}
                barangayReadings={readings}
                selectedBarangay={selectedMap}
                bordersVisible={bordersVisible}
                lstSourceId={lstSourceId}
                lstDate={lstDate}
                lstCadence={lstCadence}
                lstMode={lstMode}
                onSelectCity={openCity}
                onSelectBarangay={({ slug, psgc }) => openBarangay(slug, psgc)}
                onStepBack={stepBack}
                onReady={handleMapReady}
                apiRef={mapApiRef}
            />

            {overview ? (
                <>
                    <AtlasTopbar
                        overview={overview}
                        city={city}
                        barangayName={selectedBarangay?.name ?? null}
                        periodLabel={periodLabel}
                        railHidden={railHidden}
                        onOverview={goOverview}
                        onSelectCity={openCity}
                        onSelectBarangay={openBarangay}
                        onCopyLink={copyViewLink}
                        onToggleRail={toggleRailHidden}
                        onOpenNav={openMobileNav}
                    />

                    <AtlasLayersPanel
                        overview={overview}
                        city={city}
                        snapshot={snapshot}
                        layer={layer}
                        onLayerChange={changeLayer}
                        collapsed={layersCollapsed}
                        onToggleCollapsed={() =>
                            setLayersCollapsed((collapsed) => !collapsed)
                        }
                        bordersVisible={bordersVisible}
                        onToggleBorders={() => {
                            bordersTouchedRef.current = true;
                            setBordersVisible((visible) => !visible);
                        }}
                        lstSourceId={lstSourceId}
                        lstDate={lstDate}
                        lstCadence={lstCadence}
                        lstMode={lstMode}
                        lstResolving={lstResolving}
                        dateMin={dateMin}
                        dateMax={dateMax}
                        onSourceChange={changeLstSource}
                        onDateChange={changeLstDate}
                        onCadenceChange={changeLstCadence}
                        onModeChange={changeLstMode}
                    />

                    <AtlasInspector
                        overview={overview}
                        city={city}
                        snapshot={snapshot}
                        selectedPsgc={selectedPsgc}
                        loading={Boolean(city && snapshotResource.loading)}
                        error={city ? snapshotResource.error : null}
                        onOpenCity={openCity}
                        onOpenBarangay={openBarangay}
                        onOverview={goOverview}
                        onCopyLink={copyViewLink}
                    />

                    <div
                        className="atlas-timeline atlas-glass bento-card"
                        id="atlas-timeline"
                        role="note"
                        aria-label="Snapshot period"
                    >
                        <span className="atlas-timeline-icon" aria-hidden="true">
                            <i className="fa-regular fa-calendar-days"></i>
                        </span>
                        <div className="atlas-timeline-copy">
                            <small>
                                {city
                                    ? 'Single snapshot · MODIS Aqua 8-day'
                                    : `${CITY_NAMES.length} snapshots · MODIS Aqua 8-day`}
                            </small>
                            <strong>{periodLabel}</strong>
                        </div>
                        <div className="atlas-timeline-track" aria-hidden="true">
                            <div className="atlas-timeline-bar"></div>
                            <div className="atlas-timeline-ticks">
                                <span>{formatAtlasDayMonth(timelineStart)}</span>
                                <span>{formatAtlasDayMonth(timelineEnd)}</span>
                            </div>
                        </div>
                    </div>

                    <div
                        className="atlas-map-tools atlas-glass bento-card"
                        id="atlas-map-tools"
                        role="group"
                        aria-label="Map controls"
                    >
                        <button
                            type="button"
                            title="Zoom in"
                            aria-label="Zoom in"
                            onClick={() => mapApiRef.current?.zoomIn()}
                        >
                            <i className="fa-solid fa-plus" aria-hidden="true"></i>
                        </button>
                        <button
                            type="button"
                            title="Zoom out"
                            aria-label="Zoom out"
                            onClick={() => mapApiRef.current?.zoomOut()}
                        >
                            <i className="fa-solid fa-minus" aria-hidden="true"></i>
                        </button>
                        <span className="atlas-tool-divider" aria-hidden="true"></span>
                        <button
                            type="button"
                            title="Fit current view"
                            aria-label="Fit current view"
                            onClick={() => mapApiRef.current?.fitCurrent()}
                        >
                            <i className="fa-solid fa-crosshairs" aria-hidden="true"></i>
                        </button>
                    </div>
                </>
            ) : null}

            {overview && !fatalError && mapPending ? (
                <div
                    className="atlas-pass-loading atlas-map-pending atlas-glass bento-card"
                    role="status"
                >
                    <span className="atlas-spinner is-small" aria-hidden="true"></span>
                    Drawing the map…
                </div>
            ) : overview && layer === 'lst-pass' && lstResolving ? (
                <div
                    className="atlas-pass-loading atlas-glass bento-card"
                    role="status"
                >
                    <span className="atlas-spinner is-small" aria-hidden="true"></span>
                    Finding latest clear GIBS LST pass…
                </div>
            ) : null}

            <div
                className={`atlas-toast${toast ? ' is-visible' : ''}`}
                role="status"
                aria-live="polite"
            >
                {toast?.text ?? ''}
            </div>

            {fatalError ? (
                <div className="atlas-loading" role="alert">
                    <div className="atlas-load-error atlas-glass bento-card">
                        <i
                            className="fa-solid fa-triangle-exclamation"
                            aria-hidden="true"
                        ></i>
                        <strong>Couldn&apos;t load pilot snapshots</strong>
                        <p>
                            The Heat Map needs the {CITY_NAMES.length} LGU
                            snapshots and boundaries. Check your connection and
                            try again.
                        </p>
                        <div className="atlas-load-error-actions">
                            <button
                                type="button"
                                className="atlas-btn-ghost"
                                onClick={() => window.location.reload()}
                            >
                                <i
                                    className="fa-solid fa-rotate-right"
                                    aria-hidden="true"
                                ></i>
                                Retry
                            </button>
                            <Link to="/dashboard" className="atlas-btn-ghost">
                                <i
                                    className="fa-solid fa-arrow-left"
                                    aria-hidden="true"
                                ></i>
                                Back to dashboard
                            </Link>
                        </div>
                    </div>
                </div>
            ) : loading ? (
                <AtlasSkeleton label={`Loading ${CITY_NAMES.length} pilot snapshots`} />
            ) : null}
        </Page>
    );
}
