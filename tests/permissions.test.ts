import { describe, expect, it } from 'vitest';
import { canManageReport } from '../src/utils/permissions';
import type { AuthUser, Report } from '../src/types';

function user(id: number, role: string): AuthUser {
    return {
        id,
        name: `User ${id}`,
        email: `user${id}@init.ai`,
        role,
        organization: null,
        email_verified: true,
        created_at: '2026-12-14T00:00:00Z',
    };
}

function report(partial: Partial<Report> = {}): Report {
    return {
        id: 1,
        title: 'Test report',
        type: 'Heat Assessment',
        status: 'ready',
        date: 'Dec 14, 2026',
        area: null,
        city: 'Quezon City',
        coverage: 'Entire city',
        periodStart: null,
        periodEnd: null,
        preparedBy: null,
        autoPriorityAreas: false,
        datasets: [],
        areas: [],
        sections: [],
        recommendations: '',
        avgSurfaceTemp: null,
        peakTemp: null,
        peakArea: null,
        criticalCount: null,
        highCount: null,
        moderateCount: null,
        avgCanopy: null,
        mitigationProjects: null,
        ...partial,
    };
}

describe('canManageReport', () => {
    it('allows the owner', () => {
        expect(canManageReport(user(2, 'Climate Analyst'), report({ ownerId: 2 }))).toBe(true);
    });

    it('allows an LGU Administrator regardless of owner', () => {
        expect(canManageReport(user(1, 'LGU Administrator'), report({ ownerId: 2 }))).toBe(true);
    });

    it('denies a different non-admin account', () => {
        expect(canManageReport(user(3, 'Field Coordinator'), report({ ownerId: 2 }))).toBe(false);
    });

    it('denies legacy unowned reports to non-admins', () => {
        expect(canManageReport(user(2, 'Climate Analyst'), report({ ownerId: null }))).toBe(false);
    });

    it('treats local-only reports as owned by their composer', () => {
        expect(
            canManageReport(user(2, 'Climate Analyst'), report({ id: 'local-uuid', ownerId: null })),
        ).toBe(true);
    });

    it('denies signed-out users', () => {
        expect(canManageReport(null, report({ ownerId: 2 }))).toBe(false);
    });
});
