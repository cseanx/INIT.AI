import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, Popup, setWorkerUrl } from 'maplibre-gl';
import type {
    GeoJSONSource,
    MapMouseEvent,
    RasterTileSource,
    StyleSpecification,
} from 'maplibre-gl';
import type { Feature, FeatureCollection, Point } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { CITY_CONFIG, type CityName } from '../../contexts/CityContext';
import type { Severity, SnapshotBarangay } from '../../types';
import type { AtlasLayer, NcrOverview } from '../../services/ncrAtlas';
import { cityNameFromSlug, citySlugFor } from '../../services/ncrAtlas';
import {
    ATLAS_SEVERITY_COLOR,
    ATLAS_SEVERITY_SHORT,
    atlasColorAt,
    atlasColorForValue,
    atlasSeverityKey,
    formatAtlasInt,
    formatAtlasPct,
} from '../../utils/atlas';
import {
    barangayAt,
    borderFeatureCollection,
    type BarangayBoundaries,
} from './barangayBorders';
import {
    CITY_LABEL_PRIORITY,
    PILOT_BOUNDS,
    type NcrCityBoundaries,
} from './atlasGeo';
import {
    GIBS_LST_ATTRIBUTION,
    GIBS_LST_LAYER_ID,
    GIBS_LST_SOURCE_ID,
    LST_CADENCE_LABEL,
    LST_MODE_LABEL,
    formatLstDate,
    getLstSource,
    gibsLstTileUrl,
    type LstCadence,
    type LstMode,
    type LstSourceId,
} from './gibsLst';
import { sampleGibsLstPoint, type GibsLstSample } from './gibsLstSample';
import { lstRecolorUrl, registerLstRecolorProtocol } from './lstRecolor';
import { isLitePerf } from '../../utils/perfTier';

// MapLibre needs its worker resolved by the bundler when using a vector style.
setWorkerUrl(workerUrl);
registerLstRecolorProtocol();

/**
 * Free, keyless raster basemap. Esri's World Dark Gray Canvas is reliable and
 * keyless; the reference-label layer and OpenFreeMap vectors are left out so
 * the atlas can draw its own Outfit labels and keep chrome legible. The dark
 * background + lowered raster opacity keeps city zoom near-black.
 */
const BASEMAP_STYLE: StyleSpecification = {
    version: 8,
    sources: {
        basemap: {
            type: 'raster',
            tiles: [
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            attribution:
                'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community',
        },
    },
    layers: [
        {
            id: 'basemap-background',
            type: 'background',
            paint: { 'background-color': '#050608' },
        },
        {
            id: 'basemap',
            type: 'raster',
            source: 'basemap',
            paint: {
                // Darker at city zoom so data fills, labels, and chrome keep
                // the obsidian-glass hierarchy over the keyless base map.
                'raster-opacity': [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    6,
                    0.58,
                    9,
                    0.62,
                    10.6,
                    0.5,
                    12,
                    0.4,
                    14,
                    0.34,
                    17,
                    0.32,
                ],
            },
        },
    ],
};

/** Keep the camera around the Philippines so users can't wander the world. */
const TRAVEL_LIMITS: [[number, number], [number, number]] = [
    [113.0, 2.0],
    [130.5, 23.5],
];

const CITY_SOURCE_ID = 'atlas-cities';
const CITY_FILL_LAYER_ID = 'atlas-city-fill';
const CITY_LINE_LAYER_ID = 'atlas-city-line';
const HOTSPOT_SOURCE_ID = 'atlas-hotspots';
const HOTSPOT_LAYER_ID = 'atlas-hotspots-dots';
const BORDER_SOURCE_ID = 'atlas-barangay-borders';
const BORDER_LINE_LAYER_ID = 'atlas-barangay-line';
const BORDER_HOVER_LAYER_ID = 'atlas-barangay-hover';
const BORDER_SELECTED_LAYER_ID = 'atlas-barangay-selected';

const EMPTY_COLLECTION: FeatureCollection = {
    type: 'FeatureCollection',
    features: [],
};

interface HotspotProperties {
    psgc: string;
    slug: string;
    name: string;
    severity: Severity;
}

type HotspotCollection = FeatureCollection<Point, HotspotProperties>;

const EMPTY_HOTSPOTS: HotspotCollection = {
    type: 'FeatureCollection',
    features: [],
};

export interface AtlasMapSelection {
    psgc: string;
    name: string;
    severityKey: ReturnType<typeof atlasSeverityKey>;
}

export interface AtlasMapHandle {
    /** Fit the selected LGU, or all pilot LGUs in overview. */
    fitCurrent: (animate?: boolean) => void;
    fitOverview: (animate?: boolean) => void;
    zoomIn: () => void;
    zoomOut: () => void;
}

export interface AtlasMapProps {
    className?: string;
    overview: NcrOverview | null;
    city: CityName | null;
    layer: AtlasLayer;
    /** Whether the NASA GIBS raster should be painted (false while probing). */
    lstVisible: boolean;
    cityBoundaries: NcrCityBoundaries | null;
    barangayBoundaries: BarangayBoundaries | null;
    barangayCenters: Map<string, [number, number]> | null;
    barangayReadings: SnapshotBarangay[];
    selectedBarangay: AtlasMapSelection | null;
    bordersVisible: boolean;
    lstSourceId: LstSourceId;
    lstDate: string;
    lstCadence: LstCadence;
    lstMode: LstMode;
    onSelectCity: (slug: string) => void;
    onSelectBarangay: (selection: {
        psgc: string;
        name: string;
        slug: string;
    }) => void;
    /** Back out one level: barangay → city → overview. */
    onStepBack: () => void;
    onReady?: () => void;
    apiRef?: { current: AtlasMapHandle | null };
}

function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => {
        switch (char) {
            case '&':
                return '&amp;';
            case '<':
                return '&lt;';
            case '>':
                return '&gt;';
            case '"':
                return '&quot;';
            default:
                return '&#39;';
        }
    });
}

function popupShell(body: string): string {
    return `<div class="atlas-popup">${body}</div>`;
}

function loadingPopupHtml(
    sourceLabel: string,
    lat: number,
    lng: number,
): string {
    return popupShell(`
        <div class="atlas-popup-title">Reading NASA LST…</div>
        <div class="atlas-popup-sub">${escapeHtml(sourceLabel)} · 1 km pixel</div>
        <div class="atlas-popup-meta">${lat.toFixed(4)}, ${lng.toFixed(4)}</div>
    `);
}

