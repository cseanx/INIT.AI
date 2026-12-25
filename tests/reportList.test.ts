import { describe, expect, it } from 'vitest';
import type { Report } from '../src/types';
import {
    computeReportCounts,
    filterReportsByCity,
    filterReportsByVerification,
    matchesReportSearch,
    parseReportPageSize,
    parseReportSort,
    parseReportStatusFilter,
    parseReportVerificationFilter,
    reportSortToParam,
    reportVerificationState,
    sortReports,
} from '../src/utils/reportList';

function report(overrides: Partial<Report>): Report {
    return {
        id: 1,
        title: 'Quezon City Heat Brief',
        type: 'Heat Assessment',
        status: 'ready',
        date: 'Dec 20, 2026',
        area: null,
        city: 'Quezon City',
        coverage: 'Entire city',
        periodStart: '2026-12-03',
        periodEnd: '2026-12-10',
        preparedBy: 'Juan Dela Cruz',
        autoPriorityAreas: true,
        datasets: ['lst'],
        areas: [],
        sections: ['summary'],
        recommendations: '',
        avgSurfaceTemp: null,
        peakTemp: null,
        peakArea: null,
        criticalCount: null,
        highCount: null,
        moderateCount: null,
        avgCanopy: null,
        mitigationProjects: null,
        generatedAt: '2026-12-20T08:00:00Z',
        ownerId: 1,
        ownerName: 'Juan Dela Cruz',
        attestationCount: 0,
        attestedCurrent: false,
        ...overrides,
    };
}

describe('report list URL state helpers', () => {
    it('parses known filters and falls back to all for invalid values', () => {
        expect(parseReportVerificationFilter('verified')).toBe('verified');
        expect(parseReportVerificationFilter('unknown')).toBe('unknown');
        expect(parseReportVerificationFilter('bogus')).toBe('all');
        expect(parseReportVerificationFilter(null)).toBe('all');

        expect(parseReportStatusFilter('processing')).toBe('processing');
        expect(parseReportStatusFilter('bogus')).toBe('all');
    });

    it('parses only supported page sizes', () => {
        expect(parseReportPageSize('10')).toBe(10);
        expect(parseReportPageSize('25')).toBe(25);
        expect(parseReportPageSize('7')).toBe(5);
        expect(parseReportPageSize(null)).toBe(5);
    });

    it('parses and serializes sort state, omitting the default', () => {
        expect(parseReportSort(null)).toEqual({ field: 'created', direction: 'desc' });
        expect(parseReportSort('title:asc')).toEqual({ field: 'title', direction: 'asc' });
        expect(parseReportSort('bad:sideways')).toEqual({
            field: 'created',
            direction: 'desc',
        });
        expect(reportSortToParam({ field: 'created', direction: 'desc' })).toBeNull();
        expect(reportSortToParam({ field: 'verification', direction: 'asc' })).toBe(
            'verification:asc',
        );
    });
});

