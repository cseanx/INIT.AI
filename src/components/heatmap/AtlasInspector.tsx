import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import type { CityName } from '../../contexts/CityContext';
import type { Barangay, HotspotSnapshot, SnapshotBarangay } from '../../types';
import type { NcrOverview } from '../../services/ncrAtlas';
import {
    ATLAS_SEVERITY_COLOR,
    ATLAS_SEVERITY_LABEL,
    ATLAS_SEVERITY_SHORT,
    atlasSeverityKey,
    atlasThresholds,
    formatAtlasInt,
    formatAtlasNumber,
    formatAtlasPeriod,
    type AtlasSeverityKey,
} from '../../utils/atlas';
import { formatPopulation } from '../../utils/decisionData';

interface AtlasInspectorProps {
    overview: NcrOverview;
    city: CityName | null;
    snapshot: HotspotSnapshot | null;
    selectedPsgc: string | null;
    loading: boolean;
    error: Error | null;
    onOpenCity: (slug: string) => void;
    onOpenBarangay: (slug: string, psgc: string) => void;
    onOverview: () => void;
    onCopyLink: () => void;
}

function MetricCell({
    label,
    value,
    wide = false,
}: {
    label: string;
    value: ReactNode;
    wide?: boolean;
}) {
    return (
        <div className={`atlas-metric-cell${wide ? ' is-wide' : ''}`}>
            <span>{label}</span>
            <strong>{value}</strong>
        </div>
    );
}

function SeverityBadge({ severityKey }: { severityKey: AtlasSeverityKey }) {
    const tone =
        severityKey === 'critical' ||
        severityKey === 'high' ||
        severityKey === 'moderate'
            ? ` ${severityKey}`
            : '';
    return (
        <span className={`atlas-badge${tone}`}>
            <span className="atlas-badge-dot" aria-hidden="true"></span>
            {ATLAS_SEVERITY_SHORT[severityKey]}
        </span>
    );
}