function resultPopupHtml(
    sample: GibsLstSample,
    pass: {
        lstSourceId: LstSourceId;
        lstDate: string;
        lstMode: LstMode;
        lstCadence: LstCadence;
    },
    lat: number,
    lng: number,
): string {
    const source = getLstSource(pass.lstSourceId);
    const passLine = `${formatLstDate(pass.lstDate)} · ${LST_MODE_LABEL[pass.lstMode]} · ${LST_CADENCE_LABEL[pass.lstCadence]}`;
    const coords = `${lat.toFixed(3)}, ${lng.toFixed(3)} · NASA GIBS`;
    const sub = `${source.label} LST · ${source.algorithm} · 1 km`;

    if (sample.status === 'ok') {
        return popupShell(`
            <div class="atlas-popup-title">Land-surface temperature</div>
            <div class="atlas-popup-sub">${escapeHtml(sub)}</div>
            <div class="atlas-popup-temp">≈ ${sample.tempC.toFixed(1)} °C</div>
            <div class="atlas-popup-meta">${escapeHtml(passLine)}</div>
            <div class="atlas-popup-meta">${escapeHtml(coords)}</div>
            <div class="atlas-popup-note">~1 km color-bin estimate from the NASA raster shown — not a live sensor reading.</div>
        `);
    }

    if (sample.status === 'nodata') {
        return popupShell(`
            <div class="atlas-popup-title">Land-surface temperature</div>
            <div class="atlas-popup-sub">${escapeHtml(sub)}</div>
            <div class="atlas-popup-temp empty">No retrieval</div>
            <div class="atlas-popup-meta">${escapeHtml(passLine)}</div>
            <div class="atlas-popup-meta">${escapeHtml(coords)}</div>
            <div class="atlas-popup-note">Cloud or ocean for this ${escapeHtml(source.label)} pass — there is no LST pixel here.</div>
        `);
    }

    return popupShell(`
        <div class="atlas-popup-title">Land-surface temperature</div>
        <div class="atlas-popup-sub">${escapeHtml(sub)}</div>
        <div class="atlas-popup-temp empty">Unavailable</div>
        <div class="atlas-popup-meta">${escapeHtml(passLine)}</div>
        <div class="atlas-popup-meta">${escapeHtml(coords)}</div>
        <div class="atlas-popup-note">The NASA GIBS tile for this pass could not be read. Try another date, pass, or satellite source.</div>
    `);
}

