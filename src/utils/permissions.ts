import type { AuthUser, Report, TrackedMitigationProject } from '../types';

export const LGU_ADMIN_ROLE = 'LGU Administrator';

/**
 * Mirror of the backend authorization rule for report writes:
 * the report's owner or an LGU Administrator. Local-only reports
 * (string ids, no saved row) belong to whoever is composing them.
 *
 * This only decides which controls to render. The API enforces the same
 * rule server-side and returns 403 for anything else.
 */
export function canManageReport(user: AuthUser | null, report: Report): boolean {
    if (!user) return false;
    if (typeof report.id === 'string') return true;
    if (user.role === LGU_ADMIN_ROLE) return true;
    return report.ownerId != null && report.ownerId === user.id;
}

/** Mirror of the API rule for tracked mitigation projects. */
export function canManageTrackedProject(
    user: AuthUser | null,
    project: TrackedMitigationProject,
): boolean {
    if (!user) return false;
    if (user.role === LGU_ADMIN_ROLE) return true;
    return project.ownerId != null && project.ownerId === user.id;
}
