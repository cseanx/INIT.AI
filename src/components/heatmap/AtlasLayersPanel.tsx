import type { ReactNode } from 'react';
import type { CityName } from '../../contexts/CityContext';
import type { HotspotSnapshot } from '../../types';
import type { AtlasLayer, NcrOverview } from '../../services/ncrAtlas';
import LstDatePicker from '../map/LstDatePicker';
import {
    LST_CADENCE_LABEL,
    LST_MODE_LABEL,
    LST_SOURCE_IDS,
    formatLstDate,
    formatLstPeriod,
    getLstSource,
    lstDaysAgo,
    shiftLstDate,
    type LstCadence,
    type LstMode,
    type LstSourceId,
} from '../map/gibsLst';
import { LST_SCALE_TICKS, lstScaleGradientCSS } from '../map/lstScale';
import {
    ATLAS_SEVERITY_COLOR,
    atlasGradientCss,
    atlasThresholds,
    formatAtlasInt,
    formatAtlasNumber,
    formatAtlasPct,
    formatAtlasPeriod,
} from '../../utils/atlas';

interface AtlasLayersPanelProps {
    overview: NcrOverview;
    city: CityName | null;
    snapshot: HotspotSnapshot | null;
    layer: AtlasLayer;
    onLayerChange: (layer: AtlasLayer) => void;
    collapsed: boolean;
    onToggleCollapsed: () => void;
    bordersVisible: boolean;
    onToggleBorders: () => void;
    lstSourceId: LstSourceId;
    lstDate: string;
    lstCadence: LstCadence;
    lstMode: LstMode;
    lstResolving: boolean;
    dateMin: string;
    dateMax: string;
    onSourceChange: (sourceId: LstSourceId) => void;
    onDateChange: (date: string) => void;
    onCadenceChange: (cadence: LstCadence) => void;
    onModeChange: (mode: LstMode) => void;
}

const LAYER_OPTIONS: Array<{
    id: AtlasLayer;
    label: string;
    icon: string;
}> = [
    {
        id: 'surface',
        label: 'Surface heat',
        icon: 'fa-temperature-half',
    },
    {
        id: 'lst-pass',
        label: 'MODIS LST pass',
        icon: 'fa-satellite',
    },
    {
        id: 'hotspots',
        label: 'Hotspots',
        icon: 'fa-fire-flame-curved',
    },
    {
        id: 'canopy',
        label: 'Canopy (2021 ref)',
        icon: 'fa-tree',
    },
];

function LegendRows({
    rows,
}: {
    rows: Array<{ color: string; label: string; value?: string }>;
}) {
    return (
        <div className="atlas-legend-list">
            {rows.map((row) => (
                <div className="atlas-legend-item" key={row.label}>
                    <i
                        style={{ background: row.color }}
                        aria-hidden="true"
                    ></i>
                    <span>{row.label}</span>
                    {row.value ? <b>{row.value}</b> : null}
                </div>
            ))}
        </div>
    );
}

