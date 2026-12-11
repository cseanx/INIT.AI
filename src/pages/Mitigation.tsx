import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useApiResource } from '../hooks/useApiResource';
import { useCity } from '../contexts/CityContext';
import Page from '../components/layout/Page';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import { LedgerList, LedgerRow } from '../components/common/LayoutPrimitives';

export default function Mitigation() {
    const { selected: activeCity, setSelected: setActiveCity } = useCity();
    const isPilotCity = activeCity === 'Quezon City';
    const resource = useApiResource(api.getHotspotSnapshot);
    const snapshot = isPilotCity ? resource.data : null;
    const recommendations = snapshot?.recommendations ?? [];
    const critical = recommendations.filter((rec) => rec.priority === 'critical').length;
    const barangays = new Set(recommendations.map((rec) => rec.barangay)).size;

    return (
        <Page>
            <Card>
                <PanelHead
                    title="Recommended Interventions"
                    actions={
                        <span className="rounded-full border border-white/8 bg-white/5 p-[6px_14px] text-[12px] text-[#999]">
                            {snapshot
                                ? `${snapshot.meta.period_start} to ${snapshot.meta.period_end}`
                                : 'No snapshot'}
                        </span>
                    }
                />

                {!isPilotCity ? (
                    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-white/10 bg-white/[.02] px-6 py-12 text-center">
                        <i className="fa-solid fa-satellite-dish text-[20px] text-[#777]"></i>
                        <p className="text-[13px] font-semibold text-[#ddd]">
                            Mitigation priorities cover Quezon City only
                        </p>
                        <p className="max-w-[48ch] text-[12px] leading-[1.6] text-[#888]">
                            Recommendations are derived from the real hotspot and canopy
                            snapshot. {activeCity} has no borrowed recommendations.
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
                ) : resource.error ? (
                    <div className="flex items-center gap-2 rounded-[14px] border border-[#ffb03a]/25 bg-[#ffb03a]/10 px-4 py-3 text-[12.5px] text-[#ffcf8a]">
                        <i className="fa-solid fa-triangle-exclamation text-[12px]"></i>
                        No real snapshot could be loaded. Recommendations are unavailable,
                        not estimated.
                    </div>
                ) : resource.loading ? (
                    <div className="py-10 text-center text-[13px] text-[#888]">
                        Loading real recommendations…
                    </div>
                ) : (
                    <>
                        <div className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 border-b border-white/6 pb-5 sm:grid-cols-4">
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Interventions
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums">
                                    {recommendations.length}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    ranked by heat + canopy
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Critical priority
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-[#ff5577]">
                                    {critical}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    from the current snapshot
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Barangays covered
                                </span>
                                <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-mint">
                                    {barangays}
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    with at least one action
                                </span>
                            </div>
                            <div>
                                <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                                    Evidence basis
                                </span>
                                <strong className="mt-1 block text-[16px] font-semibold leading-tight">
                                    Hotspot + canopy
                                </strong>
                                <span className="mt-1 block text-[12px] text-[#888]">
                                    rule-based ranking
                                </span>
                            </div>
                        </div>

                        <p className="mb-4 flex items-start gap-2 text-[12px] leading-[1.6] text-[#888]">
                            <i className="fa-solid fa-circle-info mt-[2px] text-[11.5px] text-accent"></i>
                            These are recommendations, not tracked projects. No verified
                            cooling estimate is attached to a site yet, so the ranking uses
                            measured heat, tree cover, and built-up share only.
                        </p>

                        <LedgerList>
                            {recommendations.map((rec) => (
                                <LedgerRow
                                    key={rec.id}
                                    media={
                                        <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-orange to-primary text-[13px] text-white">
                                            <i
                                                className={`fa-solid ${
                                                    rec.category === 'tree-canopy'
                                                        ? 'fa-tree'
                                                        : 'fa-building'
                                                }`}
                                            ></i>
                                        </span>
                                    }
                                    title={`${rec.action} · ${rec.barangay}`}
                                    subtitle={
                                        <span className="line-clamp-2">{rec.rationale}</span>
                                    }
                                    tags={[
                                        rec.priority === 'critical'
                                            ? 'Critical priority'
                                            : 'High priority',
                                        `${Math.round(rec.tree_cover_pct)}% tree cover`,
                                        `${Math.round(rec.built_pct)}% built-up`,
                                    ]}
                                    meta={
                                        <div className="flex items-center gap-4">
                                            <div>
                                                <span className="block text-[15px] font-bold tabular-nums text-white">
                                                    {rec.p90_lst.toFixed(1)}°C
                                                </span>
                                                <span className="block text-[11px] text-[#888]">
                                                    p90 surface
                                                </span>
                                            </div>
                                            <div className="hidden sm:block">
                                                <span className="block text-[15px] font-bold tabular-nums text-white">
                                                    {rec.area_ha}
                                                </span>
                                                <span className="block text-[11px] text-[#888]">
                                                    hectares
                                                </span>
                                            </div>
                                        </div>
                                    }
                                    actions={
                                        <Link
                                            to={`/hotspots?q=${encodeURIComponent(rec.barangay)}`}
                                            className="whitespace-nowrap text-[12px] font-semibold text-accent hover:underline"
                                        >
                                            Inspect
                                        </Link>
                                    }
                                />
                            ))}
                        </LedgerList>

                        {snapshot ? (
                            <p className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/6 pt-4 text-[11.5px] text-[#777]">
                                <i className="fa-solid fa-satellite text-[10.5px] text-mint"></i>
                                Derived from snapshot {snapshot.meta.period_start} to{' '}
                                {snapshot.meta.period_end}
                                {snapshot.meta.snapshot_hash ? (
                                    <>
                                        {' '}
                                        ·{' '}
                                        <code className="font-mono">
                                            {snapshot.meta.snapshot_hash.slice(0, 12)}
                                        </code>
                                    </>
                                ) : null}
                            </p>
                        ) : null}
                    </>
                )}
            </Card>
        </Page>
    );
}
