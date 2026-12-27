import { memo } from 'react';
import InfoPopover from '../common/InfoPopover';
import type { StatCardData } from '../../types';
import { TREND_TONES } from '../../utils/toneClasses';

/**
 * Compact four-metric strip inside the Explorer panel. Replaces full stat
 * cards so the map stays above the fold on desktop and mobile.
 */
function CanopyMetricStrip({ stats }: { stats: StatCardData[] }) {
    return (
        <div className="grid grid-cols-2 gap-x-5 gap-y-4 border-y border-white/8 py-3.5 sm:grid-cols-4">
            {stats.map((stat) => (
                <div key={stat.label} className="min-w-0">
                    <div className="flex min-w-0 items-start gap-1.5 text-[12px] font-medium leading-snug text-[#999]">
                        <i
                            className={`fa-solid ${stat.icon} mt-[2px] text-[12px] text-[#888]`}
                            aria-hidden="true"
                        ></i>
                        <span className="min-w-0">{stat.label}</span>
                        {stat.info ? (
                            <InfoPopover
                                label={`About ${stat.label}`}
                                title={stat.label}
                            >
                                {stat.info}
                            </InfoPopover>
                        ) : null}
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="text-[24px] font-semibold leading-none tracking-[-.01em] tabular-nums text-white sm:text-[26px]">
                            {stat.value}
                        </span>
                        {stat.valueSuffix ? (
                            <span className="text-[12.5px] font-medium text-[#999]">
                                {stat.valueSuffix.trim()}
                            </span>
                        ) : null}
                    </div>
                    <div
                        className={`mt-1.5 flex items-start gap-[6px] text-[12px] leading-snug ${TREND_TONES[stat.trendTone]}`}
                    >
                        <i
                            className={`fa-solid ${stat.trendIcon} mt-[2px] text-[12px]`}
                            aria-hidden="true"
                        ></i>
                        <span className="min-w-0">
                            <span className="font-medium">{stat.trend}</span>
                            {stat.trendNote ? (
                                <span className="font-normal text-[#888]">
                                    {' '}
                                    {stat.trendNote}
                                </span>
                            ) : null}
                        </span>
                    </div>
                </div>
            ))}
        </div>
    );
}

export default memo(CanopyMetricStrip);