/** Collapsible layer, LST-pass, and legend rail floating at map left. */
export default function AtlasLayersPanel({
    overview,
    city,
    snapshot,
    layer,
    onLayerChange,
    collapsed,
    onToggleCollapsed,
    bordersVisible,
    onToggleBorders,
    lstSourceId,
    lstDate,
    lstCadence,
    lstMode,
    lstResolving,
    dateMin,
    dateMax,
    onSourceChange,
    onDateChange,
    onCadenceChange,
    onModeChange,
}: AtlasLayersPanelProps) {
    const cityStat = city
        ? overview.cities.find((item) => item.name === city) ?? null
        : null;
    const citySummary = snapshot?.summary ?? cityStat?.summary ?? null;
    const hotspotCount = city
        ? citySummary?.hotspot_count ?? 0
        : overview.totals.totalHotspots;
    const lstSource = getLstSource(lstSourceId);
    const cadenceLabel = LST_CADENCE_LABEL[lstCadence].toLowerCase();
    const ageDays = lstDaysAgo(
        lstCadence === 'weekly' ? shiftLstDate(lstDate, 7) : lstDate,
    );
    const ageLabel =
        ageDays === 0 ? 'today' : ageDays === 1 ? '1 d ago' : `${ageDays} d ago`;
    const dateLabel =
        lstCadence === 'weekly' ? formatLstPeriod(lstDate) : formatLstDate(lstDate);

    const layerSubtitles: Record<AtlasLayer, string> = {
        surface: city ? 'City snapshot & hotspots' : 'Absolute city averages',
        'lst-pass': 'NASA GIBS raster · 10–40 °C',
        hotspots: city ? `Severity within ${city}` : 'City-relative severity',
        canopy: 'Absolute canopy averages',
    };

    const layerCaptions: Record<AtlasLayer, string> = {
        surface: 'MODIS 8-day p90 · 1 km',
        'lst-pass': 'NASA GIBS · daily or 8-day',
        hotspots: city
            ? `${formatAtlasInt(hotspotCount)} in ${city}`
            : `${formatAtlasInt(overview.totals.totalHotspots)} across pilot LGUs`,
        canopy: 'WorldCover 2021 reference',
    };

    const periodLabel = city
        ? formatAtlasPeriod(
              snapshot?.meta.period_start ?? cityStat?.periodStart,
              snapshot?.meta.period_end ?? cityStat?.periodEnd,
          )
        : formatAtlasPeriod(overview.period.start, overview.period.end);

    const thresholds = atlasThresholds(
        snapshot?.meta.thresholds ??
            snapshot?.summary.thresholds ??
            cityStat?.summary.thresholds,
    );

    let legend: ReactNode;
    if (layer === 'surface' && !city) {
        const [min, max] = overview.domains.lst;
        const mid = (min + max) / 2;
        legend = (
            <>
                <div className="atlas-legend-head">
                    <span>Mean p90 · city avg</span>
                    <span>
                        {min.toFixed(1)}–{max.toFixed(1)} °C
                    </span>
                </div>
                <div
                    className="atlas-legend-bar"
                    style={{ background: atlasGradientCss('lst') }}
                ></div>
                <div className="atlas-legend-scale">
                    <span>{min.toFixed(1)}</span>
                    <span>{mid.toFixed(1)}</span>
                    <span>{max.toFixed(1)}</span>
                </div>
                <p className="atlas-legend-note">
                    Absolute °C. Not a shared severity scale.
                </p>
            </>
        );
    } else if (layer === 'surface') {
        legend = (
            <>
                <div className="atlas-legend-head">
                    <span>Hotspot severity</span>
                    <span>p90 °C</span>
                </div>
                <LegendRows
                    rows={[
                        {
                            color: ATLAS_SEVERITY_COLOR.critical,
                            label: 'Critical',
                            value:
                                thresholds.critical != null
                                    ? `≥ ${thresholds.critical.toFixed(1)}`
                                    : undefined,
                        },
                        {
                            color: ATLAS_SEVERITY_COLOR.high,
                            label: 'High',
                            value:
                                thresholds.high != null
                                    ? `≥ ${thresholds.high.toFixed(1)}`
                                    : undefined,
                        },
                        {
                            color: ATLAS_SEVERITY_COLOR.moderate,
                            label: 'Moderate',
                            value:
                                thresholds.moderate != null
                                    ? `≥ ${thresholds.moderate.toFixed(1)}`
                                    : undefined,
                        },
                        {
                            color: ATLAS_SEVERITY_COLOR.low,
                            label: 'Below threshold',
                            value:
                                thresholds.moderate != null
                                    ? `< ${thresholds.moderate.toFixed(1)}`
                                    : undefined,
                        },
                    ]}
                />
                <p className="atlas-legend-note">
                    Relative to {city}&apos;s own p90 distribution, not pilot-wide.
                </p>
            </>
        );
    } else if (layer === 'lst-pass') {
        const publicationLag =
            lstCadence === 'weekly'
                ? 'The standard 8-day composite publishes about two weeks behind.'
                : 'The standard daily product publishes about 3–4 days behind.';
        legend = (
            <>
                <div className="atlas-legend-head">
                    <span>LST ≈ °C</span>
                    <span>
                        {lstSource.shortLabel} · {LST_MODE_LABEL[lstMode]}
                    </span>
                </div>
                <div
                    className="atlas-legend-bar"
                    style={{ background: lstScaleGradientCSS() }}
                    title={`${lstSource.label} ${LST_MODE_LABEL[lstMode]} pass · ${dateLabel} · ${cadenceLabel} · ${ageLabel}. ${lstSource.algorithm}. ${publicationLag} Exact per-pixel time is not carried by this colorized layer.`}
                ></div>
                <div className="atlas-legend-scale">
                    {LST_SCALE_TICKS.map((tick, index) => (
                        <span key={tick}>
                            {tick}
                            {index === LST_SCALE_TICKS.length - 1 ? '+' : ''}°
                        </span>
                    ))}
                </div>
                <p className="atlas-legend-note">
                    1 km GIBS raster · {cadenceLabel} · {ageLabel}. Surface
                    temperature, not air temperature.
                </p>
            </>
        );
    } else if (layer === 'hotspots') {
        const counts = city
            ? citySummary?.severity_counts
            : overview.totals.severityCounts;
        legend = (
            <>
                <div className="atlas-legend-head">
                    <span>
                        {city ? `Hotspots in ${city}` : 'Hotspots · city-relative'}
                    </span>
                    <span>{formatAtlasInt(hotspotCount)}</span>
                </div>
                <LegendRows
                    rows={[
                        {
                            color: ATLAS_SEVERITY_COLOR.critical,
                            label: 'Critical',
                            value: formatAtlasInt(counts?.critical ?? 0),
                        },
                        {
                            color: ATLAS_SEVERITY_COLOR.high,
                            label: 'High',
                            value: formatAtlasInt(counts?.high ?? 0),
                        },
                        {
                            color: ATLAS_SEVERITY_COLOR.moderate,
                            label: 'Moderate',
                            value: formatAtlasInt(counts?.moderate ?? 0),
                        },
                    ]}
                />
                <p className="atlas-legend-note">
                    Dots are hotspot barangays; each city applies its own p90
                    thresholds.
                </p>
            </>
        );
    } else if (!city) {
        const [min, max] = overview.domains.canopy;
        const mid = (min + max) / 2;
        legend = (
            <>
                <div className="atlas-legend-head">
                    <span>Mean canopy 2021 ref · city avg</span>
                    <span>
                        {formatAtlasNumber(min)}–{formatAtlasNumber(max)}%
                    </span>
                </div>
                <div
                    className="atlas-legend-bar"
                    style={{ background: atlasGradientCss('canopy') }}
                ></div>
                <div className="atlas-legend-scale">
                    <span>{formatAtlasNumber(min)}</span>
                    <span>{formatAtlasNumber(mid)}</span>
                    <span>{formatAtlasNumber(max)}</span>
                </div>
                <p className="atlas-legend-note">
                    Absolute land cover · ESA WorldCover 2021.
                </p>
            </>
        );
    } else {
        const [min, max] = overview.domains.canopy;
        const mid = (min + max) / 2;
        legend = (
            <>
                <div className="atlas-legend-head">
                    <span>Mean tree canopy · 2021 ref</span>
                    <span>
                        {formatAtlasPct(citySummary?.canopy_mean_pct ?? null)}
                    </span>
                </div>
                <div
                    className="atlas-legend-bar"
                    style={{ background: atlasGradientCss('canopy') }}
                ></div>
                <div className="atlas-legend-scale">
                    <span>{formatAtlasNumber(min)}</span>
                    <span>{formatAtlasNumber(mid)}</span>
                    <span>{formatAtlasNumber(max)}</span>
                </div>
                <p className="atlas-legend-note">
                    {city} value is absolute, shown on the pilot domain.
                </p>
            </>
        );
    }

    return (
        <aside
            id="atlas-layers-panel"
            className={`atlas-layers-panel atlas-glass bento-card bento-card--border-glow${collapsed ? ' is-collapsed' : ''}`}
            aria-label="Map layers"
        >
            <div className="atlas-layers-scroll">
            <div className="atlas-panel-head">
                <div>
                    <strong>Layers</strong>
                    <p>{layerSubtitles[layer]}</p>
                </div>
                <button
                    type="button"
                    className="atlas-collapse-btn"
                    aria-expanded={!collapsed}
                    aria-controls="atlas-layer-body"
                    aria-label={
                        collapsed ? 'Expand layers panel' : 'Collapse layers panel'
                    }
                    onClick={onToggleCollapsed}
                >
                    <i
                        className={`fa-solid fa-chevron-up${collapsed ? ' is-reversed' : ''}`}
                        aria-hidden="true"
                    ></i>
                </button>
            </div>

            <div id="atlas-layer-body" className="atlas-layer-body">
                <div className="atlas-layer-list" role="group" aria-label="Map layer">
                    {LAYER_OPTIONS.map((option) => {
                        const active = option.id === layer;
                        return (
                            <button
                                key={option.id}
                                type="button"
                                data-layer={option.id}
                                aria-pressed={active}
                                className={`atlas-layer-btn${active ? ' is-active' : ''}`}
                                title={
                                    option.id === 'surface'
                                        ? 'Snapshot-derived 8-day p90 land surface temperature, 1 km MODIS Aqua pixels. City averages in overview; hotspots and city summary when a city is open.'
                                        : option.id === 'lst-pass'
                                          ? 'NASA GIBS land-surface temperature raster, 1 km. Daily or 8-day, day or night pass, on the INIT.AI 10–40 °C scale.'
                                          : option.id === 'hotspots'
                                            ? 'Hotspot barangays from the 8-day snapshot. Severity uses each LGU’s own p90 quantiles, not one shared threshold.'
                                            : 'Absolute ESA WorldCover 2021 tree-cover fraction, averaged per city.'
                                }
                                onClick={() => onLayerChange(option.id)}
                            >
                                <span className="atlas-layer-icon">
                                    <i
                                        className={`fa-solid ${option.icon}`}
                                        aria-hidden="true"
                                    ></i>
                                </span>
                                <span className="atlas-layer-copy">
                                    <strong>{option.label}</strong>
                                    <small>{layerCaptions[option.id]}</small>
                                </span>
                                <span
                                    className="atlas-layer-state"
                                    aria-hidden="true"
                                ></span>
                            </button>
                        );
                    })}
                </div>

                {city ? (
                    <div className="atlas-overlay-row">
                        <span className="atlas-layer-icon">
                            <i
                                className="fa-solid fa-draw-polygon"
                                aria-hidden="true"
                            ></i>
                        </span>
                        <span className="atlas-layer-copy">
                            <strong>Barangay borders</strong>
                            <small>
                                {bordersVisible
                                    ? 'Click a boundary to inspect'
                                    : 'Hidden'}
                            </small>
                        </span>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={bordersVisible}
                            aria-label="Barangay borders"
                            title={
                                bordersVisible
                                    ? 'Hide barangay borders and disable boundary clicks'
                                    : 'Show barangay borders and make them clickable'
                            }
                            className={`atlas-switch${bordersVisible ? ' is-on' : ''}`}
                            onClick={onToggleBorders}
                        >
                            <span aria-hidden="true"></span>
                        </button>
                    </div>
                ) : null}

                {layer === 'lst-pass' ? (
                    <div className="atlas-pass-controls">
                        <div className="atlas-pass-head">
                            <span>NASA GIBS LST pass</span>
                            <span title="Publication lag is typical, not guaranteed">
                                {lstResolving
                                    ? 'GIBS · finding pass…'
                                    : `GIBS · ${ageLabel}`}
                            </span>
                        </div>
                        <div className="atlas-select-wrap">
                            <i
                                className="fa-solid fa-satellite"
                                aria-hidden="true"
                            ></i>
                            <select
                                aria-label="LST satellite source"
                                value={lstSourceId}
                                title={`${lstSource.label}: ${lstSource.algorithm} LST, ${lstSource.resolution}. Day pass ${lstSource.overpass.day}, night pass ${lstSource.overpass.night}. ${lstSource.description}`}
                                onChange={(event) =>
                                    onSourceChange(
                                        event.target.value as LstSourceId,
                                    )
                                }
                                className="atlas-select"
                            >
                                {LST_SOURCE_IDS.map((id) => (
                                    <option key={id} value={id}>
                                        {getLstSource(id).label}
                                    </option>
                                ))}
                            </select>
                            <i
                                className="fa-solid fa-chevron-down"
                                aria-hidden="true"
                            ></i>
                        </div>
                        <div className="atlas-date-control">
                            <LstDatePicker
                                value={lstDate}
                                minDate={dateMin}
                                maxDate={dateMax}
                                cadence={lstCadence}
                                onChange={onDateChange}
                            />
                        </div>
                        <div className="atlas-pass-split">
                            <div
                                className="atlas-segment"
                                role="group"
                                aria-label="LST cadence"
                            >
                                {(['daily', 'weekly'] as LstCadence[]).map(
                                    (cadence) => (
                                        <button
                                            key={cadence}
                                            type="button"
                                            aria-pressed={lstCadence === cadence}
                                            className={
                                                lstCadence === cadence
                                                    ? 'is-active'
                                                    : ''
                                            }
                                            title={`Switch to ${LST_CADENCE_LABEL[cadence]} LST`}
                                            onClick={() =>
                                                onCadenceChange(cadence)
                                            }
                                        >
                                            {LST_CADENCE_LABEL[cadence]}
                                        </button>
                                    ),
                                )}
                            </div>
                            <div
                                className="atlas-segment"
                                role="group"
                                aria-label="LST pass"
                            >
                                {(['day', 'night'] as LstMode[]).map((mode) => (
                                    <button
                                        key={mode}
                                        type="button"
                                        aria-pressed={lstMode === mode}
                                        className={
                                            lstMode === mode ? 'is-active' : ''
                                        }
                                        title={`${LST_MODE_LABEL[mode]} pass · nominal ${lstSource.shortLabel} overpass ${lstSource.overpass[mode]}. Exact per-pixel time is not included.`}
                                        onClick={() => onModeChange(mode)}
                                    >
                                        <i
                                            className={`fa-solid ${
                                                mode === 'day'
                                                    ? 'fa-sun'
                                                    : 'fa-moon'
                                            }`}
                                            aria-hidden="true"
                                        ></i>
                                        {LST_MODE_LABEL[mode]}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <p className="atlas-pass-note">
                            {lstSource.algorithm} · {lstSource.resolution} · UTC
                            dates · not hourly
                        </p>
                    </div>
                ) : null}

                <div className="atlas-legend-block">{legend}</div>

                <div className="atlas-panel-foot">
                    <span className="atlas-status-dot" aria-hidden="true"></span>
                    <span>
                        {city
                            ? `${city} snapshot · ${periodLabel}`
                            : `${overview.cities.length} snapshots · ${periodLabel}`}
                    </span>
                </div>
            </div>
            </div>
        </aside>
    );
}
