import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HotspotSnapshot, SnapshotBarangay } from '../../types';
import { hotspotSlug } from '../../services/api';
import {
    formatCanopyChange,
    formatPopulation,
} from '../../utils/decisionData';
import { getCanopyValue } from '../../utils/canopySeries';
import {
    SEVERITY_BADGES,
    SEVERITY_DOTS,
} from '../../utils/toneClasses';
import InfoPopover from '../common/InfoPopover';

interface CanopyInspectorProps {
    snapshot: HotspotSnapshot;
    row: SnapshotBarangay | null;
    years: number[];
    baseYear: number;
    compareYear: number;
}

const ACTION_LINK =
    'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] border border-white/[.14] bg-white/5 px-[13px] text-[12.5px] font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-white/9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[36px]';

function CanopyInspector({
    snapshot,
    row,
    years,
    baseYear,
    compareYear,
}: CanopyInspectorProps) {
    const [activeYear, setActiveYear] = useState<number | null>(null);
    const [showValues, setShowValues] = useState(false);

    if (!row) {
        return (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-2 border-y border-dashed border-white/10 px-6 py-10 text-center">
                <i
                    className="fa-solid fa-tree text-[20px] text-[#888]"
                    aria-hidden="true"
                ></i>
                <p className="text-[13px] font-semibold text-[#ddd]">
                    Select a barangay
                </p>
                <p className="max-w-[38ch] text-[12.5px] leading-[1.6] text-[#999]">
                    Click a barangay on the map or choose a row in the table to
                    inspect its annual canopy proxy series and heat overlap.
                </p>
            </div>
        );
    }

    const baseValue = getCanopyValue(row, baseYear);
    const compareValue = getCanopyValue(row, compareYear);
    const change =
        baseValue != null && compareValue != null
            ? Math.round((compareValue - baseValue) * 10) / 10
            : null;
    const series = snapshot.summary.canopy_series;
    const referenceYear = series?.reference.year ?? 2021;
    const maxSeriesValue = Math.max(
        10,
        ...years.map((year) => getCanopyValue(row, year) ?? 0),
    );
    const rec = snapshot.recommendations.find(
        (item) => String(item.psgc) === String(row.psgc),
    );
    const slug = hotspotSlug(snapshot.meta.city);
    const statusLabel =
        change == null
            ? 'No proxy comparison'
            : change < 0
              ? 'Proxy loss'
              : change > 0
                ? 'Proxy gain'
                : 'No proxy change';
    const statusClass =
        change == null
            ? 'border-white/10 bg-white/[.04] text-[#bbb]'
            : change < 0
              ? 'border-[#ff5577]/30 bg-[#ff5577]/10 text-[#ff7a94]'
              : change > 0
                ? 'border-mint/40 bg-mint/5 text-mint'
                : 'border-white/10 bg-white/[.04] text-[#bbb]';
    const activeValue =
        activeYear != null ? getCanopyValue(row, activeYear) : baseValue;
    const readoutYear = activeYear ?? baseYear;
    const liveSummary = `${row.name} selected. Canopy proxy ${compareYear}: ${
        compareValue != null ? `${compareValue.toFixed(1)} percent` : 'unavailable'
    }. Change ${baseYear} to ${compareYear}: ${formatCanopyChange(change)}. Heat: ${
        row.severity ? `${row.severity} hotspot` : 'below threshold'
    }.`;
    const mitigationHref = `/mitigation?city=${encodeURIComponent(slug)}&barangay=${encodeURIComponent(row.psgc)}`;

    return (
        <div className="flex h-full flex-col">
            <span className="sr-only" role="status" aria-live="polite">
                {liveSummary}
            </span>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-[17px] font-semibold leading-tight text-white">
                        {row.name}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#999]">
                        {snapshot.meta.city} · PSGC {row.psgc}
                    </p>
                </div>
                <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[12px] font-semibold ${statusClass}`}
                >
                    {statusLabel}
                </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-white/8 py-4">
                <div>
                    <span className="block text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                        Canopy proxy {compareYear}
                    </span>
                    <strong className="mt-1 block text-[18px] font-semibold tabular-nums text-white">
                        {compareValue != null ? `${compareValue.toFixed(1)}%` : '—'}
                    </strong>
                </div>
                <div>
                    <span className="block text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                        Proxy change {baseYear}→{compareYear}
                    </span>
                    <strong
                        className={`mt-1 block text-[18px] font-semibold tabular-nums ${
                            change == null
                                ? 'text-[#999]'
                                : change < 0
                                  ? 'text-[#ff5577]'
                                  : change > 0
                                    ? 'text-mint'
                                    : 'text-[#ccc]'
                        }`}
                    >
                        {formatCanopyChange(change)}
                    </strong>
                </div>
                <div>
                    <span className="block text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                        WorldCover {referenceYear} ref
                    </span>
                    <strong className="mt-1 block text-[14px] font-semibold tabular-nums text-[#ddd]">
                        {row.tree_cover_pct.toFixed(1)}%
                    </strong>
                </div>
                <div>
                    <span className="flex items-center gap-1 text-[12px] font-semibold uppercase tracking-[.07em] text-[#999]">
                        Residents exposed
                        <InfoPopover
                            label="About residents exposed"
                            title="Residents exposed"
                        >
                            WorldPop 2020 population estimate for this barangay.
                            Exposure counts residents living in the area; it is not
                            a health-risk estimate.
                        </InfoPopover>
                    </span>
                    <strong className="mt-1 block text-[14px] font-semibold tabular-nums text-[#ddd]">
                        {formatPopulation(row.population)}
                    </strong>
                    <span className="mt-0.5 block text-[12px] leading-snug text-[#888]">
                        WorldPop 2020 · not a health-risk estimate
                    </span>
                </div>
            </div>

            <section className="mt-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                        Annual canopy proxy
                    </h4>
                    <button
                        type="button"
                        onClick={() => setShowValues((value) => !value)}
                        aria-expanded={showValues}
                        className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[8px] px-2 text-[12px] font-medium text-[#bbb] transition hover:bg-white/[.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-[32px]"
                    >
                        {showValues ? 'Hide values' : 'Show values'}
                    </button>
                </div>
                <div className="flex gap-2.5 border-y border-white/8 py-3">
                    <div
                        className="flex h-[112px] flex-col justify-between text-right text-[12px] tabular-nums text-[#888]"
                        aria-hidden="true"
                    >
                        <span>{Math.round(maxSeriesValue)}%</span>
                        <span>0%</span>
                    </div>
                    <div className="min-w-0 flex-1">
                        <div
                            role="group"
                            aria-label={`Canopy cover proxy for ${row.name} by year. Focus or tap a bar to read its value.`}
                            className="flex h-[112px] items-end gap-1"
                        >
                            {years.map((year) => {
                                const value = getCanopyValue(row, year);
                                const height =
                                    value != null
                                        ? Math.max(3, (value / maxSeriesValue) * 100)
                                        : 0;
                                const selectedYear =
                                    year === baseYear || year === compareYear;
                                return (
                                    <button
                                        key={year}
                                        type="button"
                                        onFocus={() => setActiveYear(year)}
                                        onMouseEnter={() => setActiveYear(year)}
                                        onBlur={() =>
                                            setActiveYear((current) =>
                                                current === year ? null : current,
                                            )
                                        }
                                        onMouseLeave={() =>
                                            setActiveYear((current) =>
                                                current === year ? null : current,
                                            )
                                        }
                                        onClick={() => setActiveYear(year)}
                                        aria-label={
                                            value != null
                                                ? `${year}: ${value.toFixed(1)} percent canopy proxy`
                                                : `${year}: no clear observation`
                                        }
                                        aria-pressed={activeYear === year}
                                        className="group flex h-full min-w-0 flex-1 cursor-pointer flex-col justify-end rounded-t-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                                    >
                                        {value != null ? (
                                            <span
                                                className={`w-full rounded-t-[4px] transition-[height] duration-200 motion-reduce:transition-none ${
                                                    selectedYear
                                                        ? year === compareYear
                                                            ? 'bg-mint'
                                                            : 'bg-gold'
                                                        : 'bg-mint/35'
                                                }`}
                                                style={{ height: `${height}%` }}
                                            />
                                        ) : (
                                            <span className="mb-[2px] block h-[3px] w-full rounded-full border border-dashed border-white/30" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                        <div
                            className="mt-1.5 grid text-center text-[12px] tabular-nums text-[#888]"
                            style={{
                                gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))`,
                            }}
                            aria-hidden="true"
                        >
                            {years.map((year) => (
                                <span
                                    key={year}
                                    className={
                                        year === baseYear || year === compareYear
                                            ? 'font-semibold text-[#ccc]'
                                            : ''
                                    }
                                >
                                    {year}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-[#bbb]">
                    {activeYear != null ? '' : 'Baseline '}
                    {readoutYear}:{' '}
                    <strong className="font-semibold tabular-nums text-white">
                        {activeValue != null
                            ? `${activeValue.toFixed(1)}%`
                            : 'Unavailable'}
                    </strong>
                    {activeYear == null
                        ? ' · Focus or tap a bar for any year.'
                        : ''}
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-[#888]">
                    <span className="font-medium text-gold">Gold</span> = baseline{' '}
                    {baseYear};{' '}
                    <span className="font-medium text-mint">mint</span> = comparison{' '}
                    {compareYear}.
                </p>
                {showValues ? (
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-white/6 pt-2 text-[12px] tabular-nums sm:grid-cols-4">
                        {years.map((year) => {
                            const value = getCanopyValue(row, year);
                            return (
                                <div
                                    key={year}
                                    className="flex items-baseline justify-between gap-2"
                                >
                                    <dt className="text-[#888]">{year}</dt>
                                    <dd className="font-medium text-[#ddd]">
                                        {value != null
                                            ? `${value.toFixed(1)}%`
                                            : 'Unavailable'}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                ) : null}
            </section>

            <section className="mt-4 border-t border-white/8 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                        Heat overlap
                    </h4>
                    {row.severity ? (
                        <span
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[.05em] ${SEVERITY_BADGES[row.severity]}`}
                        >
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${SEVERITY_DOTS[row.severity]}`}
                                aria-hidden="true"
                            ></span>
                            Heat: {row.severity} hotspot
                        </span>
                    ) : (
                        <span className="inline-flex shrink-0 items-center rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[.05em] text-[#bbb]">
                            Heat: below threshold
                        </span>
                    )}
                </div>
                {row.p90_lst != null ? (
                    <p className="mt-2 text-[12.5px] leading-relaxed text-[#ccc]">
                        <strong className="font-semibold text-white">
                            {row.p90_lst.toFixed(1)}°C
                        </strong>{' '}
                        90th-percentile (p90) land-surface temperature
                        {row.priority ? ' · priority area' : ''}.
                    </p>
                ) : (
                    <p className="mt-2 text-[12.5px] leading-relaxed text-[#888]">
                        No valid clear-sky land-surface reading for this snapshot.
                    </p>
                )}
                <p className="mt-1 text-[12px] leading-relaxed text-[#888]">
                    Heat status uses p90 land-surface temperature, not canopy.
                </p>
                {rec ? (
                    <p className="mt-2 max-w-[52ch] text-[12.5px] leading-relaxed text-[#999]">
                        <i
                            className="fa-solid fa-seedling mr-1.5 text-[12px] text-mint"
                            aria-hidden="true"
                        ></i>
                        Recommended:{' '}
                        <strong className="font-medium text-[#ddd]">
                            {rec.action}
                        </strong>
                        . {rec.note}
                    </p>
                ) : null}
            </section>

            <div className="mt-auto flex flex-wrap gap-2 border-t border-white/8 pt-4">
                <Link
                    to={`/heatmap?city=${slug}&barangay=${row.psgc}`}
                    className={ACTION_LINK}
                >
                    <i
                        className="fa-solid fa-map-location-dot text-[12px]"
                        aria-hidden="true"
                    ></i>
                    View on heat map
                </Link>
                <Link to={mitigationHref} className={ACTION_LINK}>
                    <i className="fa-solid fa-seedling text-[12px]" aria-hidden="true"></i>
                    Mitigation
                </Link>
            </div>
        </div>
    );
}

export default memo(CanopyInspector);
