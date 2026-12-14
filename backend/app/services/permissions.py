"""Authorization rules shared by write endpoints.

Roles are stored as exact strings in ``users.role`` (see validators.py).
Report mutations require ownership: the creating user or an LGU
Administrator. Legacy rows without an owner are administrator-managed only.
"""

from app.models import Report, User

ADMIN_ROLE = "LGU Administrator"


def is_lgu_admin(user: User) -> bool:
    return user.role == ADMIN_ROLE


def can_manage_report(user: User, report: Report) -> bool:
    if is_lgu_admin(user):
        return True
    return report.created_by_id is not None and report.created_by_id == user.id