interface SafePadding {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

function rectForId(id: string): DOMRect | null {
    const el = document.getElementById(id);
    if (!el) return null;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    const rect = el.getBoundingClientRect();
    return rect.width > 2 && rect.height > 2 ? rect : null;
}

/** Camera padding that keeps the subject clear of the floating chrome. */
function computeAtlasPadding(
    container: HTMLDivElement,
    mobile: boolean,
): SafePadding {
    const height = container.clientHeight || window.innerHeight;
    const rootRect = container.getBoundingClientRect();

    if (mobile || window.innerWidth < 900) {
        const top = Math.max(68, Math.min(104, Math.round(height * 0.1)));
        const inspector = rectForId('atlas-inspector');
        const inspectorTop = inspector ? inspector.top - rootRect.top : height * 0.68;
        const rawBottom = height - inspectorTop + 14;
        const bottom = Math.min(
            Math.max(150, rawBottom),
            Math.max(120, height - top - 140),
        );
        return { top, bottom, left: 18, right: 18 };
    }

    const layers = rectForId('atlas-layers-panel');
    const inspector = rectForId('atlas-inspector');
    const timeline = rectForId('atlas-timeline');
    const left = layers ? Math.max(16, layers.right - rootRect.left + 26) : 280;
    const right = inspector ? Math.max(16, rootRect.right - inspector.left + 26) : 380;
    const top = 84;
    const timelinePad = timeline ? rootRect.bottom - timeline.top + 16 : 82;
    const bottom = Math.min(timelinePad, Math.max(60, height - top - 180));
    return { top, bottom, left, right };
}

function prefersReducedMotion(): boolean {
    return (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

function positionsOverlap(
    a: { left: number; top: number; right: number; bottom: number },
    b: { left: number; top: number; right: number; bottom: number },
    gap = 0,
): boolean {
    return !(
        a.right + gap <= b.left ||
        a.left - gap >= b.right ||
        a.bottom + gap <= b.top ||
        a.top - gap >= b.bottom
    );
}

/**
 * Heat Map workspace: full-bleed MapLibre canvas with the NCR snapshot atlas,
 * real NASA GIBS LST passes, barangay boundaries, and floating glass chrome.
 */
export default function MapView({
    className = '',
    overview,
    city,
    layer,
    lstVisible,
    cityBoundaries,
    barangayBoundaries,
    barangayCenters,
    barangayReadings,
    selectedBarangay,
    bordersVisible,
    lstSourceId,
    lstDate,
    lstCadence,
    lstMode,
    onSelectCity,
    onSelectBarangay,
    onStepBack,
    onReady,
    apiRef,
}: AtlasMapProps) {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const labelsRef = useRef<HTMLDivElement>(null);
    const tipRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const popupRef = useRef<Popup | null>(null);
    const markerRef = useRef<Marker | null>(null);
    const hoveredBorderIdRef = useRef<string | null>(null);
    const sampleTokenRef = useRef(0);
    const appliedSelectionRef = useRef(
        `${lstSourceId}:${lstDate}:${lstCadence}:${lstMode}`,
    );
    const lastFitKeyRef = useRef<string | null>(null);
    const onReadyRef = useRef(onReady);
    onReadyRef.current = onReady;

    const [mapReady, setMapReady] = useState(false);

    const cityBySlug = useMemo(
        () => new Map((overview?.cities ?? []).map((item) => [item.slug, item])),
        [overview],
    );
    const barangayByPsgc = useMemo(
        () => new Map((overview?.barangays ?? []).map((item) => [item.psgc, item])),
        [overview],
    );
    const readingByName = useMemo(
        () => new Map(barangayReadings.map((item) => [item.name, item])),
        [barangayReadings],
    );

    const hotspotData = useMemo<HotspotCollection>(() => {
        if (!overview || !barangayCenters) return EMPTY_HOTSPOTS;
        const features: Array<Feature<Point, HotspotProperties>> = [];
        for (const row of overview.barangays) {
            if (row.p90 == null || !row.severity) continue;
            const center = barangayCenters.get(String(row.psgc));
            if (!center) continue;
            features.push({
                type: 'Feature',
                properties: {
                    psgc: String(row.psgc),
                    slug: row.slug,
                    name: row.name,
                    severity: row.severity,
                },
                geometry: { type: 'Point', coordinates: center },
            });
        }
        return { type: 'FeatureCollection', features };
    }, [overview, barangayCenters]);

    const latestRef = useRef({
        overview,
        city,
        layer,
        lstVisible,
        cityBoundaries,
        barangayBoundaries,
        barangayCenters,
        barangayReadings,
        readingByName,
        barangayByPsgc,
        cityBySlug,
        selectedBarangay,
        bordersVisible,
        lstSourceId,
        lstDate,
        lstCadence,
        lstMode,
        onSelectCity,
        onSelectBarangay,
        onStepBack,
    });
    latestRef.current = {
        overview,
        city,
        layer,
        lstVisible,
        cityBoundaries,
        barangayBoundaries,
        barangayCenters,
        barangayReadings,
        readingByName,
        barangayByPsgc,
        cityBySlug,
        selectedBarangay,
        bordersVisible,
        lstSourceId,
        lstDate,
        lstCadence,
        lstMode,
        onSelectCity,
        onSelectBarangay,
        onStepBack,
    };

    function clearBorderHover() {
        const map = mapRef.current;
        const id = hoveredBorderIdRef.current;
        if (!id) return;
        hoveredBorderIdRef.current = null;
        if (!map) return;
        try {
            map.setFeatureState({ source: BORDER_SOURCE_ID, id }, { hover: false });
        } catch {
            /* source or feature removed */
        }
    }

    function hideTip() {
        tipRef.current?.classList.remove('is-visible');
    }

    function positionTip(clientX: number, clientY: number) {
        const tip = tipRef.current;
        if (!tip) return;
        const host = tip.parentElement;
        const width = host?.clientWidth ?? window.innerWidth;
        const height = host?.clientHeight ?? window.innerHeight;
        const tipWidth = tip.offsetWidth;
        const tipHeight = tip.offsetHeight;
        let left = clientX + 16;
        let top = clientY + 16;
        if (left + tipWidth > width - 10) left = clientX - tipWidth - 14;
        if (top + tipHeight > height - 10) top = clientY - tipHeight - 14;
        left = Math.min(Math.max(10, left), Math.max(10, width - tipWidth - 10));
        top = Math.min(Math.max(10, top), Math.max(10, height - tipHeight - 10));
        tip.style.left = `${Math.round(left)}px`;
        tip.style.top = `${Math.round(top)}px`;
    }

    function showTip(html: string, clientX: number, clientY: number) {
        const tip = tipRef.current;
        if (!tip) return;
        tip.innerHTML = html;
        tip.classList.add('is-visible');
        positionTip(clientX, clientY);
    }

    function fitCity(cityName: CityName, animate = true, map = mapRef.current) {
        const container = mapContainerRef.current;
        if (!map || !container) return;
        map.fitBounds(CITY_CONFIG[cityName].bounds, {
            padding: computeAtlasPadding(container, window.innerWidth < 900),
            duration: animate && !prefersReducedMotion() ? 650 : 0,
        });
    }

    function fitOverview(animate = true, map = mapRef.current) {
        const container = mapContainerRef.current;
        if (!map || !container) return;
        map.fitBounds(PILOT_BOUNDS, {
            padding: computeAtlasPadding(container, window.innerWidth < 900),
            duration: animate && !prefersReducedMotion() ? 650 : 0,
        });
    }

    function fitBarangay(
        psgc: string,
        cityName: CityName,
        animate = true,
        map = mapRef.current,
    ) {
        const container = mapContainerRef.current;
        const center = latestRef.current.barangayCenters?.get(String(psgc));
        if (!map || !container) return;
        if (!center) {
            fitCity(cityName, animate, map);
            return;
        }
        const padding = computeAtlasPadding(container, window.innerWidth < 900);
        const camera = map.cameraForBounds(CITY_CONFIG[cityName].bounds, { padding });
        const cityZoom = camera?.zoom ?? map.getZoom();
        const maxZoom = Math.min(14.4, Math.max(11.5, cityZoom + 1.35));
        const delta = 0.0012;
        map.fitBounds(
            [
                [center[0] - delta, center[1] - delta],
                [center[0] + delta, center[1] + delta],
            ],
            {
                padding,
                maxZoom,
                duration: animate && !prefersReducedMotion() ? 620 : 0,
            },
        );
    }

    // Create the map once. All data-dependent effects below synchronize it.
    useEffect(() => {
        const container = mapContainerRef.current;
        if (!container || mapRef.current) return;

        const map = new MapLibreMap({
            container,
            style: BASEMAP_STYLE,
            center: [121.18, 13.5],
            zoom: 7.4,
            minZoom: 6,
            maxZoom: 17,
            maxBounds: TRAVEL_LIMITS,
            attributionControl: { compact: true },
            dragRotate: false,
            touchPitch: false,
            maxPitch: 0,
            renderWorldCopies: false,
            trackResize: true,
            // Fewer pixels and no symbol cross-fades on low-end devices.
            ...(isLitePerf() ? { pixelRatio: 1, fadeDuration: 0 } : {}),
        });
        mapRef.current = map;

        // MapLibre starts compact attribution expanded. Keep it collapsed to
        // the (i) pill until the user explicitly opens it; the control is
        // mounted asynchronously, so observe the container until it appears.
        let attributionToggled = false;
        let attributionButton: Element | null = null;
        const onAttributionToggle = () => {
            attributionToggled = true;
            attributionObserver?.disconnect();
        };
        const collapseAttribution = () => {
            if (attributionToggled) return;
            const el = container.querySelector('.maplibregl-ctrl-attrib');
            if (!el) return;
            if (el.classList.contains('maplibregl-compact-show')) {
                el.classList.remove('maplibregl-compact-show');
            }
            if (el.hasAttribute('open')) el.removeAttribute('open');
            const button = el.querySelector('.maplibregl-ctrl-attrib-button');
            if (button && button !== attributionButton) {
                attributionButton = button;
                button.addEventListener('click', onAttributionToggle, true);
            }
        };
        const attributionObserver =
            typeof MutationObserver !== 'undefined'
                ? new MutationObserver(collapseAttribution)
                : null;
        attributionObserver?.observe(container, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class', 'open'],
        });
        collapseAttribution();

        let destroyed = false;
        let readySignaled = false;

        // The sidebar rail/collapse and fullscreen toggle change the map
        // wrapper's width with CSS transitions. MapLibre only tracks window
        // resizes, so observe the wrapper directly and resize once per frame
        // to keep tiles crisp and prevent clipping while the shell animates.
        let resizeFrame = 0;
        const mapResizeObserver =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(() => {
                      cancelAnimationFrame(resizeFrame);
                      resizeFrame = requestAnimationFrame(() => {
                          if (destroyed) return;
                          if (
                              container.clientWidth === 0 ||
                              container.clientHeight === 0
                          ) {
                              return;
                          }
                          map.resize();
                      });
                  })
                : null;
        mapResizeObserver?.observe(container);

        const signalReady = () => {
            if (destroyed || readySignaled) return;
            readySignaled = true;
            setMapReady(true);
            onReadyRef.current?.();
        };

        const styleHasLayers = (): boolean => {
            try {
                return Boolean(map.getStyle().layers?.length);
            } catch {
                return false;
            }
        };

        const addLstLayer = () => {
            if (map.getSource(GIBS_LST_SOURCE_ID) || !styleHasLayers()) return;
            const state = latestRef.current;
            map.addSource(GIBS_LST_SOURCE_ID, {
                type: 'raster',
                tiles: [
                    lstRecolorUrl(
                        gibsLstTileUrl(
                            state.lstSourceId,
                            state.lstDate,
                            state.lstMode,
                            state.lstCadence,
                        ),
                    ),
                ],
                tileSize: 256,
                minzoom: 0,
                maxzoom: 7,
                attribution: GIBS_LST_ATTRIBUTION,
            });
            map.addLayer(
                {
                    id: GIBS_LST_LAYER_ID,
                    type: 'raster',
                    source: GIBS_LST_SOURCE_ID,
                    layout: {
                        visibility: state.lstVisible ? 'visible' : 'none',
                    },
                    paint: {
                        'raster-opacity': 0.76,
                        'raster-resampling': 'nearest',
                        'raster-fade-duration': 0,
                    },
                },
            );
            appliedSelectionRef.current = `${state.lstSourceId}:${state.lstDate}:${state.lstCadence}:${state.lstMode}`;
        };

        const addAtlasLayers = () => {
            if (map.getSource(CITY_SOURCE_ID) || !styleHasLayers()) return;
            const state = latestRef.current;

            map.addSource(CITY_SOURCE_ID, {
                type: 'geojson',
                data:
                    (state.cityBoundaries as FeatureCollection | null) ??
                    EMPTY_COLLECTION,
            });
            map.addLayer({
                id: CITY_FILL_LAYER_ID,
                type: 'fill',
                source: CITY_SOURCE_ID,
                layout: { visibility: 'visible' },
                paint: {
                    'fill-color': 'rgba(255,255,255,0.03)',
                    'fill-opacity': 0.1,
                },
            });
            map.addLayer({
                id: CITY_LINE_LAYER_ID,
                type: 'line',
                source: CITY_SOURCE_ID,
                layout: { 'line-join': 'round', 'line-cap': 'round' },
                paint: {
                    'line-color': 'rgba(255,255,255,0.30)',
                    'line-width': 1.05,
                },
            });

            const bordersOn = Boolean(
                state.city && state.bordersVisible && state.barangayBoundaries,
            );
            const borderVisibility = bordersOn ? 'visible' : 'none';
            map.addSource(BORDER_SOURCE_ID, {
                type: 'geojson',
                data: borderFeatureCollection(
                    state.barangayBoundaries,
                    state.selectedBarangay?.name ?? null,
                ),
            });
            map.addLayer({
                id: BORDER_LINE_LAYER_ID,
                type: 'line',
                source: BORDER_SOURCE_ID,
                layout: {
                    visibility: borderVisibility,
                    'line-join': 'round',
                },
                paint: {
                    'line-color': '#ffffff',
                    'line-opacity': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        8,
                        0,
                        10,
                        0.07,
                        12,
                        0.15,
                        14,
                        0.3,
                        16,
                        0.46,
                    ],
                    'line-opacity-transition': { duration: 350 },
                    'line-width': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        10,
                        0.5,
                        13,
                        0.75,
                        15,
                        0.95,
                    ],
                },
            });
            map.addLayer({
                id: BORDER_HOVER_LAYER_ID,
                type: 'line',
                source: BORDER_SOURCE_ID,
                layout: {
                    visibility: borderVisibility,
                    'line-join': 'round',
                },
                paint: {
                    'line-color': [
                        'case',
                        ['boolean', ['feature-state', 'hover'], false],
                        '#ffffff',
                        'rgba(255,255,255,0)',
                    ],
                    'line-opacity': 1,
                    'line-width': 1.6,
                },
            });
            map.addLayer({
                id: BORDER_SELECTED_LAYER_ID,
                type: 'line',
                source: BORDER_SOURCE_ID,
                filter: ['==', ['get', 'selected'], true],
                layout: {
                    visibility: borderVisibility,
                    'line-join': 'round',
                },
                paint: {
                    'line-color': '#ffb03a',
                    'line-opacity': 1,
                    'line-width': 2.4,
                },
            });

            map.addSource(HOTSPOT_SOURCE_ID, {
                type: 'geojson',
                data: EMPTY_HOTSPOTS,
            });
            map.addLayer({
                id: HOTSPOT_LAYER_ID,
                type: 'circle',
                source: HOTSPOT_SOURCE_ID,
                layout: { visibility: 'none' },
                paint: {
                    'circle-color': [
                        'match',
                        ['get', 'severity'],
                        'critical',
                        '#ff2d55',
                        'high',
                        '#ff8c42',
                        'moderate',
                        '#ffd23f',
                        '#d0d0d8',
                    ],
                    'circle-radius': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        8,
                        3.1,
                        10.5,
                        3.8,
                        12.5,
                        4.8,
                        15,
                        5.6,
                    ],
                    'circle-stroke-color': 'rgba(5,6,10,0.9)',
                    'circle-stroke-width': 1.15,
                    'circle-opacity': 0.97,
                },
            });
        };

        const initLayers = () => {
            if (destroyed) return;
            addLstLayer();
            addAtlasLayers();
            if (
                map.getSource(GIBS_LST_SOURCE_ID) &&
                map.getSource(CITY_SOURCE_ID) &&
                map.getSource(HOTSPOT_SOURCE_ID)
            ) {
                signalReady();
            }
        };

        const hotspotAt = (point: { x: number; y: number }) => {
            if (!map.getLayer(HOTSPOT_LAYER_ID)) return null;
            return (
                map.queryRenderedFeatures([point.x, point.y], {
                    layers: [HOTSPOT_LAYER_ID],
                })[0] ?? null
            );
        };

        const cityAt = (point: { x: number; y: number }) => {
            if (!map.getLayer(CITY_FILL_LAYER_ID)) return null;
            return (
                map.queryRenderedFeatures([point.x, point.y], {
                    layers: [CITY_FILL_LAYER_ID],
                })[0] ?? null
            );
        };

        const hotspotTipHtml = (feature: { properties?: unknown }): string => {
            const props = (feature.properties ?? {}) as Record<string, unknown>;
            const row = latestRef.current.barangayByPsgc.get(String(props.psgc ?? ''));
            const key = atlasSeverityKey(row?.p90, row?.severity);
            const metric =
                row?.p90 != null
                    ? `${ATLAS_SEVERITY_SHORT[key]} · p90 ${row.p90.toFixed(1)} °C`
                    : ATLAS_SEVERITY_SHORT[key];
            return `<strong>${escapeHtml(String(props.name ?? row?.name ?? 'Barangay'))}</strong><span>${escapeHtml(String(row?.city ?? ''))} · ${escapeHtml(metric)}<br>Click to open barangay</span>`;
        };

        const cityTipHtml = (
            slug: string,
            activeLayer: AtlasLayer,
        ): string => {
            const stat = latestRef.current.cityBySlug.get(slug);
            if (!stat) return '';
            const s = stat.summary;
            let detail: string;
            if (activeLayer === 'canopy') {
                detail = `${formatAtlasPct(s.canopy_mean_pct)} mean canopy (2021 ref) · ${formatAtlasInt(s.hotspot_count)} hotspots`;
            } else if (activeLayer === 'hotspots') {
                detail = `${formatAtlasInt(s.hotspot_count)} hotspots · ${formatAtlasInt(s.with_data_count)} of ${formatAtlasInt(s.barangay_count)} barangays read`;
            } else {
                detail = `${s.mean_p90_c.toFixed(1)} °C mean p90 · ${formatAtlasInt(s.hotspot_count)} hotspots`;
            }
            return `<strong>${escapeHtml(stat.name)}</strong><span>${escapeHtml(detail)}<br>Click to open city snapshot</span>`;
        };

        let labelsFrame = 0;

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (!popupRef.current) return;
            event.preventDefault();
            popupRef.current.remove();
            popupRef.current = null;
            sampleTokenRef.current += 1;
        };