function endSentence(text: string): string {
    const trimmed = text.trim();
    if (!trimmed) return '';
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function psgcForHotspot(
    hotspot: { name: string; psgc?: string },
    snapshot: HotspotSnapshot,
): string {
    if (hotspot.psgc) return String(hotspot.psgc);
    return String(
        snapshot.barangays.find((row) => row.name === hotspot.name)?.psgc ?? '',
    );
}

interface OtherHotspot {
    psgc: string;
    name: string;
    p90: number;
    severityKey: AtlasSeverityKey;
    driver: string;
    priority: boolean;
}

function otherHotspots(
    snapshot: HotspotSnapshot,
    excludePsgc: string | null,
): OtherHotspot[] {
    const rows: OtherHotspot[] = [];
    for (const row of snapshot.items as Array<Barangay & { psgc?: string }>) {
        const psgc = psgcForHotspot(row, snapshot);
        // p90_lst is optional on the shared Barangay type; the NCR snapshot
        // payload includes it, and older rows fall back to temp below.
        const p90 = (row as Barangay & { p90_lst?: number | null }).p90_lst;
        if (row.temp == null || !psgc || psgc === (excludePsgc ?? '')) continue;
        rows.push({
            psgc,
            name: row.name,
            p90: p90 ?? row.temp,
            severityKey: atlasSeverityKey(p90 ?? row.temp, row.severity),
            driver: row.driver,
            priority: Boolean(row.priority),
        });
    }
    return rows.sort(
        (a, b) =>
            b.p90 - a.p90 ||
            Number(b.priority ? 1 : 0) - Number(a.priority ? 1 : 0) ||
            a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
}

function Actions({
    onCopyLink,
    secondary,
    tertiary,
}: {
    onCopyLink: () => void;
    secondary?: { label: string; onClick: () => void; icon: string };
    tertiary?: boolean;
}) {
    return (
        <div className="atlas-insp-actions">
            <button
                type="button"
                className="atlas-btn-ghost"
                onClick={onCopyLink}
            >
                <i className="fa-solid fa-copy" aria-hidden="true"></i>
                Copy view link
            </button>
            {secondary ? (
                <button
                    type="button"
                    className="atlas-btn-ghost"
                    onClick={secondary.onClick}
                >
                    <i
                        className={`fa-solid ${secondary.icon}`}
                        aria-hidden="true"
                    ></i>
                    {secondary.label}
                </button>
            ) : null}
            {tertiary ? (
                <>
                    <Link to="/reports/new" className="atlas-btn-ghost">
                        <i
                            className="fa-solid fa-file-lines"
                            aria-hidden="true"
                        ></i>
                        Generate report
                    </Link>
                    <Link to="/mitigation" className="atlas-btn-ghost">
                        <i className="fa-solid fa-bullseye" aria-hidden="true"></i>
                        Mitigation plan
                    </Link>
                </>
            ) : null}
        </div>
    );
}

function OverviewInspector({
    overview,
    onOpenCity,
    onCopyLink,
}: {
    overview: NcrOverview;
    onOpenCity: (slug: string) => void;
    onCopyLink: () => void;
}) {
    const stats = overview.totals;
    const period = overview.periodsUniform
        ? formatAtlasPeriod(overview.period.start, overview.period.end)
        : 'Multiple snapshot windows';
    const warmest = [...overview.cities].sort(
        (a, b) =>
            b.summary.mean_p90_c - a.summary.mean_p90_c ||
            b.summary.hotspot_count - a.summary.hotspot_count ||
            a.name.localeCompare(b.name),
    );
    const gaps = stats.gaps.slice(0, 4);
    const gapCount = stats.gaps.length;
    const exposureTotals = overview.cities.reduce(
        (totals, item) => {
            const exposure = item.summary.exposure;
            if (!exposure) return totals;
            return {
                population: totals.population + exposure.population_total,
                exposed: totals.exposed + exposure.exposed_population,
            };
        },
        { population: 0, exposed: 0 },
    );
    const gapText = gaps
        .map((gap) => `${gap.name} ${formatAtlasInt(gap.noData)} of ${formatAtlasInt(gap.total)}`)
        .join(' · ');

    return (
        <>
            <div className="atlas-insp-eyebrow">
                <i aria-hidden="true"></i>
                Regional overview
            </div>
            <div className="atlas-insp-top">
                <h2>Pilot coverage</h2>
                <span className="atlas-badge">
                    <span className="atlas-badge-dot" aria-hidden="true"></span>
                    {overview.cities.length} LGUs
                </span>
            </div>
            <p className="atlas-insp-sub">
                {period} · one snapshot per LGU · 8-day composite
            </p>

            <div className="atlas-metric-grid">
                <MetricCell
                    label="Hotspots"
                    value={formatAtlasInt(stats.totalHotspots)}
                />
                <MetricCell
                    label="Barangays"
                    value={formatAtlasInt(stats.totalBarangays)}
                />
                <MetricCell
                    label="With readings"
                    value={
                        <>
                            {formatAtlasInt(stats.totalWithData)}
                            <small>/{formatAtlasInt(stats.totalBarangays)}</small>
                        </>
                    }
                />
                <MetricCell
                    label="LGU avg p90"
                    value={
                        <>
                            {stats.avgP90.toFixed(1)}
                            <small>°C</small>
                        </>
                    }
                />
                <MetricCell
                    label="Mean canopy 2021 ref"
                    value={
                        <>
                            {formatAtlasNumber(stats.avgCanopy)}
                            <small>%</small>
                        </>
                    }
                />
                <MetricCell
                    label="Built-up"
                    value={
                        <>
                            {formatAtlasNumber(stats.avgBuilt)}
                            <small>%</small>
                        </>
                    }
                />
                {exposureTotals.population > 0 ? (
                    <MetricCell
                        wide
                        label="Residents in hotspot barangays"
                        value={
                            <>
                                {formatPopulation(exposureTotals.exposed)}
                                <small>
                                    {' '}
                                    of {formatPopulation(exposureTotals.population)} ·
                                    WorldPop 2020 estimate
                                </small>
                            </>
                        }
                    />
                ) : null}
            </div>

            <p className="atlas-insp-note">
                <strong>Reading the map.</strong> LGU fills use absolute mean
                p90 surface temperature. Severity classes are relative to each
                LGU&apos;s own barangay distribution, not one pilot-wide
                ranking.
            </p>

            <section className="atlas-insp-section">
                <div className="atlas-insp-section-head">
                    <h3>Warmest LGU averages</h3>
                    <span>Open LGU</span>
                </div>
                <div className="atlas-insp-list">
                    {warmest.slice(0, 5).map((stat, index) => (
                        <button
                            key={stat.slug}
                            type="button"
                            className="atlas-rank-row"
                            onClick={() => onOpenCity(stat.slug)}
                        >
                            <span className="atlas-rank-num">
                                {String(index + 1).padStart(2, '0')}
                            </span>
                            <span className="atlas-rank-copy">
                                <strong>{stat.name}</strong>
                                <small>
                                    {formatAtlasInt(stat.summary.hotspot_count)}{' '}
                                    hotspots ·{' '}
                                    {formatAtlasInt(stat.summary.with_data_count)}{' '}
                                    of{' '}
                                    {formatAtlasInt(stat.summary.barangay_count)}{' '}
                                    barangays read
                                </small>
                            </span>
                            <span className="atlas-rank-val">
                                {stat.summary.mean_p90_c.toFixed(1)}°
                                <small>mean p90</small>
                            </span>
                        </button>
                    ))}
                </div>
            </section>

            <section className="atlas-insp-section">
                <div className="atlas-insp-section-head">
                    <h3>Coverage gaps</h3>
                    <span>Stay unavailable</span>
                </div>
                <p className="atlas-insp-note-soft is-tight">
                    {gaps.length ? (
                        <>
                            <strong>Largest coverage gaps:</strong> {gapText}
                            {gapCount > gaps.length
                                ? ` · +${gapCount - gaps.length} more LGUs`
                                : ''}
                            . These barangays remain unavailable instead of
                            estimated; cities with sparse coverage should be
                            read with care.
                        </>
                    ) : (
                        `All ${overview.cities.length} LGUs report valid readings for every barangay in this snapshot.`
                    )}
                </p>
            </section>

            <div className="atlas-insp-foot">
                <span>MODIS Aqua MYD11A2 · 8-day LST</span>
                <span>ESA WorldCover 2021 · 1 km pixels</span>
            </div>
            <Actions onCopyLink={onCopyLink} />
        </>
    );
}

function CityInspector({
    overview,
    city,
    snapshot,
    onOpenBarangay,
    onOverview,
    onCopyLink,
}: {
    overview: NcrOverview;
    city: CityName;
    snapshot: HotspotSnapshot;
    onOpenBarangay: (slug: string, psgc: string) => void;
    onOverview: () => void;
    onCopyLink: () => void;
}) {
    const cityStat = overview.cities.find((item) => item.name === city);
    const slug = cityStat?.slug ?? '';
    const summary = snapshot.summary;
    const period = formatAtlasPeriod(
        snapshot.meta.period_start,
        snapshot.meta.period_end,
    );
    const counts = summary.severity_counts;
    const withData = summary.with_data_count;
    const total = summary.barangay_count;
    const noData = Math.max(0, total - withData);
    const sparse = total > 0 && withData / total < 0.5;
    const thresholds = atlasThresholds(
        snapshot.meta.thresholds ?? summary.thresholds,
    );

    const severitySegments: Array<{
        key: string;
        label: string;
        color: string;
        count: number;
    }> = [
        {
            key: 'critical',
            label: 'Critical',
            color: ATLAS_SEVERITY_COLOR.critical,
            count: counts.critical,
        },
        {
            key: 'high',
            label: 'High',
            color: ATLAS_SEVERITY_COLOR.high,
            count: counts.high,
        },
        {
            key: 'moderate',
            label: 'Moderate',
            color: ATLAS_SEVERITY_COLOR.moderate,
            count: counts.moderate,
        },
        { key: 'low', label: 'Low', color: '#7f8796', count: counts.low },
    ];
    const severityTotal = Math.max(
        1,
        severitySegments.reduce((sum, item) => sum + item.count, 0),
    );
    const severityAria = severitySegments
        .map((item) => `${item.label} ${formatAtlasInt(item.count)}`)
        .join(', ');

    const ranked = [...snapshot.items]
        .filter((row) => row.p90_lst != null && row.p90_lst !== undefined)
        .sort(
            (a, b) =>
                Number(b.p90_lst ?? 0) - Number(a.p90_lst ?? 0) ||
                Number(b.priority ? 1 : 0) - Number(a.priority ? 1 : 0) ||
                a.name.localeCompare(b.name, undefined, { numeric: true }),
        )
        .slice(0, 6);

    const hash = snapshot.meta.snapshot_hash ?? cityStat?.snapshotHash ?? '';
    const thresholdText =
        thresholds.critical != null
            ? ` Here, critical means p90 ≥ ${thresholds.critical.toFixed(1)} °C within ${city}'s own barangay distribution.`
            : '';

    return (
        <>
            <div className="atlas-insp-eyebrow">
                <i aria-hidden="true"></i>
                City snapshot
            </div>
            <div className="atlas-insp-top">
                <h2>{city}</h2>
            </div>
            <p className="atlas-insp-sub">
                {period} · 8-day composite · {formatAtlasInt(total)} barangays
            </p>

            <div className="atlas-metric-grid">
                <MetricCell
                    label="Mean p90 surface"
                    value={
                        <>
                            {summary.mean_p90_c.toFixed(1)}
                            <small>°C</small>
                        </>
                    }
                />
                <MetricCell
                    label="Hotspots"
                    value={formatAtlasInt(summary.hotspot_count)}
                />
                <MetricCell
                    label="Tree canopy 2021"
                    value={
                        <>
                            {formatAtlasNumber(summary.canopy_mean_pct)}
                            <small>%</small>
                        </>
                    }
                />
                <MetricCell
                    label="Built-up"
                    value={
                        <>
                            {formatAtlasNumber(summary.built_mean_pct)}
                            <small>%</small>
                        </>
                    }
                />
                <MetricCell
                    label={`Canopy proxy ${summary.canopy_series?.latest_year ?? 2026}`}
                    value={
                        summary.canopy_series?.latest_mean_pct != null ? (
                            <>
                                {formatAtlasNumber(summary.canopy_series.latest_mean_pct)}
                                <small>%</small>
                            </>
                        ) : (
                            '—'
                        )
                    }
                />
                <MetricCell
                    label="Residents exposed"
                    value={
                        summary.exposure ? (
                            <>
                                {formatPopulation(summary.exposure.exposed_population, {
                                    compact: true,
                                })}{' '}
                                <small>
                                    of{' '}
                                    {formatPopulation(summary.exposure.population_total, {
                                        compact: true,
                                    })}
                                </small>
                            </>
                        ) : (
                            '—'
                        )
                    }
                />
                <MetricCell
                    wide
                    label="Valid readings"
                    value={
                        <>
                            {formatAtlasInt(withData)}
                            <small>of {formatAtlasInt(total)} barangays</small>
                        </>
                    }
                />
            </div>

            <p className="atlas-insp-note">
                {sparse ? (
                    <>
                        <strong>Limited coverage.</strong>{' '}
                        {formatAtlasInt(withData)} of {formatAtlasInt(total)}{' '}
                        barangays have valid readings;{' '}
                        {formatAtlasInt(noData)} remain unavailable, so city
                        averages reflect only those with data.
                    </>
                ) : (
                    <>
                        <strong>Coverage.</strong> {formatAtlasInt(withData)} of{' '}
                        {formatAtlasInt(total)} barangays have valid readings
                        {noData > 0
                            ? `; ${formatAtlasInt(noData)} remain unavailable.`
                            : '.'}
                    </>
                )}
            </p>
            {summary.exposure || summary.canopy_series ? (
                <p className="atlas-insp-note-soft is-tight">
                    <strong>Exposure &amp; canopy.</strong>{' '}
                    {summary.exposure
                        ? `Residents use the ${summary.exposure.source} grouped by barangay severity (area-based, not a health-risk estimate).`
                        : ''}{' '}
                    {summary.canopy_series?.latest_mean_pct != null
                        ? `Tree canopy 2021 is the ESA WorldCover reference; the separate Sentinel-2 dry-season proxy (${summary.canopy_series.years[0]}–${summary.canopy_series.latest_year}) reads ${summary.canopy_series.latest_mean_pct.toFixed(1)}% for ${summary.canopy_series.latest_year}. Proxy values are screening estimates.`
                        : 'Annual canopy proxy series is unavailable for this snapshot.'}
                </p>
            ) : null}

            <section className="atlas-insp-section">
                <div className="atlas-insp-section-head">
                    <h3>Severity mix</h3>
                    <span>{formatAtlasInt(summary.with_data_count)} with data</span>
                </div>
                <div className="atlas-sev-mix">
                    <div
                        className="atlas-sev-bar"
                        role="img"
                        aria-label={severityAria}
                    >
                        {severitySegments
                            .filter((item) => item.count > 0)
                            .map((item) => (
                                <span
                                    key={item.key}
                                    style={{
                                        width: `${((item.count / severityTotal) * 100).toFixed(2)}%`,
                                        background: item.color,
                                    }}
                                ></span>
                            ))}
                    </div>
                    <div className="atlas-sev-legend">
                        {severitySegments.map((item) => (
                            <div className="atlas-sev-key" key={item.key}>
                                <i
                                    style={{ background: item.color }}
                                    aria-hidden="true"
                                ></i>
                                <span>{item.label}</span>
                                <b>{formatAtlasInt(item.count)}</b>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section className="atlas-insp-section">
                <div className="atlas-insp-section-head">
                    <h3>Top hotspots</h3>
                    <span>
                        {formatAtlasInt(summary.hotspot_count)} flagged
                    </span>
                </div>
                {ranked.length ? (
                    <div className="atlas-insp-list">
                        {ranked.map((hotspot, index) => {
                            const psgc = psgcForHotspot(hotspot, snapshot);
                            const key = atlasSeverityKey(
                                hotspot.p90_lst ?? hotspot.temp,
                                hotspot.severity,
                            );
                            return (
                                <button
                                    key={psgc || hotspot.name}
                                    type="button"
                                    className="atlas-rank-row"
                                    disabled={!psgc}
                                    onClick={() => {
                                        if (psgc) onOpenBarangay(slug, psgc);
                                    }}
                                >
                                    <span className="atlas-rank-num">
                                        {String(index + 1).padStart(2, '0')}
                                    </span>
                                    <span className="atlas-rank-copy">
                                        <strong>{hotspot.name}</strong>
                                        <small>
                                            {ATLAS_SEVERITY_SHORT[key]} ·{' '}
                                            {hotspot.driver}
                                            {hotspot.population != null
                                                ? ` · ${formatPopulation(hotspot.population, { compact: true })} residents`
                                                : ''}
                                        </small>
                                    </span>
                                    <span className="atlas-rank-val">
                                        {Number(
                                            hotspot.p90_lst ?? hotspot.temp,
                                        ).toFixed(1)}
                                        °<small>p90</small>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <p className="atlas-insp-note-soft is-tight">
                        No hotspots are flagged in this snapshot.
                    </p>
                )}
            </section>

            <p className="atlas-insp-note-soft">
                <strong>Severity is city-relative.</strong>
                {thresholdText} It is not a pilot-wide ranking. Low values sit
                below the hotspot threshold.
            </p>

            <div className="atlas-insp-foot">
                <span>
                    Snapshot{' '}
                    <code title={hash}>{hash ? hash.slice(0, 12) : '—'}</code>
                </span>
                <span>NASA MODIS Aqua · 8-day LST</span>
            </div>
            <Actions
                onCopyLink={onCopyLink}
                secondary={{ label: 'Back to overview', onClick: onOverview, icon: 'fa-arrow-left' }}
                tertiary
            />
        </>
    );
}

function BarangayInspector({
    overview,
    city,
    snapshot,
    barangay,
    onOpenBarangay,
    onBackToCity,
    onCopyLink,
}: {
    overview: NcrOverview;
    city: CityName;
    snapshot: HotspotSnapshot;
    barangay: SnapshotBarangay;
    onOpenBarangay: (slug: string, psgc: string) => void;
    onBackToCity: () => void;
    onCopyLink: () => void;
}) {
    const cityStat = overview.cities.find((item) => item.name === city);
    const slug = cityStat?.slug ?? '';
    const psgc = String(barangay.psgc);
    const severityKey = atlasSeverityKey(barangay.p90_lst, barangay.severity);
    const hasData = severityKey !== 'none';
    const color = ATLAS_SEVERITY_COLOR[severityKey];
    const dotStyle: CSSProperties =
        severityKey === 'none'
            ? { background: '#8b8b96', boxShadow: 'none' }
            : { background: color, boxShadow: `0 0 8px ${color}99` };
    const confidence = barangay.sample_confidence
        ? barangay.sample_confidence.charAt(0).toUpperCase() +
          barangay.sample_confidence.slice(1)
        : 'Unknown';
    const validPixels = barangay.valid_pixels ?? 0;
    const period = formatAtlasPeriod(
        snapshot.meta.period_start,
        snapshot.meta.period_end,
    );
    const recs = snapshot.recommendations.filter(
        (rec) => String(rec.psgc) === psgc,
    );

    let recBody: ReactNode;
    if (recs.length) {
        recBody = (
            <div className="atlas-rec-list">
                {recs.map((rec) => (
                    <div className="atlas-rec-row" key={rec.id}>
                        <strong>{rec.action}</strong>
                        <span>
                            {rec.rationale ? endSentence(rec.rationale) : ''}
                            {rec.note ? (
                                <>
                                    <br />
                                    <b>{endSentence(rec.note)}</b>
                                </>
                            ) : null}
                        </span>
                    </div>
                ))}
            </div>
        );
    } else if (!hasData) {
        recBody = (
            <p className="atlas-insp-note-soft is-tight">
                No action is generated without a valid land surface reading.
            </p>
        );
    } else if (severityKey === 'low') {
        recBody = (
            <p className="atlas-insp-note-soft is-tight">
                Below {city}&apos;s hotspot threshold, so no action is flagged
                in this snapshot.
            </p>
        );
    } else {
        recBody = (
            <p className="atlas-insp-note-soft is-tight">
                No site-specific action is included for this barangay in the
                current snapshot.
            </p>
        );
    }

    const others = otherHotspots(snapshot, psgc).slice(0, 4);
    const hash = snapshot.meta.snapshot_hash ?? cityStat?.snapshotHash ?? '';

    return (
        <>
            <div className="atlas-insp-eyebrow">
                <i style={dotStyle} aria-hidden="true"></i>
                {ATLAS_SEVERITY_LABEL[severityKey]} · {city}
            </div>
            <div className="atlas-insp-top">
                <h2>{barangay.name}</h2>
                <SeverityBadge severityKey={severityKey} />
            </div>
            <p className="atlas-insp-sub">
                {city} · PSGC {psgc} · 1 km pixel summary
            </p>

            <div className="atlas-metric-grid">
                <MetricCell
                    label="p90 surface"
                    value={
                        hasData && barangay.p90_lst != null ? (
                            <>
                                {barangay.p90_lst.toFixed(1)}
                                <small>°C</small>
                            </>
                        ) : (
                            '—'
                        )
                    }
                />
                <MetricCell
                    label="Mean surface"
                    value={
                        hasData && barangay.mean_lst != null ? (
                            <>
                                {barangay.mean_lst.toFixed(1)}
                                <small>°C</small>
                            </>
                        ) : (
                            '—'
                        )
                    }
                />
                <MetricCell
                    label="Tree cover"
                    value={
                        <>
                            {formatAtlasNumber(barangay.tree_cover_pct)}
                            <small>%</small>
                        </>
                    }
                />
                <MetricCell
                    label="Built-up"
                    value={
                        <>
                            {formatAtlasNumber(barangay.built_pct)}
                            <small>%</small>
                        </>
                    }
                />
                <MetricCell
                    label="Residents exposed"
                    value={
                        barangay.population != null ? (
                            formatPopulation(barangay.population)
                        ) : (
                            '—'
                        )
                    }
                />
                <MetricCell
                    label={`Canopy proxy ${snapshot.summary.canopy_series?.latest_year ?? 2026}`}
                    value={
                        barangay.canopy_proxy_latest_pct != null ? (
                            <>
                                {formatAtlasNumber(barangay.canopy_proxy_latest_pct)}
                                <small>%</small>
                            </>
                        ) : (
                            '—'
                        )
                    }
                />
                <MetricCell
                    wide
                    label="Sample confidence"
                    value={
                        <>
                            {confidence}{' '}
                            <small>
                                · {formatAtlasInt(validPixels)} valid{' '}
                                {validPixels === 1 ? 'pixel' : 'pixels'} ·{' '}
                                {formatAtlasNumber(barangay.valid_pixel_pct)}%
                                coverage
                            </small>
                        </>
                    }
                />
            </div>

            <p className="atlas-insp-note">
                {hasData ? (
                    <>
                        <strong>Snapshot reading.</strong>{' '}
                        {endSentence(barangay.driver)}
                    </>
                ) : (
                    <>
                        <strong>No valid reading.</strong> This barangay has no
                        usable 1 km MODIS land surface temperature pixel in the{' '}
                        {period} snapshot. It remains marked unavailable instead
                        of estimated.
                    </>
                )}
            </p>

            <section className="atlas-insp-section">
                <div className="atlas-insp-section-head">
                    <h3>Recommended actions</h3>
                    <span>
                        {recs.length ? 'Site-specific' : 'Snapshot check'}
                    </span>
                </div>
                {recBody}
            </section>

            {others.length ? (
                <section className="atlas-insp-section">
                    <div className="atlas-insp-section-head">
                        <h3>Other hotspots in {city}</h3>
                        <span>Switch</span>
                    </div>
                    <div className="atlas-insp-list">
                        {others.map((hotspot, index) => (
                            <button
                                key={hotspot.psgc}
                                type="button"
                                className="atlas-rank-row"
                                onClick={() =>
                                    onOpenBarangay(slug, hotspot.psgc)
                                }
                            >
                                <span className="atlas-rank-num">
                                    {String(index + 1).padStart(2, '0')}
                                </span>
                                <span className="atlas-rank-copy">
                                    <strong>{hotspot.name}</strong>
                                    <small>
                                        {
                                            ATLAS_SEVERITY_SHORT[
                                                hotspot.severityKey
                                            ]
                                        }{' '}
                                        · {hotspot.driver}
                                    </small>
                                </span>
                                <span className="atlas-rank-val">
                                    {hotspot.p90.toFixed(1)}°
                                    <small>p90</small>
                                </span>
                            </button>
                        ))}
                    </div>
                </section>
            ) : null}

            <p className="atlas-insp-note-soft">
                <strong>Read with care.</strong> 1 km satellite pixels can span
                multiple barangays and measure land surface temperature, not air
                temperature. Tree cover is the ESA WorldCover 2021 reference;
                the canopy proxy is a separate Sentinel-2 dry-season estimate
                calibrated to that reference (screening, not verified loss).
                Population is a WorldPop 2020 100 m estimate, not a census count
                or health-risk estimate.
            </p>

            <div className="atlas-insp-foot">
                <span>
                    Snapshot{' '}
                    <code title={hash}>{hash ? hash.slice(0, 12) : '—'}</code>
                </span>
                <span>NASA MODIS Aqua · 8-day LST</span>
            </div>
            <Actions
                onCopyLink={onCopyLink}
                secondary={{
                    label: `Back to ${city}`,
                    onClick: onBackToCity,
                    icon: 'fa-arrow-left',
                }}
                tertiary
            />
        </>
    );
}

/** Right-hand floating dossier: NCR overview, city snapshot, or barangay. */
export default function AtlasInspector({
    overview,
    city,
    snapshot,
    selectedPsgc,
    loading,
    error,
    onOpenCity,
    onOpenBarangay,
    onOverview,
    onCopyLink,
}: AtlasInspectorProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [canScrollDown, setCanScrollDown] = useState(false);
    const cityStat = city
        ? overview.cities.find((item) => item.name === city)
        : null;
    const slug = cityStat?.slug ?? '';
    const selectedBarangay =
        city && snapshot && selectedPsgc
            ? snapshot.barangays.find(
                  (row) => String(row.psgc) === String(selectedPsgc),
              ) ?? null
            : null;

    const syncScrollFade = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        setCanScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    }, []);

    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = 0;
        syncScrollFade();
        if (!el) return;
        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(syncScrollFade)
                : null;
        observer?.observe(el);
        if (el.firstElementChild instanceof Element) {
            observer?.observe(el.firstElementChild);
        }
        window.addEventListener('resize', syncScrollFade);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', syncScrollFade);
        };
    }, [city, selectedPsgc, snapshot, loading, error, syncScrollFade]);

    let body: ReactNode;
    if (!city) {
        body = (
            <OverviewInspector
                overview={overview}
                onOpenCity={onOpenCity}
                onCopyLink={onCopyLink}
            />
        );
    } else if (loading && !snapshot) {
        body = (
            <>
                <div className="atlas-insp-eyebrow">
                    <i aria-hidden="true"></i>
                    City snapshot
                </div>
                <div className="atlas-insp-top">
                    <h2>{city}</h2>
                </div>
                <div className="atlas-insp-loading" role="status">
                    <span className="atlas-spinner is-small" aria-hidden="true"></span>
                    Loading {city} snapshot…
                </div>
            </>
        );
    } else if (error && !snapshot) {
        body = (
            <>
                <div className="atlas-insp-eyebrow">
                    <i aria-hidden="true"></i>
                    City snapshot
                </div>
                <div className="atlas-insp-top">
                    <h2>{city}</h2>
                </div>
                <div className="atlas-insp-error">
                    <i
                        className="fa-solid fa-triangle-exclamation"
                        aria-hidden="true"
                    ></i>
                    <strong>No snapshot available</strong>
                    <p>
                        Inspector values are unavailable, not estimated. Return
                        to the pilot overview or try again.
                    </p>
                    <button
                        type="button"
                        className="atlas-btn-ghost"
                        onClick={onOverview}
                    >
                        <i
                            className="fa-solid fa-arrow-left"
                            aria-hidden="true"
                        ></i>
                        Back to overview
                    </button>
                </div>
            </>
        );
    } else if (!snapshot) {
        body = (
            <>
                <div className="atlas-insp-eyebrow">
                    <i aria-hidden="true"></i>
                    City snapshot
                </div>
                <div className="atlas-insp-loading">
                    <span className="atlas-spinner is-small" aria-hidden="true"></span>
                    Loading {city} snapshot…
                </div>
            </>
        );
    } else if (selectedBarangay) {
        body = (
            <BarangayInspector
                overview={overview}
                city={city}
                snapshot={snapshot}
                barangay={selectedBarangay}
                onOpenBarangay={onOpenBarangay}
                onBackToCity={() => onOpenCity(slug)}
                onCopyLink={onCopyLink}
            />
        );
    } else {
        body = (
            <CityInspector
                overview={overview}
                city={city}
                snapshot={snapshot}
                onOpenBarangay={onOpenBarangay}
                onOverview={onOverview}
                onCopyLink={onCopyLink}
            />
        );
    }

    return (
        <aside
            id="atlas-inspector"
            className="atlas-inspector atlas-glass bento-card bento-card--border-glow"
            aria-label="Snapshot inspector"
            aria-live="polite"
        >
            <div
                ref={scrollRef}
                className="atlas-inspector-scroll"
                onScroll={syncScrollFade}
            >
                {body}
            </div>
            <div
                className={`atlas-inspector-fade${canScrollDown ? ' is-visible' : ''}`}
                aria-hidden="true"
            />
        </aside>
    );
}
