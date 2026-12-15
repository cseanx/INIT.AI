"""Sync linked Stellar wallets' attest transactions from Horizon.

Run from ``backend/``:

    python -m app.jobs.wallet_tx_sync
    python -m app.jobs.wallet_tx_sync --network testnet
    python -m app.jobs.wallet_tx_sync --wallet G...

Safe to schedule (cron / Render cron / GitHub Actions): each wallet keeps a
Horizon paging cursor, so a run only processes transactions added since the
previous successful page. Only ``attest`` calls to this deployment's pinned
contract are stored.
"""

from __future__ import annotations

import argparse

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal
from app.models import UserWallet
from app.services.stellar_verify import TransactionVerificationError
from app.services.wallet_indexer import MAX_PAGES_DEFAULT, sync_wallet


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--network", choices=["testnet", "mainnet"], default=None)
    parser.add_argument("--wallet", default=None, help="Only sync this G... account")
    parser.add_argument("--max-pages", type=int, default=MAX_PAGES_DEFAULT)
    args = parser.parse_args(argv)

    db = SessionLocal()
    failures = 0
    try:
        statement = select(UserWallet).order_by(UserWallet.id)
        if args.network:
            statement = statement.where(UserWallet.network == args.network)
        if args.wallet:
            statement = statement.where(UserWallet.public_key == args.wallet)
        wallets = list(db.scalars(statement))
        print(f"Syncing {len(wallets)} linked wallet(s)...")
        for wallet in wallets:
            try:
                cfg = settings.stellar_config(wallet.network)
            except ValueError as exc:
                print(f"  wallet {wallet.id} ({wallet.network}): skipped - {exc}")
                continue
            if not cfg.enabled or not cfg.contract_id:
                print(f"  wallet {wallet.id} ({wallet.network}): skipped - network disabled")
                continue
            try:
                stats = sync_wallet(
                    db,
                    wallet,
                    contract_id=cfg.contract_id,
                    horizon_base=cfg.horizon_url,
                    network_label=cfg.label,
                    max_pages=args.max_pages,
                )
            except TransactionVerificationError as exc:
                db.rollback()
                failures += 1
                print(f"  wallet {wallet.id}: FAILED - {exc}")
                continue
            print(
                f"  wallet {wallet.id} ({wallet.network}) {wallet.public_key[:8]}...: "
                f"pages={stats.pages} scanned={stats.scanned} matched={stats.matched} "
                f"created={stats.created} confirmed={stats.confirmed}"
            )
    finally:
        db.close()
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
