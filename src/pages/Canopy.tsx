import { api } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import Page from '../components/layout/Page';
import StatGrid from '../components/layout/StatGrid';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import StatCard from '../components/dashboard/StatCard';
import { CanopyBarChart } from '../components/canopy/CanopyCharts';
import LandCoverDonut from '../components/canopy/LandCoverDonut';
import PriorityZones from '../components/canopy/PriorityZones';
import { InsightStrip, SplitPanel } from '../components/common/LayoutPrimitives';
import type {
    CanopyBarDatum,
    PriorityZone,
    StatCardData,
} from '../types';

export default function Canopy() {
    const { selected: activeCity, setSelected: setActiveCity } = useCity();
    const isPilotCity = activeCity === 'Quezon City';
    const resource = useApiResource(api.getHotspotSnapshot);
    const snapshot = isPilotCity ? resource.data : null;
    const summary = snapshot?.summary ?? null;
    const barangays = snapshot?.barangays ?? [];
    const withData = barangays.filter((b) => b.p90_lst != null);

    const stats: StatCardData[] = [
        {
            icon: 'fa-tree',
            tone: 'green',
            value: summary ? summary.tree_area_ha.toLocaleString() : '—',
            valueSuffix: ' ha',
            label: 'Tree Cover Area',
            trendIcon: 'fa-satellite',
            trend: '2021',
            trendNote: 'ESA WorldCover',
            trendTone: 'neutral',
        },
        {
            icon: 'fa-leaf',
            tone: 'green',
            value: summary ? summary.canopy_mean_pct.toFixed(1) : '—',
            valueSuffix: '%',
            label: 'Canopy Coverage',
            trendIcon: 'fa-location-dot',
            trend: summary ? `${summary.barangay_count}` : '—',
            trendNote: 'barangays',
            trendTone: 'neutral',
        },
        {
            icon: 'fa-building',
            tone: 'orange',
            value: summary ? summary.built_mean_pct.toFixed(1) : '—',
            valueSuffix: '%',
            label: 'Impervious Surface',
            trendIcon: 'fa-layer-group',
            trend: 'area-weighted',
            trendNote: 'all barangays',
            trendTone: 'neutral',
        },
    ];

    const barData: CanopyBarDatum[] = [...barangays]
        .sort((a, b) => a.tree_cover_pct - b.tree_cover_pct)
        .slice(0, 12)
        .map((b) => ({ name: b.name, value: Math.round(b.tree_cover_pct) }));

    const zones: PriorityZone[] = snapshot
        ? snapshot.recommendations
              .filter((rec) => rec.category === 'tree-canopy')
              .slice(0, 6)
              .map((rec) => ({
                  name: rec.barangay,
                  cover: Math.round(rec.tree_cover_pct),
                  priority: rec.priority === 'critical' ? 'Critical' : 'High',
                  tags: ['Low canopy', `${rec.p90_lst.toFixed(1)}°C p90`],
              }))
        : [];

    const fallbackZones: PriorityZone[] = [...withData]
        .sort((a, b) => a.tree_cover_pct - b.tree_cover_pct)
        .slice(0, 6)
        .map((b) => ({
            name: b.name,
            cover: Math.round(b.tree_cover_pct),
            priority: (b.p90_lst ?? 0) >= (summary?.thresholds.critical_p90_c ?? 99)
                ? 'Critical'
                : 'High',
            tags: ['Low canopy', `${(b.p90_lst ?? 0).toFixed(1)}°C p90`],
        }));

    const displayZones = zones.length > 0 ? zones : fallbackZones;

    return (
        <Page>
            <p className="mb-4 flex items-start gap-2 text-[12px] leading-[1.6] text-[#888]">
                <i className="fa-solid fa-satellite mt-[2px] text-[11.5px] text-mint"></i>
                Current tree cover and land cover are real (ESA WorldCover 2021). Historical
                canopy change is not available until a multi-year canopy epoch is added.
            </p>

            {isPilotCity && resource.error ? (
                <div className="mb-4 flex items-center gap-2 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] text-[#ffcf8a]">
                    <i className="fa-solid fa-triangle-exclamation text-[12px]"></i>
                    No real snapshot could be loaded. Canopy values are unavailable, not
                    estimated.
                </div>
            ) : null}

            {!isPilotCity ? (
                <Card>
                    <PanelHead title="Canopy pilot" />
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-12 text-center">
                        <i className="fa-solid fa-satellite-dish text-[20px] text-[#777]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            Canopy values cover Quezon City only
                        </p>
                        <p className="max-w-[46ch] text-[12px] leading-[1.6] text-[#888]">
                            The real land-cover layer in this pilot is built for Quezon
                            City. {activeCity} has no borrowed canopy values.
                        </p>
                        <button
                            type="button"
                            onClick={() => setActiveCity('Quezon City')}
                            className="mt-1 inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[10px] border border-white/12 bg-white/5 px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-white/10"
                        >
                            <i className="fa-solid fa-city text-[11px] text-accent"></i>
                            Switch to Quezon City
                        </button>
                    </div>
                </Card>
            ) : (
                <>
                    <StatGrid columns={3}>
                        {stats.map((stat, index) => (
                            <StatCard
                                key={stat.label}
                                stat={stat}
                                className={
                                    stats.length % 2 === 1 && index === stats.length - 1
                                        ? 'max-[1199px]:col-span-2 min-[1200px]:col-span-1'
                                        : ''
                                }
                            />
                        ))}
                    </StatGrid>

                    {summary ? (
                        <Card>
                            <PanelHead
                                title="Land Cover Composition"
                                actions={
                                    <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                                        City-wide · ESA WorldCover 2021
                                    </span>
                                }
                            />
                            <LandCoverDonut data={summary.land_cover} />
                            <InsightStrip icon="fa-tree">
                                Built-up cover is {summary.built_mean_pct.toFixed(1)}% and
                                tree cover is {summary.canopy_mean_pct.toFixed(1)}% across
                                Quezon City. Replanting is concentrated in the lowest-cover
                                barangays below.
                            </InsightStrip>
                        </Card>
                    ) : null}

                    <Card>
                        <SplitPanel
                            left={
                                <>
                                    <PanelHead title="Lowest Tree Cover by Barangay" />
                                    <div className="relative h-[240px] sm:h-[260px]">
                                        <CanopyBarChart data={barData} />
                                    </div>
                                </>
                            }
                            right={
                                <>
                                    <PanelHead title="Historical Canopy Change" />
                                    <div className="flex h-[240px] flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-white/10 bg-white/[.02] px-5 text-center sm:h-[260px]">
                                        <i className="fa-solid fa-clock-rotate-left text-[20px] text-[#777]"></i>
                                        <p className="text-[13px] font-semibold text-[#ddd]">
                                            Not available yet
                                        </p>
                                        <p className="max-w-[40ch] text-[12px] leading-[1.6] text-[#888]">
                                            A five-year canopy epoch is needed before this
                                            chart can show real change. The pilot reports
                                            current tree cover only.
                                        </p>
                                    </div>
                                </>
                            }
                        />
                    </Card>

                    {displayZones.length > 0 ? (
                        <Card>
                            <PanelHead
                                title="Priority Replanting Zones"
                                actions={
                                    <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                                        {displayZones.length} zones · derived from canopy + heat
                                    </span>
                                }
                            />
                            <PriorityZones zones={displayZones} />
                        </Card>
                    ) : null}

                    <Card>
                        <PanelHead
                            title="Canopy Detail by Barangay"
                            actions={
                                <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                                    {barangays.length} barangays · current tree cover
                                </span>
                            }
                        />
                        <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-10 text-center">
                            <i className="fa-solid fa-circle-info text-[18px] text-[#777]"></i>
                            <p className="text-[13px] font-semibold text-[#ddd]">
                                Canopy change is unavailable
                            </p>
                            <p className="max-w-[52ch] text-[12px] leading-[1.6] text-[#888]">
                                Current tree cover is real per barangay. Five-year change
                                needs a historical canopy epoch, so this pilot does not draw
                                a change chart or a fake trajectory.
                            </p>
                        </div>
                    </Card>
                </>
            )}
        </Page>
    );
}
