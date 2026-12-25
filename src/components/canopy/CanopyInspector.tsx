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

interface CanopyInspectorProps {
    snapshot: HotspotSnapshot;
    row: SnapshotBarangay | null;
    years: number[];
    baseYear: number;
    compareYear: number;
}

const ACTION_LINK =
    'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] border border-white/[.14] bg-white/5 px-[13px] text-[12.5px] font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-white/9';

export default function CanopyInspector({
    snapshot,
    row,
    years,
    baseYear,
    compareYear,
}: CanopyInspectorProps) {
    if (!row) {
        return (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-white/10 bg-white/[.02] px-6 text-center">
                <i
                    className="fa-solid fa-tree text-[20px] text-[#777]"
                    aria-hidden="true"
                ></i>
                <p className="text-[13px] font-semibold text-[#ddd]">
                    Select a barangay
                </p>
                <p className="max-w-[38ch] text-[12px] leading-[1.6] text-[#888]">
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
    const ariaValues = years
        .map((year) => {
            const value = getCanopyValue(row, year);
            return `${year}: ${value != null ? `${value.toFixed(1)}%` : 'unavailable'}`;
        })
        .join(', ');
    const rec = snapshot.recommendations.find(
        (item) => String(item.psgc) === String(row.psgc),
    );
    const slug = hotspotSlug(snapshot.meta.city);

    return (
        <div className="flex h-full flex-col" aria-live="polite">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h4 className="text-[17px] font-semibold leading-tight text-white">
                        {row.name}
                    </h4>
                    <p className="mt-1 text-[11.5px] text-[#888]">
                        {snapshot.meta.city} · PSGC {row.psgc}
                    </p>
                </div>
                {row.severity ? (
                    <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[.06em] ${SEVERITY_BADGES[row.severity]}`}
                    >
                        <span
                            className={`h-1.5 w-1.5 rounded-full ${SEVERITY_DOTS[row.severity]}`}
                            aria-hidden="true"
                        ></span>
                        {row.severity}
                    </span>
                ) : (
                    <span className="inline-flex shrink-0 items-center rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[.06em] text-[#999]">
                        Below threshold
                    </span>
                )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-white/8 py-4">
                <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-[.09em] text-[#999]">
                        Canopy proxy {compareYear}
                    </span>
                    <strong className="mt-1 block text-[18px] font-semibold tabular-nums text-white">
                        {compareValue != null ? `${compareValue.toFixed(1)}%` : '—'}
                    </strong>
                </div>
                <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-[.09em] text-[#999]">
                        Proxy change {baseYear}→{compareYear}
                    </span>
                    <strong
                        className={`mt-1 block text-[18px] font-semibold tabular-nums ${
                            change == null
                                ? 'text-[#888]'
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
                    <span className="block text-[10.5px] font-semibold uppercase tracking-[.09em] text-[#999]">
                        WorldCover {referenceYear} ref
                    </span>
                    <strong className="mt-1 block text-[13.5px] font-semibold tabular-nums text-[#ddd]">
                        {row.tree_cover_pct.toFixed(1)}%
                    </strong>
                </div>
                <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-[.09em] text-[#999]">
                        Residents exposed
                    </span>
                    <strong className="mt-1 block text-[13.5px] font-semibold tabular-nums text-[#ddd]">
                        {formatPopulation(row.population)}
                    </strong>
                </div>
            </div>

            <section className="mt-4">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                    <h5 className="text-[11px] font-semibold uppercase tracking-[.09em] text-[#999]">
                        Annual canopy proxy
                    </h5>
                    <span className="text-[10.5px] text-[#777]">
                        {years[0]}–{years[years.length - 1]}
                    </span>
                </div>
                <div
                    role="img"
                    aria-label={`Canopy cover proxy for ${row.name} by year: ${ariaValues}`}
                    className="flex h-[112px] items-end gap-1.5 rounded-[12px] border border-white/6 bg-white/[.02] px-2.5 pb-2 pt-2.5"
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
                            <div
                                key={year}
                                className="flex h-full min-w-0 flex-1 flex-col justify-end"
                                title={`${year}: ${
                                    value != null
                                        ? `${value.toFixed(1)}% canopy proxy`
                                        : 'unavailable'
                                }`}
                            >
                                <span
                                    className={`w-full rounded-t-[4px] transition-[height] duration-200 motion-reduce:transition-none ${
                                        value == null
                                            ? 'bg-white/5'
                                            : selectedYear
                                              ? year === compareYear
                                                  ? 'bg-mint'
                                                  : 'bg-[#ffb03a]'
                                              : 'bg-mint/35'
                                    }`}
                                    style={{ height: `${height}%` }}
                                />
                            </div>
                        );
                    })}
                </div>
                <div
                    className="mt-1.5 grid text-center text-[9.5px] tabular-nums text-[#777]"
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
                                    ? 'font-semibold text-[#bbb]'
                                    : ''
                            }
                        >
                            {String(year).slice(2)}
                        </span>
                    ))}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[#888]">
                    Amber = baseline year, mint = comparison year. Values are
                    Sentinel-2 dry-season proxy estimates, not verified canopy
                    loss or growth.
                </p>
            </section>

            <section className="mt-4 border-t border-white/8 pt-3">
                <h5 className="text-[11px] font-semibold uppercase tracking-[.09em] text-[#999]">
                    Heat overlap
                </h5>
                {row.p90_lst != null ? (
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#ccc]">
                        <strong className="font-semibold text-white">
                            {row.p90_lst.toFixed(1)}°C p90
                        </strong>{' '}
                        surface temperature
                        {row.severity ? ` · ${row.severity} hotspot` : ' · below threshold'}
                        {row.priority ? ' · priority area' : ''}.
                    </p>
                ) : (
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#888]">
                        No valid clear-sky land-surface reading for this snapshot.
                    </p>
                )}
                {rec ? (
                    <p className="mt-2 text-[12px] leading-relaxed text-[#999]">
                        <i
                            className="fa-solid fa-seedling mr-1.5 text-[11px] text-mint"
                            aria-hidden="true"
                        ></i>
                        Recommended:{' '}
                        <strong className="font-medium text-[#ddd]">{rec.action}</strong>
                        . {rec.note}
                    </p>
                ) : null}
            </section>

            <div className="mt-auto flex flex-wrap gap-2 border-t border-white/8 pt-4">
                <Link
                    to={`/heatmap?city=${slug}&barangay=${row.psgc}`}
                    className={ACTION_LINK}
                >
                    <i className="fa-solid fa-map-location-dot text-[12px]" aria-hidden="true"></i>
                    View on heat map
                </Link>
                <Link to="/mitigation" className={ACTION_LINK}>
                    <i className="fa-solid fa-seedling text-[12px]" aria-hidden="true"></i>
                    Mitigation
                </Link>
            </div>
        </div>
    );
}