describe('report list verification and counts', () => {
    it('distinguishes a failed lookup from a confirmed unverified report', () => {
        expect(reportVerificationState(report({ attestationCount: 0 }))).toBe(
            'unverified',
        );
        expect(
            reportVerificationState(
                report({ attestationCount: 0, attestationLookupFailed: true }),
            ),
        ).toBe('unknown');
        expect(
            reportVerificationState(
                report({ attestationCount: 1, attestedCurrent: true }),
            ),
        ).toBe('verified');
        expect(
            reportVerificationState(
                report({ attestationCount: 1, attestedCurrent: false }),
            ),
        ).toBe('outdated');
    });

    it('keeps lookup-failed rows out of the unverified filter', () => {
        const rows = [
            report({ id: 1, attestationCount: 0 }),
            report({ id: 2, attestationCount: 0, attestationLookupFailed: true }),
        ];
        expect(filterReportsByVerification(rows, 'unverified').map((r) => r.id)).toEqual([
            1,
        ]);
        expect(filterReportsByVerification(rows, 'unknown').map((r) => r.id)).toEqual([
            2,
        ]);
    });

    it('cross-filters facet counts against search and the other dimension', () => {
        const rows = [
            report({
                id: 1,
                title: 'Verified Ready',
                status: 'ready',
                attestationCount: 1,
                attestedCurrent: true,
            }),
            report({
                id: 2,
                title: 'Outdated Processing',
                status: 'processing',
                attestationCount: 1,
                attestedCurrent: false,
            }),
            report({ id: 3, title: 'Unverified Ready', status: 'ready' }),
            report({
                id: 4,
                title: 'Lookup Ready',
                status: 'ready',
                attestationLookupFailed: true,
            }),
        ];

        const all = computeReportCounts(rows, '', 'all', 'all');
        expect(all.verification).toEqual({
            all: 4,
            verified: 1,
            outdated: 1,
            unverified: 1,
            unknown: 1,
        });
        expect(all.status).toEqual({ all: 4, ready: 3, processing: 1 });

        const verifiedOnly = computeReportCounts(rows, '', 'verified', 'all');
        expect(verifiedOnly.verification.all).toBe(4);
        expect(verifiedOnly.status).toEqual({ all: 1, ready: 1, processing: 0 });

        const processingOnly = computeReportCounts(rows, '', 'all', 'processing');
        expect(processingOnly.verification).toEqual({
            all: 1,
            verified: 0,
            outdated: 1,
            unverified: 0,
            unknown: 0,
        });
        expect(processingOnly.status.all).toBe(4);
    });
});

describe('report list filtering and sorting', () => {
    it('scopes reports to the selected city unless all cities is requested', () => {
        const rows = [
            report({ id: 1, city: 'Quezon City' }),
            report({ id: 2, city: 'Manila' }),
            report({ id: 3, city: null }),
        ];
        expect(filterReportsByCity(rows, 'Quezon City', false).map((r) => r.id)).toEqual([
            1,
        ]);
        expect(filterReportsByCity(rows, 'Quezon City', true)).toHaveLength(3);
    });

    it('searches title, author, scope, owner, and datasets', () => {
        const row = report({
            title: 'Payatas Cool-Roof Pilot',
            city: 'Quezon City',
            coverage: 'District',
            area: 'District 2',
            preparedBy: 'Maria Santos',
            ownerName: 'Maria Santos',
            datasets: ['canopy', 'mitigation'],
        });
        expect(matchesReportSearch(row, 'payatas')).toBe(true);
        expect(matchesReportSearch(row, 'district 2')).toBe(true);
        expect(matchesReportSearch(row, 'mitigation')).toBe(true);
        expect(matchesReportSearch(row, 'maria')).toBe(true);
        expect(matchesReportSearch(row, 'manila')).toBe(false);
        expect(matchesReportSearch(row, '   ')).toBe(true);
    });

    it('sorts created dates descending by default and sorts local + remote together', () => {
        const rows = [
            report({
                id: 'local',
                title: 'Local Draft',
                generatedAt: '2026-12-22T08:00:00Z',
            }),
            report({
                id: 2,
                title: 'Older Remote',
                generatedAt: '2026-12-18T08:00:00Z',
            }),
            report({
                id: 3,
                title: 'Newer Remote',
                generatedAt: '2026-12-20T08:00:00Z',
            }),
        ];
        expect(sortReports(rows, { field: 'created', direction: 'desc' }).map((r) => r.id)).toEqual([
            'local',
            3,
            2,
        ]);
        expect(sortReports(rows, { field: 'title', direction: 'asc' }).map((r) => r.title)).toEqual([
            'Local Draft',
            'Newer Remote',
            'Older Remote',
        ]);
    });

    it('sorts verification groups with verified first and unknown last', () => {
        const rows = [
            report({ id: 1, title: 'A', attestationLookupFailed: true }),
            report({ id: 2, title: 'B' }),
            report({ id: 3, title: 'C', attestationCount: 1, attestedCurrent: true }),
            report({ id: 4, title: 'D', attestationCount: 1 }),
        ];
        expect(
            sortReports(rows, { field: 'verification', direction: 'asc' }).map((r) => r.id),
        ).toEqual([3, 4, 2, 1]);
    });
});
