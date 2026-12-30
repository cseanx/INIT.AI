import { memo, useMemo } from 'react';
import type {
    CanopySeriesSummary,
    HotspotSnapshot,
    HotspotSummary,
} from '../../types';
import Card from '../common/Card';
import PanelHead from '../common/PanelHead';
import InfoPopover from '../common/InfoPopover';
import CanopyMethodCaveats from './CanopyMethodCaveats';

interface CanopyValidationCardProps {
    snapshot: HotspotSnapshot;
    series: CanopySeriesSummary;
    summary: HotspotSummary | null;
}

function CanopyValidationCard({
    snapshot,
    series,
    summary,
}: CanopyValidationCardProps) {
    const yearDetails = series.year_details ?? [];
    const sceneMin = yearDetails.length
        ? Math.min(...yearDetails.map((detail) => detail.scenes))
        : null;
    const sceneMax = yearDetails.length
        ? Math.max(...yearDetails.map((detail) => detail.scenes))
        : null;
    const validationMetrics = useMemo(
        () => [
            {
                label: 'Pixel F1',
                info: 'Harmonic mean of precision and recall for the 2021 thresholded proxy canopy mask compared with WorldCover tree pixels. Range 0–1; higher is better.',
                value:
                    series.validation.f1 != null
                        ? series.validation.f1.toFixed(3)
                        : '—',
            },
            {
                label: 'Precision',
                info: 'Share of proxy canopy pixels that are WorldCover tree pixels in 2021. Range 0–1; higher is better.',
                value:
                    series.validation.precision != null
                        ? series.validation.precision.toFixed(3)
                        : '—',
            },
            {
                label: 'Recall',
                info: 'Share of WorldCover 2021 tree pixels captured by the 2021 proxy canopy mask. Range 0–1; higher is better.',
                value:
                    series.validation.recall != null
                        ? series.validation.recall.toFixed(3)
                        : '—',
            },
            {
                label: 'Barangay MAE',
                info: 'Mean absolute difference between 2021 proxy and WorldCover 2021 tree-cover percentages across barangays in the active pilot area, in percentage points (pp). Lower is closer.',
                value:
                    series.validation.mae_pp != null
                        ? `${series.validation.mae_pp.toFixed(1)} pp`
                        : '—',
            },
            {
                label: 'Mean bias',
                info: 'Average signed difference (proxy minus reference) in percentage points. Positive means the proxy runs above WorldCover; negative means below.',
                value:
                    series.validation.bias_pp != null
                        ? `${series.validation.bias_pp >= 0 ? '+' : '−'}${Math.abs(series.validation.bias_pp).toFixed(1)} pp`
                        : '—',
            },
            {
                label: 'Correlation',
                info: 'Pearson correlation (r) between 2021 proxy and WorldCover 2021 tree-cover percentages across barangays in the active pilot area. Range −1 to 1; 1 is a perfect positive match.',
                value:
                    series.validation.correlation != null
                        ? `r = ${series.validation.correlation.toFixed(2)}`
                        : '—',
            },
        ],
        [series],
    );

    return (
        <Card>
            <PanelHead
                level={2}
                title="Proxy Validation & Method"
                actions={
                    <span className="rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-[12px] text-[#999]">
                        Pilot-wide · 2021 check
                    </span>
                }
            />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
                <div className="min-w-0">
                    <h3 className="text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                        Validation against ESA WorldCover 2021 v200
                    </h3>
                    <dl className="mt-2 grid grid-cols-2 gap-x-6 border-t border-white/8 sm:grid-cols-3">
                        {validationMetrics.map((metric) => (
                            <div
                                key={metric.label}
                                className="border-b border-white/6 py-3"
                            >
                                <dt className="text-[12px] font-medium uppercase tracking-[.06em] text-[#999]">
                                    <span className="flex items-center gap-1">
                                        {metric.label}
                                        <InfoPopover
                                            label={`About ${metric.label}`}
                                            title={metric.label}
                                        >
                                            {metric.info}
                                        </InfoPopover>
                                    </span>
                                </dt>
                                <dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-white">
                                    {metric.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <p className="mt-3 max-w-[52ch] text-[12.5px] leading-relaxed text-[#888] text-pretty">
                        Pixel metrics compare the 2021 thresholded proxy mask
                        (Normalized Difference Vegetation Index ≥{' '}
                        {series.threshold.toFixed(2)}) against WorldCover tree
                        pixels; barangay metrics compare 2021 proxy and WorldCover
                        tree-cover percentages across{' '}
                        {series.validation.valid_barangays?.toLocaleString() ?? '—'}{' '}
                        barangays in this pilot area.
                    </p>
                    {series.baseline_mean_pct != null &&
                    summary?.canopy_mean_pct != null ? (
                        <p className="mt-2 max-w-[52ch] text-[12.5px] leading-relaxed text-[#999] text-pretty">
                            The area-weighted mean of barangay 2021 proxy values is{' '}
                            <strong className="font-semibold text-[#ddd]">
                                {series.baseline_mean_pct.toFixed(1)}%
                            </strong>{' '}
                            versus a{' '}
                            <strong className="font-semibold text-[#ddd]">
                                {summary.canopy_mean_pct.toFixed(1)}%
                            </strong>{' '}
                            mean of barangay WorldCover values. The threshold favors
                            recall, so proxy levels can run above the reference;
                            compare years within the proxy series. This mean is not
                            the citywide composition share in Land Cover Composition.
                        </p>
                    ) : null}
                </div>
                <div className="min-w-0 lg:border-l lg:border-white/8 lg:pl-6">
                    <h3 className="text-[12px] font-semibold uppercase tracking-[.08em] text-[#999]">
                        Annual observation coverage
                    </h3>
                    <ul className="mt-3 flex flex-wrap gap-2">
                        {yearDetails.map((detail) => {
                            const total =
                                summary?.barangay_count ??
                                snapshot.barangays.length;
                            const tiles = Object.entries(detail.tiles)
                                .map(([tile, count]) => `${tile} ×${count}`)
                                .join(', ');
                            return (
                                <li key={detail.year}>
                                    <InfoPopover
                                        label={`Observation coverage for ${detail.year}`}
                                        title={`${detail.year} observation coverage`}
                                        triggerText={`${detail.year} · ${detail.valid_barangays}/${total} · ${detail.scenes} scenes`}
                                    >
                                        {detail.valid_barangays} of {total} barangays
                                        with a clear observation · {detail.scenes}{' '}
                                        Sentinel-2 L2A scenes · {detail.season}
                                        {tiles ? ` · Tiles: ${tiles}` : ''}
                                    </InfoPopover>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="mt-3 max-w-[52ch] text-[12px] leading-relaxed text-[#888] text-pretty">
                        {sceneMin != null && sceneMax != null
                            ? `${sceneMin === sceneMax ? sceneMin : `${sceneMin}–${sceneMax}`} Sentinel-2 L2A scenes per year · Jan–May median NDVI · ${series.resolution_m} m grid.`
                            : `Jan–May median NDVI · ${series.resolution_m} m grid.`}
                    </p>
                </div>
            </div>
            <CanopyMethodCaveats snapshot={snapshot} series={series} />
        </Card>
    );
}

export default memo(CanopyValidationCard);
