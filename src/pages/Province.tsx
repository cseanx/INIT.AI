import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BentoCard } from '../components/common/BentoCard';
import {
    CITY_CONFIG,
    PILOT_REGION_ORDER,
    PILOT_REGIONS,
    citiesForRegion,
    useCity,
    type CityName,
    type PilotRegionId,
} from '../contexts/CityContext';
import { useApiResource } from '../hooks/useApiResource';
import { loadNcrOverview } from '../services/ncrAtlas';
import { formatAtlasInt, formatAtlasPeriod } from '../utils/atlas';
import { rankArea, sortRanking, type RankKey } from '../utils/province';

const AREA_NAMES: Record<PilotRegionId, string> = {
    ncr: 'Metro Manila',
    'oriental-mindoro': 'Oriental Mindoro',
};

const COLUMNS: Array<{ key: RankKey; label: string; className: string }> = [
    { key: 'residents', label: 'Residents in hotter barangays', className: '' },
    { key: 'heat', label: 'Peak surface temp', className: '' },
    { key: 'canopy', label: 'Tree cover', className: 'hidden md:table-cell' },
];

/** Cities of one area ranked by heat and residents exposed. */
export default function Province() {
    const { selected, setSelected } = useCity();
    const navigate = useNavigate();
    const [area, setArea] = useState<PilotRegionId>(CITY_CONFIG[selected].region);
    const [sortKey, setSortKey] = useState<RankKey>('residents');
    const fetcher = useCallback(() => loadNcrOverview(), []);
    const { data: overview, error, reload } = useApiResource(fetcher);

    // Follow the top bar selector into the other area.
    useEffect(() => {
        setArea(CITY_CONFIG[selected].region);
    }, [selected]);

    const ranking = useMemo(
        () => (overview ? rankArea(overview, citiesForRegion(area)) : null),
        [overview, area],
    );
    // Residents cannot be ranked when the data carries none.
    const key = sortKey === 'residents' && ranking?.hotterResidents === null ? 'heat' : sortKey;
    const rows = useMemo(() => (ranking ? sortRanking(ranking.rows, key) : []), [ranking, key]);
    const mostResidents = Math.max(1, ...rows.map((row) => row.hotterResidents ?? 0));
    const periods = new Set(rows.map((row) => formatAtlasPeriod(row.periodStart, row.periodEnd)));

    function openCity(city: string) {
        setSelected(city as CityName);
        navigate('/dashboard');
    }

    return (
        <BentoCard className="rounded-[24px] p-4 sm:p-6">
            <div role="group" aria-label="Area" className="flex flex-wrap gap-2">
                {PILOT_REGION_ORDER.map((region) => (
                    <button
                        key={region}
                        type="button"
                        aria-pressed={region === area}
                        onClick={() => setArea(region)}
                        title={PILOT_REGIONS[region].label}
                        className={`chip-btn min-h-11 cursor-pointer rounded-full border px-4 text-[13px] font-semibold transition-colors ${
                            region === area
                                ? 'active border-primary/50 bg-primary/15 text-white'
                                : 'border-white/10 bg-white/[.04] text-[#aaa] hover:text-white'
                        }`}
                    >
                        {AREA_NAMES[region]}
                    </button>
                ))}
            </div>

            {error ? (
                <div role="alert" className="mt-6 text-[13px] text-[#ddd]">
                    <p>The area data could not be loaded. Check your connection and try again.</p>
                    <button
                        type="button"
                        onClick={reload}
                        className="mt-3 min-h-11 cursor-pointer rounded-[14px] border border-white/10 bg-white/5 px-4 font-semibold hover:bg-white/10"
                    >
                        Try again
                    </button>
                </div>
            ) : !ranking ? (
                <p role="status" className="mt-6 text-[13px] text-[#999]">
                    Loading {AREA_NAMES[area]}…
                </p>
            ) : (
                <>
                    <p className="mt-5 max-w-[68ch] text-[15px] leading-relaxed text-[#ddd]">
                        {ranking.hotterResidents !== null ? (
                            <>
                                <strong className="text-white">
                                    {formatAtlasInt(ranking.hotterResidents)} residents
                                </strong>{' '}
                                of {AREA_NAMES[area]} live in barangays hotter than{' '}
                            </>
                        ) : (
                            <>The typical {AREA_NAMES[area]} barangay reads </>
                        )}
                        <strong className="text-white">{ranking.typicalP90?.toFixed(1)}°C</strong>
                        {ranking.hotterResidents !== null ? ', the middle barangay reading.' : '.'}
                    </p>

                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[13px]">
                            <caption className="sr-only">
                                {AREA_NAMES[area]} cities and towns, worst first
                            </caption>
                            <thead>
                                <tr className="border-b border-white/10 text-[12px] text-[#999]">
                                    <th scope="col" className="w-8 py-2 pr-2 font-semibold">
                                        <span className="sr-only">Rank</span>
                                    </th>
                                    <th scope="col" className="py-2 pr-3 font-semibold">City or town</th>
                                    {COLUMNS.map((column) => (
                                        <th
                                            key={column.key}
                                            scope="col"
                                            aria-sort={key === column.key ? (column.key === 'canopy' ? 'ascending' : 'descending') : undefined}
                                            className={`py-2 pr-3 text-right font-semibold ${column.className}`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => setSortKey(column.key)}
                                                disabled={column.key === 'residents' && ranking.hotterResidents === null}
                                                className={`min-h-11 cursor-pointer text-right font-semibold hover:text-white disabled:cursor-default ${key === column.key ? 'text-white' : ''}`}
                                            >
                                                {column.label}
                                                <i
                                                    className={`fa-solid ${key !== column.key ? 'fa-sort opacity-50' : column.key === 'canopy' ? 'fa-arrow-up' : 'fa-arrow-down'} ml-1.5 text-[10px]`}
                                                    aria-hidden="true"
                                                ></i>
                                            </button>
                                        </th>
                                    ))}
                                    <th scope="col" className="hidden py-2 text-right font-semibold lg:table-cell">
                                        Barangays read
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, position) => (
                                    <tr
                                        key={row.city}
                                        className={`border-b border-white/6 ${row.city === selected ? 'bg-white/[.06]' : ''}`}
                                    >
                                        <td className="py-1.5 pr-2 pl-1 text-[#999] tabular-nums">{position + 1}</td>
                                        <th scope="row" className="py-1.5 pr-3 font-semibold text-white">
                                            <button
                                                type="button"
                                                onClick={() => openCity(row.city)}
                                                aria-label={`Open the ${row.city} dashboard`}
                                                className="min-h-11 cursor-pointer text-left underline-offset-4 hover:underline"
                                            >
                                                {row.city}
                                            </button>
                                        </th>
                                        <td className="py-1.5 pr-3 text-right tabular-nums">
                                            {row.hotterResidents === null ? (
                                                <span className="text-[#999]">No data</span>
                                            ) : (
                                                <div className="ml-auto flex max-w-[240px] flex-col items-end gap-1">
                                                    <span>
                                                        {formatAtlasInt(row.hotterResidents)}
                                                        <span className="ml-2 text-[12px] text-[#999]">
                                                            {Math.round((row.hotterShare ?? 0) * 100)}%
                                                        </span>
                                                    </span>
                                                    <span className="hidden h-1 w-full justify-end rounded-full bg-white/8 sm:flex" aria-hidden="true">
                                                        <span
                                                            className="h-full rounded-full bg-accent"
                                                            style={{ width: `${(row.hotterResidents / mostResidents) * 100}%` }}
                                                        />
                                                    </span>
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-1.5 pr-3 text-right tabular-nums">{row.meanP90.toFixed(1)}°C</td>
                                        <td className="hidden py-1.5 pr-3 text-right tabular-nums md:table-cell">
                                            {row.treeCoverPct.toFixed(1)}%
                                        </td>
                                        <td className="hidden py-1.5 text-right text-[#999] tabular-nums lg:table-cell">
                                            {row.readCount} of {row.barangayCount}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <p className="mt-4 max-w-[75ch] text-[12px] leading-relaxed text-[#999]">
                        Peak surface temp is the average of each barangay's 90th-percentile reading
                        from 1 km satellite pixels
                        {periods.size === 1 ? `, ${[...periods][0]}` : '; snapshot dates differ between places'}.
                        Percentages are of residents in barangays with a reading (WorldPop 2020). Tree
                        cover is ESA WorldCover 2021. A screening comparison, not a health-risk estimate.
                    </p>
                </>
            )}
        </BentoCard>
    );
}
