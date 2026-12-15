"""Seed the database with INIT.AI demo users.

Demo users are upserted on every run (so existing databases get proper
Argon2id password hashes). Only accounts are seeded: heat, canopy, mitigation,
and hotspot data come from the real snapshot pipeline, never from seed rows.

Usage (from the backend/ directory):
    python -m app.db.seed
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.models import User
from app.services.auth import hash_password

# Demo accounts for all three roles. Passwords are hashed with Argon2id
# at seed time -- never stored in plaintext. Documented in backend/README.md.
DEMO_USERS = [
    {
        "name": "Juan Dela Cruz",
        "email": "admin@init.ai",
        "password": "admin123",
        "role": "LGU Administrator",
        "organization": "Quezon City Local Government",
    },
    {
        "name": "Maria Santos",
        "email": "analyst@init.ai",
        "password": "analyst123",
        "role": "Climate Analyst",
        "organization": "Quezon City LGU - Climate Division",
    },
    {
        "name": "Ramon Reyes",
        "email": "coordinator@init.ai",
        "password": "coordinator123",
        "role": "Field Coordinator",
        "organization": "Quezon City LGU - Field Operations",
    },
]


def seed(db: Session) -> None:
    """Upsert the demo accounts (verified, hashed passwords)."""
    for demo in DEMO_USERS:
        user = db.scalar(select(User).where(User.email == demo["email"]))
        if user is None:
            db.add(
                User(
                    name=demo["name"],
                    email=demo["email"],
                    password_hash=hash_password(demo["password"]),
                    role=demo["role"],
                    organization=demo.get("organization"),
                    email_verified=True,
                )
            )
        else:
            user.name = demo["name"]
            user.role = demo["role"]
            user.organization = demo.get("organization", user.organization)
            user.email_verified = True
            user.password_hash = hash_password(demo["password"])
    db.commit()
    print(f"Upserted {len(DEMO_USERS)} demo users with Argon2id password hashes (verified).")


if __name__ == "__main__":
    # Fresh local databases (e.g. the default SQLite file) have no tables yet.
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()