        const handleMove = (event: MapMouseEvent) => {
            const state = latestRef.current;
            if (!state.overview) {
                hideTip();
                clearBorderHover();
                map.getCanvas().style.cursor = '';
                return;
            }

            const hotspot = hotspotAt(event.point);
            if (hotspot) {
                clearBorderHover();
                map.getCanvas().style.cursor = 'pointer';
                showTip(hotspotTipHtml(hotspot), event.point.x, event.point.y);
                return;
            }

            if (state.city && state.bordersVisible && state.barangayBoundaries) {
                const feature = barangayAt(
                    state.barangayBoundaries,
                    event.lngLat.lng,
                    event.lngLat.lat,
                );
                const name = feature?.properties.adm4_en
                    ? String(feature.properties.adm4_en)
                    : '';
                if (feature && name) {
                    const id = String(feature.properties.adm4_psgc ?? '');
                    if (hoveredBorderIdRef.current !== id) {
                        clearBorderHover();
                        if (id) {
                            try {
                                map.setFeatureState(
                                    { source: BORDER_SOURCE_ID, id },
                                    { hover: true },
                                );
                                hoveredBorderIdRef.current = id;
                            } catch {
                                /* source not ready */
                            }
                        }
                    }
                    map.getCanvas().style.cursor = 'pointer';
                    const reading = state.readingByName.get(name);
                    const key = reading
                        ? atlasSeverityKey(reading.p90_lst, reading.severity)
                        : 'none';
                    const metric =
                        reading?.p90_lst != null
                            ? `${ATLAS_SEVERITY_SHORT[key]} · ${reading.p90_lst.toFixed(1)} °C p90`
                            : ATLAS_SEVERITY_SHORT[key];
                    showTip(
                        `<strong>${escapeHtml(name)}</strong><span>${escapeHtml(metric)}<br>Click to inspect barangay</span>`,
                        event.point.x,
                        event.point.y,
                    );
                    return;
                }
            }
            clearBorderHover();

            if (state.layer !== 'lst-pass') {
                const cityFeature = cityAt(event.point);
                const slug =
                    typeof cityFeature?.properties?.slug === 'string'
                        ? cityFeature.properties.slug
                        : null;
                const selectedSlug = state.city ? citySlugFor(state.city) : null;
                if (slug && slug !== selectedSlug) {
                    map.getCanvas().style.cursor = 'pointer';
                    showTip(
                        cityTipHtml(slug, state.layer),
                        event.point.x,
                        event.point.y,
                    );
                    return;
                }
            }

            hideTip();
            map.getCanvas().style.cursor = '';
        };

