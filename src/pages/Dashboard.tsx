import { useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/layout/Page';
import StatGrid from '../components/layout/StatGrid';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import InfoPopover from '../components/common/InfoPopover';
import { SplitPanel } from '../components/common/LayoutPrimitives';
import { BentoCard } from '../components/common/BentoCard';
import StatCard from '../components/dashboard/StatCard';
import DashboardChart from '../components/dashboard/DashboardChart';
import MiniHotspotList from '../components/dashboard/MiniHotspotList';
import HeatScale from '../components/common/HeatScale';
import { api } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import { snapshotAgeDays } from '../utils/dashboardInsights';
import { formatCanopyChange, formatPopulation } from '../utils/decisionData';
import { sortHotspotsByHeat } from '../utils/hotspotRanking';
import { SEVERITY_DOTS } from '../utils/toneClasses';
import type { StatCardData } from '../types';

const PRIMARY_LINK_CLASSES =
    'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none bg-gradient-to-r from-primary to-accent px-[18px] py-[11px] text-[13.5px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:px-[20px] sm:py-[12px] sm:text-[14px]';
const SECONDARY_LINK_CLASSES =
    'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-white/[.14] bg-white/5 px-[18px] py-[11px] text-[13.5px] font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-white/9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:px-[20px] sm:py-[12px] sm:text-[14px]';
const WARNING_BANNER_CLASSES =
    'mb-4 flex flex-wrap items-center gap-2 rounded-[14px] border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] leading-relaxed text-[#ffb03a]';

function RetryButton({
    onClick,
    label = 'Retry',
}: {
    onClick: () => void;
    label?: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-current bg-transparent px-3 py-1.5 text-[12px] font-semibold transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current min-[900px]:min-h-[36px]"
        >
            <i className="fa-solid fa-rotate-right text-[11px]" aria-hidden="true"></i>
            {label}
        </button>
    );
}

function DashboardSkeleton({ city }: { city: string }) {
    return (
        <Page>
            <h1 className="sr-only">{city} heat briefing</h1>
            <div
                role="status"
                aria-live="polite"
                aria-busy="true"
                className="motion-safe:animate-pulse motion-reduce:animate-none"
            >
                <span className="sr-only">Loading the real {city} heat snapshot…</span>
                <div className="dashboard-hero mb-4 flex w-full flex-col gap-6 rounded-[24px] border border-white/8 bg-white/5 p-[22px] sm:mb-5 sm:rounded-[28px] sm:p-[26px] lg:flex-row lg:items-center lg:gap-8 lg:p-[28px_34px]">
                    <div className="min-w-0 flex-1">
                        <div className="h-[30px] w-[280px] max-w-full rounded-full bg-white/[.07]" />
                        <div className="mt-3 h-[12px] w-[420px] max-w-full rounded-full bg-white/[.05]" />
                        <div className="mt-5 h-[30px] w-[380px] max-w-full rounded-full bg-white/[.05]" />
                        <div className="mt-5 flex flex-wrap gap-2.5">
                            <div className="h-11 w-[142px] rounded-[14px] bg-white/[.06]" />
                            <div className="h-11 w-[136px] rounded-[14px] bg-white/[.04]" />
                        </div>
                    </div>
                    <div className="w-full max-w-[420px] lg:w-[44%]">
                        <div className="h-[12px] w-[190px] rounded-full bg-white/[.05]" />
                        <div className="mt-4 h-[48px] w-[116px] rounded-full bg-white/[.07]" />
                        <div className="mt-4 h-[10px] w-full rounded-full bg-white/[.04]" />
                        <div className="mt-4 h-[12px] w-[250px] max-w-full rounded-full bg-white/[.04]" />
                    </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
                    {[0, 1, 2, 3].map((index) => (
                        <div
                            key={index}
                            className="flex min-h-[148px] flex-col rounded-[20px] border border-white/8 bg-white/5 p-[18px] sm:rounded-[22px] sm:p-[22px]"
                        >
                            <div className="flex items-center gap-3">
                                <div className="h-11 w-11 rounded-[14px] bg-white/[.06]" />
                                <div className="h-[12px] w-[132px] rounded-full bg-white/[.05]" />
                            </div>
                            <div className="mt-4 h-[30px] w-[108px] rounded-full bg-white/[.07]" />
                            <div className="mt-auto h-[12px] w-[178px] max-w-full rounded-full bg-white/[.04]" />
                        </div>
                    ))}
                </div>
                <div
                    className="mt-4 grid gap-5 rounded-[20px] border border-white/8 bg-white/5 p-[18px] sm:rounded-[24px] sm:p-[22px] lg:grid-cols-2 lg:p-[26px]"
                    aria-hidden="true"
                >
                    <div>
                        <div className="h-[18px] w-[170px] rounded-full bg-white/[.06]" />
                        <div className="mt-5 flex flex-col gap-3">
                            {[0, 1, 2, 3].map((row) => (
                                <div
                                    key={row}
                                    className="h-[52px] w-full rounded-[12px] bg-white/[.04]"
                                />
                            ))}
                        </div>
                    </div>
                    <div>
                        <div className="h-[18px] w-[140px] rounded-full bg-white/[.06]" />
                        <div className="mt-5 h-[240px] w-full rounded-[12px] bg-white/[.04]" />
                    </div>
                </div>
            </div>
        </Page>
    );
}

export default function Dashboard() {
    const { selected: activeCity } = useCity();
    const snapshotFetcher = useCallback(
        () => api.getHotspotSnapshot(activeCity),
        [activeCity],
    );
    const snapshotResource = useApiResource(snapshotFetcher);
    const snapshot =
        snapshotResource.data && snapshotResource.data.meta.city === activeCity
            ? snapshotResource.data
            : null;

    const prioritized = useMemo(
        () => sortHotspotsByHeat(snapshot?.items ?? []),
        [snapshot],
    );
    const priorityHotspots = useMemo(
        () => prioritized.filter((b) => b.priority),
        [prioritized],
    );

    if (!snapshot) {
        if (snapshotResource.error) {
            return (
                <Page>
                    <h1 className="sr-only">{activeCity} heat briefing</h1>
                    <div role="alert" className={WARNING_BANNER_CLASSES}>
                        <i
                            className="fa-solid fa-triangle-exclamation text-[12px]"
                            aria-hidden="true"
                        ></i>
                        <span className="min-w-0 flex-1">
                            No real snapshot could be loaded. Dashboard metrics are
                            unavailable, not estimated.
                        </span>
                        <RetryButton
                            onClick={snapshotResource.reload}
                            label="Retry snapshot"
                        />
                    </div>
                    <Card particleCount={0}>
                        <PanelHead title="Dashboard unavailable" level={2} />
                        <div className="flex flex-col items-start gap-3 rounded-[14px] border border-dashed border-white/10 bg-white/[.02] px-5 py-8">
                            <p className="text-[13px] font-semibold text-[#ddd]">
                                Could not load the {activeCity} heat snapshot.
                            </p>
                            <p className="max-w-[56ch] text-[12.5px] leading-relaxed text-[#999]">
                                Live snapshots cover the NCR and Oriental Mindoro pilot
                                LGUs. Retry loading the real snapshot; nothing is
                                estimated or substituted.
                            </p>
                            <RetryButton
                                onClick={snapshotResource.reload}
                                label="Retry snapshot"
                            />
                        </div>
                    </Card>
                </Page>
            );
        }
        return <DashboardSkeleton city={activeCity} />;
    }

    const summary = snapshot.summary;
    const previous = summary.previous;
    const topHotspot = prioritized[0] ?? null;
    const chartData = snapshot.barangays.filter((b) => b.p90_lst != null);
    const tempDelta =
        previous != null ? summary.mean_p90_c - previous.mean_p90_c : null;
    const hotspotDelta =
        previous != null ? summary.hotspot_count - previous.hotspot_count : null;
    const canopySeries = summary.canopy_series ?? null;
    const canopyProxyAvailable = canopySeries?.latest_mean_pct != null;
    const canopyProxyDelta = canopySeries?.change_mean_pp ?? null;
    const exposure = summary.exposure ?? null;
    const snapshotAge = snapshotAgeDays(snapshot.meta);
    const staleAfterDays = snapshot.meta.stale_after_days ?? 21;
    const tiedAtTop = topHotspot
        ? snapshot.barangays.filter(
              (row) =>
                  row.p90_lst != null &&
                  Math.abs(row.p90_lst - topHotspot.temp) < 0.05,
          ).length
        : 0;
    const thresholds = summary.thresholds;
    const thresholdSummary =
        thresholds && thresholds.moderate_p90_c != null
            ? `moderate ≥ ${thresholds.moderate_p90_c.toFixed(1)}°C, high ≥ ${
                  thresholds.high_p90_c?.toFixed(1) ?? '—'
              }°C, critical ≥ ${thresholds.critical_p90_c?.toFixed(1) ?? '—'}°C`
            : 'city-specific p90 quantiles';
    const previousInfo = previous
        ? `Previous 8-day window: ${previous.period_start} to ${previous.period_end} — mean p90 ${previous.mean_p90_c.toFixed(1)}°C, ${previous.hotspot_count} active hotspots, ${previous.with_data_count} of ${summary.barangay_count} barangays read.`
        : 'No previous 8-day window is available for comparison.';
    const p90Info =
        'p90 is each barangay’s 90th-percentile daytime land-surface temperature across the 1 km MODIS pixels inside it. Mean p90 averages those barangay p90 readings.';
    const sampleInfo = `Valid 1 km MODIS pixels inside the barangay: low = 1–2, medium = 3–5, high = 6 or more. A barangay needs at least ${snapshot.meta.valid_pixel_min_pct}% clear-sky pixels to be reported.`;
    const cityRelativeInfo = `Severity compares each barangay’s p90 temperature with this city’s own quantiles for this snapshot (${thresholdSummary}). It is not a national or health standard${previous ? '; both periods use these snapshot thresholds' : ''}.`;
    const priorityCriteria =
        'Priority hotspots need at least 3 valid 1 km pixels and are either critical, or high severity with WorldCover 2021 tree cover at or below the city median. Ordering uses p90 surface temperature, then WorldPop 2020 residents exposed, then name.';
    const canopyInfo = canopySeries
        ? `Sentinel-2 L2A dry-season (January–May) annual median NDVI proxy at ${canopySeries.resolution_m} m, threshold-calibrated to ESA WorldCover 2021 tree cover. ${
              canopySeries.baseline_mean_pct != null
                  ? `2021 proxy baseline: ${canopySeries.baseline_mean_pct.toFixed(1)}%. `
                  : ''
          }Screening estimate; year-to-year shifts include phenology, atmosphere, and cloud-mask noise and are not verified canopy loss or gain. ESA WorldCover 2021 remains the static reference map for heat-priority logic.`
        : 'Annual Sentinel-2 canopy proxy is unavailable for this snapshot. ESA WorldCover 2021 v200 is the reference canopy map.';
    const exposureInfo = exposure
        ? `WorldPop 2020 UN-adjusted constrained 100 m population estimate (${exposure.source}), area-weighted to barangays and grouped by this snapshot’s p90 severity class. Area-based estimate, not a census count or health-risk estimate.`
        : 'WorldPop 2020 population exposure is unavailable for this snapshot.';

    const stats: StatCardData[] = [
        {
            icon: 'fa-temperature-high',
            tone: 'red',
            value: summary.mean_p90_c.toFixed(1),
            valueSuffix: '°C',
            label: 'Mean p90 Surface Temp',
            info: `${p90Info} ${previousInfo}`,
            trendIcon:
                tempDelta == null
                    ? 'fa-minus'
                    : tempDelta >= 0
                      ? 'fa-arrow-trend-up'
                      : 'fa-arrow-trend-down',
            trend:
                tempDelta == null
                    ? '—'
                    : `${tempDelta >= 0 ? '+' : '−'}${Math.abs(tempDelta).toFixed(1)}°C`,
            trendNote: previous ? 'vs previous 8-day' : 'no previous period',
            trendTone:
                tempDelta == null ? 'neutral' : tempDelta >= 0 ? 'negative' : 'positive',
        },
        {
            icon: 'fa-fire',
            tone: 'orange',
            value: String(summary.hotspot_count),
            label: 'Active Hotspots',
            info: `Active hotspots are barangays at or above this city’s moderate, high, or critical p90 temperature thresholds for this snapshot (${thresholdSummary}). Severity is city-relative, not a national danger standard. ${previousInfo}`,
            trendIcon:
                hotspotDelta == null
                    ? 'fa-satellite'
                    : hotspotDelta > 0
                      ? 'fa-arrow-trend-up'
                      : hotspotDelta < 0
                        ? 'fa-arrow-trend-down'
                        : 'fa-minus',
            trend:
                hotspotDelta == null
                    ? '8-day'
                    : `${hotspotDelta >= 0 ? '+' : '−'}${Math.abs(hotspotDelta)}`,
            trendNote: previous ? 'vs previous 8-day' : 'MODIS snapshot',
            trendTone:
                hotspotDelta == null
                    ? 'neutral'
                    : hotspotDelta >= 0
                      ? 'negative'
                      : 'positive',
        },
        canopyProxyAvailable && canopySeries
            ? {
                  icon: 'fa-tree',
                  tone: 'green',
                  value: canopySeries.latest_mean_pct!.toFixed(1),
                  valueSuffix: '%',
                  label: `Sentinel-2 Canopy Proxy · ${canopySeries.latest_year}`,
                  info: canopyInfo,
                  trendIcon:
                      canopyProxyDelta == null
                          ? 'fa-minus'
                          : canopyProxyDelta < 0
                            ? 'fa-arrow-trend-down'
                            : canopyProxyDelta > 0
                              ? 'fa-arrow-trend-up'
                              : 'fa-minus',
                  trend:
                      canopyProxyDelta == null
                          ? '—'
                          : formatCanopyChange(canopyProxyDelta),
                  trendNote:
                      canopySeries.baseline_mean_pct != null
                          ? `vs ${canopySeries.baseline_year} proxy (${canopySeries.baseline_mean_pct.toFixed(1)}%)`
                          : `vs ${canopySeries.baseline_year} proxy`,
                  trendTone:
                      canopyProxyDelta == null
                          ? 'neutral'
                          : canopyProxyDelta < 0
                            ? 'negative'
                            : canopyProxyDelta > 0
                              ? 'positive'
                              : 'neutral',
              }
            : {
                  icon: 'fa-tree',
                  tone: 'green',
                  value: summary.canopy_mean_pct.toFixed(1),
                  valueSuffix: '%',
                  label: 'Canopy · WorldCover 2021 Ref',
                  info: canopyInfo,
                  trendIcon: 'fa-satellite',
                  trend: 'WorldCover 2021 reference',
                  trendNote: 'Sentinel-2 proxy unavailable',
                  trendTone: 'neutral',
              },
        {
            icon: 'fa-people-group',
            tone: 'blue',
            value: exposure ? formatPopulation(exposure.exposed_population) : '—',
            label: 'Residents in Hotspot Barangays',
            info: exposureInfo,
            trendIcon: exposure ? 'fa-chart-pie' : 'fa-minus',
            trend: exposure
                ? `${exposure.exposed_share_pct.toFixed(1)}%`
                : 'Unavailable',
            trendNote: exposure
                ? `of ${formatPopulation(exposure.population_total, { compact: true })} residents · WorldPop 2020`
                : 'WorldPop 2020 estimate unavailable',
            trendTone: 'neutral',
        },
    ];

    return (
        <Page>
            {snapshot.meta.is_stale ? (
                <div role="status" className={WARNING_BANNER_CLASSES}>
                    <i className="fa-solid fa-clock text-[12px]" aria-hidden="true"></i>
                    <span>
                        Snapshot is {snapshotAge ?? snapshot.meta.data_age_days ?? '—'} days old.
                        8-day composites typically trail about two weeks; snapshots older
                        than {staleAfterDays} days are flagged stale. Check the refresh
                        workflow.
                    </span>
                </div>
            ) : null}
            <BentoCard
                particleCount={0}
                className="dashboard-hero hero-panel relative mb-4 flex w-full flex-col items-start justify-between gap-6 overflow-hidden rounded-[24px] border border-white/8 bg-white/5 p-[22px] backdrop-blur-[25px] shadow-[0_20px_60px_rgba(0,0,0,.35)] sm:mb-5 sm:rounded-[28px] sm:p-[26px] lg:flex-row lg:items-center lg:gap-8 lg:p-[28px_34px]"
            >
                <div className="relative z-10 w-full min-w-0 lg:w-[56%]">
                    <h1
                        id="dashboard-briefing-title"
                        className="bg-none text-[26px] font-bold leading-[1.12] text-white sm:text-[30px] lg:text-[33px]"
                    >
                        {activeCity} heat briefing
                    </h1>
                    <p className="hero-lede mt-2 max-w-[50ch] text-[13px] leading-relaxed text-[#cdcdcd] sm:text-[13.5px]">
                        Latest usable 8-day land-surface temperature and canopy snapshot.
                    </p>
                    <div className="hero-status hero-demo-note mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[12px] text-[#d8c2c2]">
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold ${
                                snapshot.meta.is_stale
                                    ? 'border-[#ffb03a]/35 bg-[#ffb03a]/10 text-[#ffb03a]'
                                    : 'border-white/10 bg-white/[.04] text-[#ddd]'
                            }`}
                            title={`Newest 8-day composite covering every LGU in this pilot area with at least ${snapshot.meta.valid_pixel_min_pct}% clear-sky pixels. Fresh while ≤${staleAfterDays} days old; older snapshots are flagged stale.`}
                        >
                            <i
                                className="fa-solid fa-satellite text-[10.5px]"
                                aria-hidden="true"
                            ></i>
                            {snapshot.meta.is_stale
                                ? 'Stale snapshot'
                                : 'Latest usable snapshot'}
                            {snapshotAge != null ? ` · ${snapshotAge}d ago` : ''}
                        </span>
                        <span>
                            {snapshot.meta.period_start} to {snapshot.meta.period_end}
                        </span>
                        <span className="text-[#a88992]">
                            · {summary.with_data_count} of {summary.barangay_count}{' '}
                            barangays read
                        </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2.5">
                        <Link to="/heatmap" className={PRIMARY_LINK_CLASSES}>
                            <i
                                className="fa-solid fa-map-location-dot text-[12.5px]"
                                aria-hidden="true"
                            ></i>
                            Open Heat Map
                        </Link>
                        <Link to="/mitigation" className={SECONDARY_LINK_CLASSES}>
                            <i
                                className="fa-solid fa-seedling text-[12px] text-mint"
                                aria-hidden="true"
                            ></i>
                            Plan mitigation
                        </Link>
                    </div>
                </div>

                <div className="relative z-10 flex w-full min-w-0 justify-end lg:w-[44%]">
                    <div className="flex w-full max-w-[420px] flex-col items-start">
                        <div className="flex w-full items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2.5">
                                {topHotspot?.severity === 'critical' ? (
                                    <span className="relative flex h-2 w-2 shrink-0">
                                        <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-60 motion-safe:animate-ping"></span>
                                        <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500 shadow-[0_0_10px_rgba(255,45,85,.9)]"></span>
                                    </span>
                                ) : topHotspot ? (
                                    <span
                                        className={`h-2 w-2 shrink-0 rounded-full ${SEVERITY_DOTS[topHotspot.severity]}`}
                                        aria-hidden="true"
                                    ></span>
                                ) : null}
                                <span
                                    className={`min-w-0 text-[10.5px] font-semibold uppercase leading-snug tracking-[.13em] ${
                                        topHotspot?.severity === 'critical'
                                            ? 'text-red-400'
                                            : 'text-[#ccc]'
                                    }`}
                                >
                                    {topHotspot
                                        ? `${topHotspot.name} · ${topHotspot.severity} hotspot`
                                        : 'No hotspot in this snapshot'}
                                </span>
                            </span>
                            <InfoPopover
                                label="About city-relative severity"
                                title="City-relative severity"
                                triggerText="City-relative"
                                triggerClassName="shrink-0 whitespace-nowrap"
                            >
                                {cityRelativeInfo}
                            </InfoPopover>
                        </div>

                        <p className="hero-temp mt-3 font-mono text-[48px] font-bold leading-none tracking-[-.05em] text-white sm:text-[52px]">
                            {topHotspot ? topHotspot.temp.toFixed(1) : '—'}
                            <span className="ml-1 align-top font-sans text-[18px] font-semibold tracking-normal text-white/70">
                                °C
                            </span>
                        </p>
                        {topHotspot ? (
                            <div className="hero-subline mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-[#999]">
                                <span>
                                    p90 reading · {topHotspot.valid_pixels ?? '—'} valid 1 km
                                    pixels · {topHotspot.sample_confidence ?? 'unknown'}{' '}
                                    sample
                                </span>
                                <InfoPopover
                                    label="About p90 temperature and sample confidence"
                                    title="p90 and sample confidence"
                                >
                                    <p>{p90Info}</p>
                                    <p className="mt-1.5">{sampleInfo}</p>
                                </InfoPopover>
                            </div>
                        ) : null}

                        <HeatScale
                            className="hero-scale mt-4 max-w-[360px]"
                            caption="Surface temp · fixed 28–42°C"
                            markers={
                                topHotspot
                                    ? [
                                          {
                                              temp: topHotspot.temp,
                                              severity: topHotspot.severity,
                                              label: `${topHotspot.name}, hottest in the latest 8-day snapshot`,
                                          },
                                      ]
                                    : []
                            }
                        />
                        <p className="hero-scale-legend mt-1.5 text-[12px] leading-snug text-[#999]">
                            Dot color follows the fixed scale; ring color = city-relative
                            severity.
                        </p>

                        <div className="hero-footer mt-4 flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2">
                            <p className="text-[12px] font-medium text-red-400">
                                {topHotspot?.trend != null ? (
                                    <>
                                        {topHotspot.trend >= 0 ? '+' : '−'}
                                        {Math.abs(topHotspot.trend).toFixed(1)}°C{' '}
                                        <span className="font-normal text-white/60">
                                            vs previous 8-day
                                        </span>
                                    </>
                                ) : (
                                    <span className="font-normal text-white/60">
                                        No previous-period comparison
                                    </span>
                                )}
                                <span className="mx-1.5 text-white/30">·</span>
                                <span className="font-normal text-white/60">
                                    {topHotspot
                                        ? `${topHotspot.canopy}% canopy (2021 ref)`
                                        : '— canopy'}
                                </span>
                            </p>

                            <Link
                                to={
                                    topHotspot
                                        ? `/hotspots?q=${encodeURIComponent(topHotspot.name)}`
                                        : '/hotspots'
                                }
                                className="inline-flex min-h-[44px] items-center gap-2 text-[12.5px] font-semibold text-white transition hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[36px]"
                            >
                                {topHotspot
                                    ? `Inspect ${topHotspot.name}`
                                    : 'Inspect hotspot'}
                                <i
                                    className="fa-solid fa-arrow-right text-[11px] text-red-400"
                                    aria-hidden="true"
                                ></i>
                            </Link>
                        </div>
                    </div>
                </div>
            </BentoCard>

            <StatGrid>
                {stats.map((stat) => (
                    <StatCard
                        key={stat.label}
                        stat={stat}
                        className="dashboard-kpi"
                    />
                ))}
            </StatGrid>
            {previous &&
            previous.with_data_count !== summary.with_data_count ? (
                <p
                    role="status"
                    className="mt-2.5 flex items-start gap-2 rounded-[10px] border border-[#ffb03a]/30 bg-[#ffb03a]/10 px-3 py-2 text-[12.5px] leading-relaxed text-[#ffb03a]"
                >
                    <i
                        className="fa-solid fa-triangle-exclamation mt-[2px] text-[11px]"
                        aria-hidden="true"
                    ></i>
                    <span>
                        Coverage differs: the previous 8-day window read{' '}
                        {previous.with_data_count} of {summary.barangay_count} barangays
                        versus {summary.with_data_count} now; compare changes with care.
                    </span>
                </p>
            ) : null}
            <div className="mt-2 text-[12.5px] leading-relaxed text-[#999]">
                <details className="dashboard-method-notes rounded-[12px] border border-white/6 bg-white/[.02] px-3 py-1">
                    <summary className="flex min-h-11 cursor-pointer select-none flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12.5px] font-medium text-[#ccc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-0">
                        <span>Method notes &amp; caveats</span>
                        {canopySeries ? (
                            <span className="font-normal text-[#999]">
                                Reference map · WorldCover 2021:{' '}
                                {summary.canopy_mean_pct.toFixed(1)}% (static, different
                                method)
                            </span>
                        ) : null}
                    </summary>
                    <div className="mt-2 flex max-w-[86ch] flex-col gap-1.5 text-[12.5px] leading-relaxed text-[#999]">
                        <p>
                            <strong className="font-medium text-[#ccc]">
                                p90 temperature.
                            </strong>{' '}
                            {p90Info}
                        </p>
                        <p>
                            <strong className="font-medium text-[#ccc]">
                                Hotspots &amp; priority.
                            </strong>{' '}
                            Active hotspots meet this snapshot’s city-relative moderate,
                            high, or critical p90 thresholds. {priorityCriteria} Severity
                            is not an absolute danger standard.
                        </p>
                        <p>
                            <strong className="font-medium text-[#ccc]">
                                Residents.
                            </strong>{' '}
                            {exposureInfo}
                        </p>
                        <p>
                            <strong className="font-medium text-[#ccc]">
                                Canopy sources.
                            </strong>{' '}
                            {canopyInfo}
                        </p>
                        <p>
                            <strong className="font-medium text-[#ccc]">
                                Previous window.
                            </strong>{' '}
                            {previousInfo}
                        </p>
                    </div>
                </details>
            </div>

            <Card particleCount={0} className="dashboard-lower-card">
                <p className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-white/6 pb-1 text-[12px] leading-snug text-[#999]">
                    <i
                        className="fa-solid fa-satellite text-[11px] text-accent"
                        aria-hidden="true"
                    ></i>
                    <span>{activeCity}</span>
                    <span aria-hidden="true">·</span>
                    <span>8-day MODIS LST</span>
                    <span aria-hidden="true">·</span>
                    <span>
                        {snapshot.meta.period_start} → {snapshot.meta.period_end}
                    </span>
                    {snapshotAge != null ? (
                        <>
                            <span aria-hidden="true">·</span>
                            <span
                                className={
                                    snapshot.meta.is_stale ? 'text-[#ffb03a]' : undefined
                                }
                            >
                                {snapshotAge}d old
                                {snapshot.meta.is_stale ? ' (stale)' : ''}
                            </span>
                        </>
                    ) : null}
                    <span aria-hidden="true">·</span>
                    <span>
                        {summary.with_data_count} of {summary.barangay_count} barangays read
                    </span>
                </p>
                <SplitPanel
                    left={
                        <>
                            <PanelHead
                                level={2}
                                compact
                                title={
                                    summary.hotspot_count > 0
                                        ? `Priority Hotspots · ${priorityHotspots.length} of ${summary.hotspot_count} active`
                                        : 'Priority Hotspots'
                                }
                                actions={
                                    <Link
                                        to="/hotspots"
                                        className="inline-flex min-h-[44px] items-center gap-[6px] text-[13px] font-semibold text-accent transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[28px]"
                                    >
                                        View all hotspots{' '}
                                        <i
                                            className="fa-solid fa-arrow-right text-[11px]"
                                            aria-hidden="true"
                                        ></i>
                                    </Link>
                                }
                            />
                            <div className="-mt-0.5 mb-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] leading-snug text-[#999]">
                                <span>
                                    Showing {Math.min(4, priorityHotspots.length)} of{' '}
                                    {priorityHotspots.length} priority hotspots.
                                    {tiedAtTop > 1 && topHotspot
                                        ? ` ${tiedAtTop} tied at ${topHotspot.temp.toFixed(1)}°C on the 1 km grid.`
                                        : ''}{' '}
                                    Ordered by p90, then residents.
                                </span>
                                <InfoPopover
                                    label="About priority hotspot criteria"
                                    title="Priority hotspot criteria"
                                    triggerText="Criteria"
                                >
                                    {priorityCriteria}
                                </InfoPopover>
                            </div>
                            {priorityHotspots.length > 0 ? (
                                <MiniHotspotList
                                    hotspots={priorityHotspots.slice(0, 4)}
                                />
                            ) : (
                                <p className="rounded-[12px] border border-dashed border-white/10 bg-white/[.02] px-5 py-8 text-center text-[12.5px] text-[#888]">
                                    No priority hotspots in this snapshot.
                                </p>
                            )}
                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/6 pt-3">
                                <Link
                                    to="/reports/new"
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/[.14] bg-white/5 px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-white/9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                                >
                                    <i
                                        className="fa-solid fa-file-circle-plus text-[12px] text-accent"
                                        aria-hidden="true"
                                    ></i>
                                    Start a report from this snapshot
                                    <i
                                        className="fa-solid fa-arrow-right text-[11px] text-accent"
                                        aria-hidden="true"
                                    ></i>
                                </Link>
                            </div>
                        </>
                    }
                    right={
                        <div className="flex h-full min-h-[300px] flex-col">
                            <PanelHead
                                level={2}
                                compact
                                title="Canopy vs Heat"
                                actions={
                                    <InfoPopover
                                        label="About the canopy vs heat chart"
                                        title="How to read this chart"
                                    >
                                        Tree canopy is the static ESA WorldCover 2021
                                        reference map (% of land). Temperature is p90
                                        daytime land-surface temperature (°C): each
                                        barangay’s 90th-percentile 1 km MODIS pixel
                                        value. Outlined points are priority hotspots.
                                        Correlation does not imply causation.
                                    </InfoPopover>
                                }
                            />
                            <DashboardChart data={chartData} />
                        </div>
                    }
                />
            </Card>
        </Page>
    );
}
