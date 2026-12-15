"""Reassign report ownership to a single account.

Useful when reports were created under another account (or legacy reports
were auto-assigned to an administrator) and you want one account to own them.

Run from ``backend/`` with the target database configured via DATABASE_URL:

    python -m app.jobs.transfer_report_ownership --email you@example.com --dry-run
    python -m app.jobs.transfer_report_ownership --email you@example.com --yes

The account must already exist (register it in the app first). Every report's
``created_by_id`` is set to that user; the change is reversible only by running
the command again for a different account.
"""

from __future__ import annotations

import argparse

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models import Report, User


def transfer_ownership(db: Session, email: str) -> tuple[User | None, int, dict[str, int]]:
    """Point every report at the account with ``email``.

    Returns (user, reports_assigned, previous_counts_by_owner).
    The caller commits.
    """
    normalized = email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == normalized))
    if user is None:
        return None, 0, {}
    rows = db.execute(
        select(Report.created_by_id, func.count()).group_by(Report.created_by_id)
    ).all()
    before = {("unowned" if owner_id is None else str(owner_id)): int(count) for owner_id, count in rows}
    reports = list(db.scalars(select(Report)))
    for report in reports:
        report.created_by_id = user.id
    db.flush()
    return user, len(reports), before


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True, help="Existing account that should own the reports")
    parser.add_argument("--dry-run", action="store_true", help="Show what would change without writing")
    parser.add_argument("--yes", action="store_true", help="Apply the change (required unless --dry-run)")
    args = parser.parse_args(argv)
    if not args.dry_run and not args.yes:
        parser.error("Pass --yes to apply the change, or --dry-run to preview it.")

    db = SessionLocal()
    try:
        email = args.email.strip().lower()
        user = db.scalar(select(User).where(func.lower(User.email) == email))
        if user is None:
            print(f"No account exists with email {email!r}. Register it first, then re-run.")
            return 2
        rows = db.execute(
            select(Report.created_by_id, func.count()).group_by(Report.created_by_id)
        ).all()
        print(f"Target account: #{user.id} {user.email} ({user.role})")
        print("Reports before:", {("unowned" if k is None else k): int(v) for k, v in rows})
        if args.dry_run:
            total = sum(int(v) for _, v in rows)
            print(f"Dry run: would assign {total} report(s) to {email}. Nothing written.")
            return 0
        target, count, _before = transfer_ownership(db, email)
        assert target is not None
        db.commit()
        after = db.scalar(select(func.count()).select_from(Report).where(Report.created_by_id == user.id))
        print(f"Assigned {count} report(s) to {email}. Reports now owned by this account: {after}.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
