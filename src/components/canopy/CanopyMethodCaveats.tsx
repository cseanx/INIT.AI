import { memo } from 'react';
import type { HotspotSnapshot } from '../../types';

interface CanopyMethodCaveatsProps {
    snapshot: HotspotSnapshot;
    series: NonNullable<HotspotSnapshot['summary']['canopy_series']>;
}

/**
 * Single consolidated disclosure for method, sources, and caveats. Other
 * sections keep one-line labels and link their definitions via InfoPopover
 * instead of repeating these paragraphs.
 */
function CanopyMethodCaveats({
    snapshot,
    series,
}: CanopyMethodCaveatsProps) {
    const exposureNote =
        snapshot.summary.exposure?.note ??
        snapshot.summary.exposure_note ??
        'Residents exposed uses a WorldPop 2020 population estimate and is not a health-risk estimate.';
    return (
        <details className="group mt-4 border-t border-white/8 pt-2">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 rounded-[8px] text-[12.5px] font-medium text-[#ccc] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[36px] [&::-webkit-details-marker]:hidden">
                <i
                    className="fa-solid fa-chevron-right text-[12px] text-[#888] transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
                    aria-hidden="true"
                ></i>
                Method &amp; caveats
            </summary>
            <div className="space-y-2.5 pb-1 pl-[20px] text-[12.5px] leading-relaxed text-[#999]">
                <p className="max-w-[52ch] text-pretty">{series.note}</p>
                <p className="max-w-[52ch] text-pretty">
                    Reference map: {series.reference.source} ({series.reference.tree_class})
                    {' '}stays the static reference for heat, hotspot, and priority metrics;
                    the Sentinel-2 proxy series is reported separately and never mixed into
                    one statistic.
                </p>
                <p className="max-w-[52ch] text-pretty">
                    Barangay-years without a clear dry-season observation are left
                    unavailable and never imputed. On the map they use a hatched
                    “No clear observation” fill; in tables and exports they stay blank.
                    Proxy version {series.method_version} · {series.resolution_m} m grid.
                </p>
                <p className="max-w-[52ch] text-pretty">{exposureNote}</p>
            </div>
        </details>
    );
}

export default memo(CanopyMethodCaveats);
