import type { HotspotSnapshot, Report } from '../types';

const CSV_HEADERS = [
    'Report',
    'Report Type',
    'City',
    'Coverage',
    'Area',
    'Period Start',
    'Period End',
    'Snapshot Hash',
    'Barangay',
    'PSGC',
    'P90 LST (°C)',
    'Mean LST (°C)',
    'Tree Cover 2021 Reference (%)',
    'Canopy Proxy Baseline Year',
    'Canopy Proxy Baseline (%)',
    'Canopy Proxy Latest Year',
    'Canopy Proxy Latest (%)',
    'Canopy Proxy Change (pp)',
    'Population (WorldPop 2020)',
    'Built-up (%)',
    'Severity',
    'Priority Hotspot',
    'Valid Pixel (%)',
    'Valid Pixels',
    'Sample Confidence',
    'Driver',
];

function csvCell(value: unknown): string {
    if (value == null) return '';
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function numberCell(value: number | null | undefined, digits = 1): string {
    return value == null || !Number.isFinite(value) ? '' : value.toFixed(digits);
}

/** Filename safe across platforms, e.g. `heat-assessment-quezon-city-2026-12-03.csv`. */
export function reportCsvFilename(report: Report): string {
    const title = report.title?.trim() ?? '';
    const city = report.city?.trim() ?? '';
    // Avoid repeating the city when the title already names it.
    const includeCity =
        Boolean(city) && !title.toLowerCase().includes(city.toLowerCase());
    const base = [title, includeCity ? city : ''].filter(Boolean).join(' ') || 'initai-report';
    const slug = base
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64);
    const period = report.snapshotPeriodStart ?? report.periodStart ?? '';
    return `${slug || 'initai-report'}${period ? `-${period}` : ''}.csv`;
}

/** Barangay-level CSV from the exact pinned snapshot shown in the report. */
export function buildReportCsv(report: Report, snapshot: HotspotSnapshot): string {
    const periodStart = snapshot.meta.period_start;
    const periodEnd = snapshot.meta.period_end;
    const snapshotHash = snapshot.meta.snapshot_hash ?? report.snapshotHash ?? '';
    const series = snapshot.summary.canopy_series;
    const baselineYear = series?.baseline_year ?? 2021;
    const latestYear = series?.latest_year ?? 2026;
    const proxyValue = (
        barangay: HotspotSnapshot['barangays'][number],
        year: number,
    ): number | null => {
        const value = barangay.canopy_years?.[String(year)];
        return typeof value === 'number' && Number.isFinite(value) ? value : null;
    };
    const rows = [...snapshot.barangays]
        .sort((a, b) => {
            const ap = a.p90_lst;
            const bp = b.p90_lst;
            if (ap == null && bp == null) return a.name.localeCompare(b.name);
            if (ap == null) return 1;
            if (bp == null) return -1;
            return bp - ap || a.name.localeCompare(b.name);
        })
        .map((barangay) => [
            report.title,
            report.type,
            report.city ?? snapshot.meta.city,
            report.coverage ?? '',
            report.area ?? '',
            periodStart,
            periodEnd,
            snapshotHash,
            barangay.name,
            barangay.psgc,
            numberCell(barangay.p90_lst),
            numberCell(barangay.mean_lst ?? barangay.temp),
            numberCell(barangay.tree_cover_pct ?? barangay.canopy),
            series ? baselineYear : '',
            numberCell(proxyValue(barangay, baselineYear)),
            series ? latestYear : '',
            numberCell(proxyValue(barangay, latestYear)),
            numberCell(barangay.canopy_proxy_change_pp),
            barangay.population ?? '',
            numberCell(barangay.built_pct),
            barangay.severity ?? 'below-threshold',
            barangay.priority ? 'Yes' : 'No',
            numberCell(barangay.valid_pixel_pct),
            barangay.valid_pixels,
            barangay.sample_confidence,
            barangay.driver,
        ]);

    return [CSV_HEADERS, ...rows]
        .map((row) => row.map(csvCell).join(','))
        .join('\r\n')
        .concat('\r\n');
}

/** Trigger a browser download for UTF-8 CSV (BOM included for spreadsheet apps). */
export function downloadCsvFile(filename: string, csv: string): void {
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Give the browser time to commit the blob download before revoking it;
    // revoking synchronously can cancel the download in Chromium.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