        const handleClick = async (event: MapMouseEvent) => {
            const state = latestRef.current;
            if (!state.overview) return;
            const selectedPsgc = state.selectedBarangay?.psgc ?? null;

            const hotspot = hotspotAt(event.point);
            if (hotspot) {
                const props = (hotspot.properties ?? {}) as Record<string, unknown>;
                const psgc = String(props.psgc ?? '');
                if (selectedPsgc && psgc === selectedPsgc) {
                    state.onStepBack();
                    return;
                }
                state.onSelectBarangay({
                    psgc,
                    name: String(props.name ?? ''),
                    slug: String(props.slug ?? ''),
                });
                return;
            }

            if (state.city && state.bordersVisible && state.barangayBoundaries) {
                const feature = barangayAt(
                    state.barangayBoundaries,
                    event.lngLat.lng,
                    event.lngLat.lat,
                );
                const name = feature?.properties.adm4_en
                    ? String(feature.properties.adm4_en)
                    : '';
                if (feature && name) {
                    const psgc = String(feature.properties.adm4_psgc ?? '');
                    if (selectedPsgc && psgc === selectedPsgc) {
                        state.onStepBack();
                        return;
                    }
                    state.onSelectBarangay({
                        psgc,
                        name,
                        slug: citySlugFor(state.city),
                    });
                    return;
                }
            }

            if (state.layer !== 'lst-pass') {
                const cityFeature = cityAt(event.point);
                const slug =
                    typeof cityFeature?.properties?.slug === 'string'
                        ? cityFeature.properties.slug
                        : null;
                if (!state.city) {
                    if (slug) state.onSelectCity(slug);
                    return;
                }
                // In a city view, anything outside the selected city's
                // borders — water or a neighbouring city — steps back.
                if (!slug || slug !== citySlugFor(state.city)) {
                    state.onStepBack();
                }
                return;
            }

            // LST pass: sample the real NASA GIBS pixel behind the click.
            if (!state.lstVisible) return;
            const { lng, lat } = event.lngLat;
            popupRef.current?.remove();
            const request = ++sampleTokenRef.current;
            const source = getLstSource(state.lstSourceId);
            const created = new Popup({
                closeButton: false,
                closeOnClick: true,
                offset: 12,
                className: 'atlas-lst-popup-wrapper',
                maxWidth: '300px',
            })
                .setLngLat(event.lngLat)
                .setHTML(loadingPopupHtml(source.label, lat, lng))
                .addTo(map);
            popupRef.current = created;

            const sample = await sampleGibsLstPoint(
                lng,
                lat,
                gibsLstTileUrl(
                    state.lstSourceId,
                    state.lstDate,
                    state.lstMode,
                    state.lstCadence,
                ),
            );
            if (
                destroyed ||
                request !== sampleTokenRef.current ||
                popupRef.current !== created ||
                !created.isOpen()
            ) {
                return;
            }
            created.setHTML(resultPopupHtml(sample, state, lat, lng));
        };

