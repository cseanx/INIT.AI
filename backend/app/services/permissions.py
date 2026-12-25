"""Authorization rules shared by write endpoints.

Roles are stored as exact strings in ``users.role`` (see validators.py).
Report mutations require ownership: the creating user or an LGU
Administrator. Legacy rows without an owner are administrator-managed only.
"""

from app.core.config import settings
from app.models import MitigationProject, Report, User

ADMIN_ROLE = "LGU Administrator"
DEVELOPER_ROLE = "Developer"


def is_lgu_admin(user: User) -> bool:
    return user.role == ADMIN_ROLE


def is_developer(user: User) -> bool:
    """Only developers may view every user's wallet/transaction records.

    Configured via DEVELOPER_EMAILS (comma-separated) so no self-service
    registration can ever claim cross-account visibility.
    """
    if user.role == DEVELOPER_ROLE:
        return True
    return user.email.strip().lower() in settings.developer_email_set


def can_manage_report(user: User, report: Report) -> bool:
    if is_lgu_admin(user):
        return True
    return report.created_by_id is not None and report.created_by_id == user.id


def can_manage_mitigation_project(user: User, project: MitigationProject) -> bool:
    """Owner or LGU Administrator may edit or delete a tracked intervention."""
    if is_lgu_admin(user):
        return True
    return project.created_by_id is not None and project.created_by_id == user.id
