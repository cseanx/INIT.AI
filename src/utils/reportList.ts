import type { Report } from '../types';

export type ReportVerificationFilter =
    | 'all'
    | 'verified'
    | 'outdated'
    | 'unverified'
    | 'unknown';
export type ReportStatusFilter = 'all' | 'ready' | 'processing';
export type ReportSortField =
    | 'created'
    | 'title'
    | 'period'
    | 'status'
    | 'verification';
export type ReportSortDirection = 'asc' | 'desc';

export interface ReportSort {
    field: ReportSortField;
    direction: ReportSortDirection;
}

export type ReportVerificationState = Exclude<ReportVerificationFilter, 'all'>;

export interface ReportCounts {
    /** Counts for each verification option after applying search + status. */
    verification: Record<ReportVerificationFilter, number>;
    /** Counts for each status option after applying search + verification. */
    status: Record<ReportStatusFilter, number>;
}

export const DEFAULT_REPORT_SORT: ReportSort = {
    field: 'created',
    direction: 'desc',
};
export const REPORT_PAGE_SIZES = [5, 10, 25] as const;
export const DEFAULT_REPORT_PAGE_SIZE = 5;

const VERIFICATION_VALUES: readonly ReportVerificationFilter[] = [
    'all',
    'verified',
    'outdated',
    'unverified',
    'unknown',
];
const STATUS_VALUES: readonly ReportStatusFilter[] = ['all', 'ready', 'processing'];
const SORT_FIELDS: readonly ReportSortField[] = [
    'created',
    'title',
    'period',
    'status',
    'verification',
];

export function parseReportVerificationFilter(
    raw: string | null,
): ReportVerificationFilter {
    return raw && (VERIFICATION_VALUES as readonly string[]).includes(raw)
        ? (raw as ReportVerificationFilter)
        : 'all';
}

export function parseReportStatusFilter(raw: string | null): ReportStatusFilter {
    return raw && (STATUS_VALUES as readonly string[]).includes(raw)
        ? (raw as ReportStatusFilter)
        : 'all';
}

export function parseReportPageSize(raw: string | null): number {
    const value = Number(raw);
    return (REPORT_PAGE_SIZES as readonly number[]).includes(value)
        ? value
        : DEFAULT_REPORT_PAGE_SIZE;
}

export function parseReportSort(raw: string | null): ReportSort {
    if (!raw) return DEFAULT_REPORT_SORT;
    const [field, direction] = raw.split(':');
    if (
        field &&
        (SORT_FIELDS as readonly string[]).includes(field) &&
        (direction === 'asc' || direction === 'desc')
    ) {
        return {
            field: field as ReportSortField,
            direction,
        };
    }
    return DEFAULT_REPORT_SORT;
}

/** URL-friendly sort value; null means the default sort and can be omitted. */
export function reportSortToParam(sort: ReportSort): string | null {
    if (
        sort.field === DEFAULT_REPORT_SORT.field &&
        sort.direction === DEFAULT_REPORT_SORT.direction
    ) {
        return null;
    }
    return `${sort.field}:${sort.direction}`;
}

/** Crisp, factual verification state for a report row. A failed lookup is
 *  never collapsed into "Unverified" — it is explicitly unknown. */
export function reportVerificationState(report: Report): ReportVerificationState {
    if (report.attestationLookupFailed) return 'unknown';
    if (report.attestedCurrent) return 'verified';
    if ((report.attestationCount ?? 0) > 0) return 'outdated';
    return 'unverified';
}

/** Free-text match across the fields a report shows in the list. */
export function matchesReportSearch(report: Report, rawTerm: string): boolean {
    const term = rawTerm.trim().toLowerCase();
    if (!term) return true;
    return [
        report.title,
        report.type,
        report.preparedBy,
        report.ownerName,
        report.city,
        report.coverage,
        report.area,
        reportScopeText(report),
        report.date,
        report.status,
        ...(report.datasets ?? []),
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term);
}

function reportScopeText(report: Report): string {
    return [report.city, report.coverage, report.area].filter(Boolean).join(' · ');
}

export function filterReportsByCity(
    reports: Report[],
    city: string,
    allCities: boolean,
): Report[] {
    if (allCities) return reports;
    return reports.filter((report) => report.city === city);
}

export function filterReportsByStatus(
    reports: Report[],
    status: ReportStatusFilter,
): Report[] {
    return status === 'all' ? reports : reports.filter((report) => report.status === status);
}

export function filterReportsByVerification(
    reports: Report[],
    verification: ReportVerificationFilter,
): Report[] {
    if (verification === 'all') return reports;
    return reports.filter(
        (report) => reportVerificationState(report) === verification,
    );
}

/**
 * Faceted counts: each group is counted against the *other* active filters so
 * the numbers never promise results the next click cannot produce.
 */
export function computeReportCounts(
    reports: Report[],
    search: string,
    verification: ReportVerificationFilter,
    status: ReportStatusFilter,
): ReportCounts {
    const searched = reports.filter((report) => matchesReportSearch(report, search));
    const verificationPool = filterReportsByStatus(searched, status);
    const statusPool = filterReportsByVerification(searched, verification);

    const verificationCounts: Record<ReportVerificationFilter, number> = {
        all: verificationPool.length,
        verified: 0,
        outdated: 0,
        unverified: 0,
        unknown: 0,
    };
    for (const report of verificationPool) {
        verificationCounts[reportVerificationState(report)] += 1;
    }

    const statusCounts: Record<ReportStatusFilter, number> = {
        all: statusPool.length,
        ready: 0,
        processing: 0,
    };
    for (const report of statusPool) {
        if (report.status === 'processing') statusCounts.processing += 1;
        else statusCounts.ready += 1;
    }

    return { verification: verificationCounts, status: statusCounts };
}

function parseDateTimestamp(value: string | null | undefined): number {
    if (!value) return 0;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function reportCreatedTimestamp(report: Report): number {
    return (
        parseDateTimestamp(report.generatedAt) ||
        parseDateTimestamp(report.date) ||
        0
    );
}

function reportPeriodTimestamp(report: Report): number {
    return (
        parseDateTimestamp(report.periodEnd) ||
        parseDateTimestamp(report.periodStart) ||
        parseDateTimestamp(report.date) ||
        0
    );
}

function statusRank(status: Report['status']): number {
    return status === 'ready' ? 0 : 1;
}

function verificationRank(report: Report): number {
    switch (reportVerificationState(report)) {
        case 'verified':
            return 0;
        case 'outdated':
            return 1;
        case 'unverified':
            return 2;
        default:
            return 3;
    }
}

/** Sort local drafts and remote reports as one consistent list. */
export function sortReports(reports: Report[], sort: ReportSort): Report[] {
    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...reports].sort((a, b) => {
        let result = 0;
        switch (sort.field) {
            case 'created':
                result = reportCreatedTimestamp(a) - reportCreatedTimestamp(b);
                break;
            case 'title':
                result = a.title.localeCompare(b.title, undefined, {
                    sensitivity: 'base',
                });
                break;
            case 'period':
                result = reportPeriodTimestamp(a) - reportPeriodTimestamp(b);
                break;
            case 'status':
                result = statusRank(a.status) - statusRank(b.status);
                break;
            case 'verification':
                result = verificationRank(a) - verificationRank(b);
                break;
        }
        if (result !== 0) return result * direction;
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    });
}
