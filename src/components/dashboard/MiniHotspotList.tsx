import { Link } from 'react-router-dom';
import type { Barangay } from '../../types';
import { formatPopulation } from '../../utils/decisionData';
import { SEVERITY_BADGES, SEVERITY_DOTS } from '../../utils/toneClasses';

export default function MiniHotspotList({
    hotspots,
    startRank = 1,
}: {
    hotspots: Barangay[];
    startRank?: number;
}) {
    return (
        <ol className="flex flex-col divide-y divide-white/6">
            {hotspots.map((hotspot, index) => (
                <li key={hotspot.name}>
                    <Link
                        to={`/hotspots?q=${encodeURIComponent(hotspot.name)}`}
                        className="group flex min-h-[56px] items-center gap-3 rounded-[12px] px-2 py-3 transition duration-150 hover:bg-white/[.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:px-3"
                    >
                        <span className="w-5 shrink-0 text-center text-[11px] font-semibold tabular-nums text-[#777]">
                            {startRank + index}
                        </span>
                        <span
                            className={`h-[10px] w-[10px] shrink-0 rounded-full ${SEVERITY_DOTS[hotspot.severity]}`}
                            aria-hidden="true"
                        ></span>
                        <span className="min-w-0 flex-1">
                            <span className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-x-3">
                                <strong className="truncate text-[13.5px] font-semibold text-white">
                                    {hotspot.name}
                                </strong>
                                <span className="flex shrink-0 items-center gap-2">
                                    <span className="sr-only">
                                        {hotspot.severity} hotspot,{' '}
                                    </span>
                                    {hotspot.population != null ? (
                                        <span
                                            className="text-[11px] tabular-nums text-[#888]"
                                            title="Residents in this barangay (WorldPop 2020 estimate)"
                                        >
                                            {formatPopulation(hotspot.population, {
                                                compact: true,
                                            })}{' '}
                                            residents
                                            <span className="sr-only">
                                                {' '}
                                                (WorldPop 2020 estimate)
                                            </span>
                                        </span>
                                    ) : null}
                                    <span
                                        className={`rounded-full px-2.5 py-[4px] text-[13px] font-bold tabular-nums ${SEVERITY_BADGES[hotspot.severity]}`}
                                    >
                                        {hotspot.temp.toFixed(1)}°C
                                    </span>
                                </span>
                            </span>
                            <span className="mt-0.5 block truncate text-[11.5px] text-[#888]">
                                {hotspot.driver}
                            </span>
                        </span>
                        <i
                            className="fa-solid fa-chevron-right shrink-0 text-[10.5px] text-[#666] transition duration-150 group-hover:translate-x-0.5 group-hover:text-white"
                            aria-hidden="true"
                        ></i>
                    </Link>
                </li>
            ))}
        </ol>
    );
}