        const handleMouseOut = () => {
            hideTip();
            clearBorderHover();
            map.getCanvas().style.cursor = '';
        };

        const handleDragStart = () => {
            hideTip();
            map.getCanvas().style.cursor = 'grabbing';
        };

        const handleDragEnd = () => {
            map.getCanvas().style.cursor = '';
        };

        const onPageVisible = (event: Event) => {
            const target = event.target as Node | null;
            if (
                target === container ||
                (target instanceof Element && target.contains(container))
            ) {
                map.resize();
                cancelAnimationFrame(labelsFrame);
                labelsFrame = requestAnimationFrame(() => {
                    map.fire('resize');
                });
            }
        };

        map.on('style.load', initLayers);
        initLayers();
        map.on('mousemove', handleMove);
        map.on('click', handleClick);
        map.on('mouseout', handleMouseOut);
        map.on('dragstart', handleDragStart);
        map.on('dragend', handleDragEnd);
        document.addEventListener('keydown', onKeyDown, true);
        document.addEventListener('page-visible', onPageVisible);

        return () => {
            destroyed = true;
            cancelAnimationFrame(resizeFrame);
            mapResizeObserver?.disconnect();
            attributionObserver?.disconnect();
            attributionButton?.removeEventListener(
                'click',
                onAttributionToggle,
                true,
            );
            cancelAnimationFrame(labelsFrame);
            sampleTokenRef.current += 1;
            document.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('page-visible', onPageVisible);
            popupRef.current?.remove();
            popupRef.current = null;
            markerRef.current?.remove();
            markerRef.current = null;
            map.remove();
            mapRef.current = null;
            setMapReady(false);
        };
        // The map is created once; live values are read through refs.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Keep the city polygon source current.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map) return;
        const source = map.getSource(CITY_SOURCE_ID) as GeoJSONSource | undefined;
        source?.setData(
            (cityBoundaries as FeatureCollection | null) ?? EMPTY_COLLECTION,
        );
    }, [cityBoundaries, mapReady]);

    // Keep hotspot points current once overview and centres are ready.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map) return;
        const source = map.getSource(HOTSPOT_SOURCE_ID) as GeoJSONSource | undefined;
        source?.setData(hotspotData);
    }, [hotspotData, mapReady]);

    // Keep barangay boundary polygons and selected state in sync.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map) return;
        clearBorderHover();
        const source = map.getSource(BORDER_SOURCE_ID) as GeoJSONSource | undefined;
        source?.setData(
            borderFeatureCollection(
                barangayBoundaries,
                selectedBarangay?.name ?? null,
            ),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [barangayBoundaries, selectedBarangay?.name, mapReady]);

    // Show/hide border overlay for the selected city.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map) return;
        const visible = Boolean(city && bordersVisible && barangayBoundaries);
        for (const layerId of [
            BORDER_LINE_LAYER_ID,
            BORDER_HOVER_LAYER_ID,
            BORDER_SELECTED_LAYER_ID,
        ]) {
            if (map.getLayer(layerId)) {
                map.setLayoutProperty(
                    layerId,
                    'visibility',
                    visible ? 'visible' : 'none',
                );
            }
        }
        if (!visible) {
            clearBorderHover();
            map.getCanvas().style.cursor = '';
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [city, bordersVisible, barangayBoundaries, mapReady]);

    // Paint city choropleth, hotspot visibility, and LST visibility.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map || !overview) return;
        if (!map.getLayer(CITY_FILL_LAYER_ID) || !map.getLayer(CITY_LINE_LAYER_ID)) {
            return;
        }
        const selectedSlug = city ? citySlugFor(city) : null;
        let fillVisible = true;
        let fillColor: unknown = '#ffffff';
        let fillOpacity: unknown = 0.05;

        if (layer === 'lst-pass') {
            fillVisible = false;
        } else if (!city) {
            if (layer === 'hotspots') {
                fillColor = '#ffffff';
                fillOpacity = 0.04;
            } else {
                const metric = layer === 'canopy' ? 'canopy' : 'lst';
                const domain = overview.domains[metric];
                const match: unknown[] = ['match', ['get', 'slug']];
                for (const stat of overview.cities) {
                    const value =
                        metric === 'canopy'
                            ? stat.summary.canopy_mean_pct
                            : stat.summary.mean_p90_c;
                    match.push(
                        stat.slug,
                        atlasColorForValue(metric, value, domain),
                    );
                }
                match.push(atlasColorAt(metric, 0.5));
                fillColor = match;
                fillOpacity = 0.9;
            }
        } else {
            const match: unknown[] = ['match', ['get', 'slug']];
            for (const stat of overview.cities) {
                const isSelected = stat.slug === selectedSlug;
                let color = '#1a2230';
                if (isSelected) {
                    color =
                        layer === 'canopy'
                            ? atlasColorForValue(
                                  'canopy',
                                  stat.summary.canopy_mean_pct,
                                  overview.domains.canopy,
                              )
                            : '#10151d';
                }
                match.push(stat.slug, color);
            }
            match.push('#1a2230');
            fillColor = match;
            fillOpacity = [
                'case',
                ['==', ['get', 'slug'], selectedSlug ?? ''],
                0.9,
                0.14,
            ];
        }

        map.setLayoutProperty(
            CITY_FILL_LAYER_ID,
            'visibility',
            fillVisible ? 'visible' : 'none',
        );
        map.setPaintProperty(
            CITY_FILL_LAYER_ID,
            'fill-color',
            fillColor as string,
        );
        map.setPaintProperty(
            CITY_FILL_LAYER_ID,
            'fill-opacity',
            fillOpacity as number,
        );

        if (!city) {
            map.setPaintProperty(
                CITY_LINE_LAYER_ID,
                'line-color',
                layer === 'lst-pass'
                    ? 'rgba(255,255,255,0.20)'
                    : 'rgba(255,255,255,0.30)',
            );
            map.setPaintProperty(
                CITY_LINE_LAYER_ID,
                'line-width',
                layer === 'lst-pass' ? 0.75 : 1.05,
            );
        } else {
            map.setPaintProperty(CITY_LINE_LAYER_ID, 'line-color', [
                'case',
                ['==', ['get', 'slug'], selectedSlug ?? ''],
                layer === 'lst-pass'
                    ? 'rgba(255,255,255,0.72)'
                    : 'rgba(255,255,255,0.9)',
                'rgba(255,255,255,0.16)',
            ]);
            map.setPaintProperty(CITY_LINE_LAYER_ID, 'line-width', [
                'case',
                ['==', ['get', 'slug'], selectedSlug ?? ''],
                layer === 'lst-pass' ? 1.2 : 1.55,
                0.8,
            ]);
        }

        if (map.getLayer(HOTSPOT_LAYER_ID)) {
            const showHotspots =
                layer === 'hotspots' || (Boolean(city) && layer === 'surface');
            map.setLayoutProperty(
                HOTSPOT_LAYER_ID,
                'visibility',
                showHotspots ? 'visible' : 'none',
            );
            if (showHotspots) {
                map.setFilter(
                    HOTSPOT_LAYER_ID,
                    city ? ['==', ['get', 'slug'], selectedSlug ?? ''] : null,
                );
            }
        }

    }, [mapReady, overview, city, layer]);

    // Swap GIBS tiles when source, date, cadence, or day/night mode changes.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map) return;
        const selection = `${lstSourceId}:${lstDate}:${lstCadence}:${lstMode}`;
        if (appliedSelectionRef.current === selection) return;
        appliedSelectionRef.current = selection;
        const source = map.getSource(GIBS_LST_SOURCE_ID) as
            | RasterTileSource
            | undefined;
        source?.setTiles([
            lstRecolorUrl(gibsLstTileUrl(lstSourceId, lstDate, lstMode, lstCadence)),
        ]);
        map.triggerRepaint();
    }, [lstSourceId, lstDate, lstCadence, lstMode, mapReady]);

    // Reveal the GIBS layer only after the tile template matches the resolved
    // selection, so the initial unpublished date cannot fire a 404 tile load.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map || !map.getLayer(GIBS_LST_LAYER_ID)) return;
        map.setLayoutProperty(
            GIBS_LST_LAYER_ID,
            'visibility',
            layer === 'lst-pass' && lstVisible ? 'visible' : 'none',
        );
    }, [mapReady, layer, lstVisible, lstSourceId, lstDate, lstCadence, lstMode]);

    // Drop an open sample popup whenever the layer context changes.
    useEffect(() => {
        popupRef.current?.remove();
        popupRef.current = null;
        sampleTokenRef.current += 1;
    }, [lstSourceId, lstDate, lstCadence, lstMode, layer, lstVisible, city, bordersVisible]);

    // Selection marker stays visible for hot, low, and no-data barangays alike.
    useEffect(() => {
        const map = mapRef.current;
        if (!mapReady || !map) return;
        if (!selectedBarangay) {
            markerRef.current?.remove();
            markerRef.current = null;
            return;
        }
        const center = barangayCenters?.get(String(selectedBarangay.psgc));
        if (!center) {
            markerRef.current?.remove();
            markerRef.current = null;
            return;
        }
        let marker = markerRef.current;
        if (!marker) {
            const element = document.createElement('div');
            element.className = 'atlas-selected-marker';
            element.innerHTML = '<span></span>';
            marker = new Marker({ element, anchor: 'center' })
                .setLngLat(center)
                .addTo(map);
            markerRef.current = marker;
        } else {
            marker.setLngLat(center);
        }
        marker
            .getElement()
            .style.setProperty(
                '--atlas-marker-color',
                ATLAS_SEVERITY_COLOR[selectedBarangay.severityKey],
            );
    }, [mapReady, selectedBarangay, barangayCenters]);

    // Fit the camera for overview / city / barangay transitions.
    useEffect(() => {
        if (!mapReady || !overview) return;
        const key = city
            ? `${city}:${selectedBarangay?.psgc ?? ''}`
            : 'overview';
        if (lastFitKeyRef.current === key) return;
        const frame = requestAnimationFrame(() => {
            if (!latestRef.current.overview) return;
            if (lastFitKeyRef.current === key) return;
            lastFitKeyRef.current = key;
            if (city && selectedBarangay) {
                fitBarangay(selectedBarangay.psgc, city, true);
            } else if (city) {
                fitCity(city, true);
            } else {
                fitOverview(true);
            }
        });
        return () => cancelAnimationFrame(frame);
        // fit helpers intentionally read live refs; key controls re-fitting
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mapReady, overview, city, selectedBarangay?.psgc]);

    // Imperative controls used by the page's floating map tools.
    useEffect(() => {
        if (!apiRef) return;
        const handle: AtlasMapHandle = {
            fitCurrent: (animate = true) => {
                if (latestRef.current.city) {
                    fitCity(latestRef.current.city, animate);
                } else {
                    fitOverview(animate);
                }
            },
            fitOverview: (animate = true) => fitOverview(animate),
            zoomIn: () =>
                mapRef.current?.zoomIn({
                    duration: prefersReducedMotion() ? 0 : 280,
                }),
            zoomOut: () =>
                mapRef.current?.zoomOut({
                    duration: prefersReducedMotion() ? 0 : 280,
                }),
        };
        apiRef.current = handle;
        return () => {
            if (apiRef.current === handle) apiRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apiRef, mapReady]);

    // Collision-aware city labels floating over the overview.
    useEffect(() => {
        const overlay = labelsRef.current;
        const map = mapRef.current;
        if (!overview || !mapReady || !overlay || !map) return;

        let frame = 0;
        const update = () => {
            frame = 0;
            const buttons = Array.from(
                overlay.querySelectorAll<HTMLButtonElement>('[data-city-slug]'),
            );
            if (latestRef.current.city) {
                for (const button of buttons) {
                    button.classList.remove('is-visible');
                    button.tabIndex = -1;
                }
                overlay.setAttribute('aria-hidden', 'true');
                return;
            }
            overlay.removeAttribute('aria-hidden');
            const width = overlay.clientWidth;
            const height = overlay.clientHeight;
            const overlayRect = overlay.getBoundingClientRect();
            const blocking: Array<{
                left: number;
                top: number;
                right: number;
                bottom: number;
            }> = [];
            for (const id of [
                'atlas-topbar',
                'atlas-layers-panel',
                'atlas-inspector',
                'atlas-timeline',
                'atlas-map-tools',
            ]) {
                const rect = rectForId(id);
                if (!rect) continue;
                blocking.push({
                    left: rect.left - overlayRect.left - 5,
                    top: rect.top - overlayRect.top - 5,
                    right: rect.right - overlayRect.left + 5,
                    bottom: rect.bottom - overlayRect.top + 5,
                });
            }
            const placed: Array<{
                left: number;
                top: number;
                right: number;
                bottom: number;
            }> = [];
            const mobile = window.innerWidth < 900;
            const fontPx = mobile ? 10 : 10.5;
            const padX = mobile ? 16 : 14;
            const labelHeight = mobile ? 22 : 21;

            for (const button of buttons) {
                const slug = button.dataset.citySlug ?? '';
                const name = button.dataset.cityName ?? button.textContent ?? '';
                const cityName = cityNameFromSlug(slug);
                if (!cityName) {
                    button.classList.remove('is-visible');
                    button.tabIndex = -1;
                    continue;
                }
                const point = map.project(CITY_CONFIG[cityName].center);
                if (
                    point.x < -90 ||
                    point.x > width + 90 ||
                    point.y < -60 ||
                    point.y > height + 60
                ) {
                    button.classList.remove('is-visible');
                    button.tabIndex = -1;
                    continue;
                }
                const labelWidth = name.length * fontPx * 0.64 + padX + 4;
                const rect = {
                    left: point.x - labelWidth / 2,
                    top: point.y - labelHeight / 2,
                    right: point.x + labelWidth / 2,
                    bottom: point.y + labelHeight / 2,
                };
                let hidden =
                    rect.left < 4 ||
                    rect.right > width - 4 ||
                    rect.top < 4 ||
                    rect.bottom > height - 4;
                if (!hidden) {
                    for (const blocker of blocking) {
                        if (positionsOverlap(rect, blocker, 2)) {
                            hidden = true;
                            break;
                        }
                    }
                }
                if (!hidden) {
                    for (const other of placed) {
                        if (positionsOverlap(rect, other, 4)) {
                            hidden = true;
                            break;
                        }
                    }
                }
                if (hidden) {
                    button.classList.remove('is-visible');
                    button.tabIndex = -1;
                } else {
                    button.classList.add('is-visible');
                    button.style.left = `${point.x.toFixed(1)}px`;
                    button.style.top = `${point.y.toFixed(1)}px`;
                    button.tabIndex = 0;
                    placed.push(rect);
                }
            }
        };
        const schedule = () => {
            if (frame) return;
            frame = requestAnimationFrame(update);
        };

        map.on('move', schedule);
        map.on('zoom', schedule);
        map.on('resize', schedule);
        window.addEventListener('resize', schedule);
        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(schedule);
            observer.observe(overlay);
            for (const id of [
                'atlas-topbar',
                'atlas-layers-panel',
                'atlas-inspector',
                'atlas-timeline',
                'atlas-map-tools',
            ]) {
                const el = document.getElementById(id);
                if (el) observer.observe(el);
            }
        }
        schedule();

        return () => {
            if (frame) cancelAnimationFrame(frame);
            map.off('move', schedule);
            map.off('zoom', schedule);
            map.off('resize', schedule);
            window.removeEventListener('resize', schedule);
            observer?.disconnect();
        };
    }, [overview, city, mapReady]);

    return (
        <div
            className={`atlas-map-root ${className}`}
            role="region"
            aria-label="Interactive pilot heat map"
        >
            <div ref={mapContainerRef} className="atlas-map-canvas" />
            <div
                ref={labelsRef}
                className="atlas-city-labels"
                role="group"
                aria-label="Pilot cities and municipalities"
            >
                {overview
                    ? CITY_LABEL_PRIORITY.map((name) => {
                          const stat = overview.cities.find(
                              (item) => item.name === name,
                          );
                          if (!stat) return null;
                          return (
                              <button
                                  key={stat.slug}
                                  type="button"
                                  className="atlas-city-label"
                                  data-city-slug={stat.slug}
                                  data-city-name={name}
                                  tabIndex={-1}
                                  onClick={() =>
                                      latestRef.current.onSelectCity(stat.slug)
                                  }
                              >
                                  {name}
                              </button>
                          );
                      })
                    : null}
            </div>
            <div ref={tipRef} className="atlas-map-tip" role="tooltip" />
        </div>
    );
}
