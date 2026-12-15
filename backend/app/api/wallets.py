"""Wallet linking + project transaction tracking.

Views are scoped strictly:
  * regular users (including LGU Administrators) only see their OWN wallets
    and transactions;
  * developer accounts (DEVELOPER_EMAILS / role "Developer") may also view
    every user's records for adoption tracking and audits.

Stellar Testnet/Mainnet remains the source of truth; these rows are the
off-chain index / proof archive.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import ProjectTransaction, User, UserWallet, WalletLinkChallenge
from app.schemas.wallet import (
    AdoptionSnapshotOut,
    ProjectTransactionOut,
    TransactionsOverviewOut,
    TransactionsSummaryOut,
    WalletLinkChallengeOut,
    WalletLinkChallengeRequest,
    WalletLinkRequest,
    WalletOut,
    WalletOwnerOut,
    WalletSyncOut,
)
from app.services.permissions import is_developer
from app.services.stellar_codec import is_valid_account_id
from app.services.stellar_verify import TransactionVerificationError
from app.services.wallet_indexer import sync_wallet
from app.services.wallet_link import (
    build_link_message,
    link_wallet_to_user,
    verify_wallet_link_signature,
)

router = APIRouter(prefix="/wallets", tags=["wallets"])
transactions_router = APIRouter(prefix="/transactions", tags=["transactions"])

CHALLENGE_TTL_MINUTES = 10


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _owner_out(user: User | None) -> WalletOwnerOut | None:
    if user is None:
        return None
    return WalletOwnerOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        organization=user.organization,
    )


def _wallet_out(wallet: UserWallet, user: User | None = None) -> WalletOut:
    owner_user = user if user is not None else getattr(wallet, "user", None)
    return WalletOut(
        id=wallet.id,
        user_id=wallet.user_id,
        public_key=wallet.public_key,
        network=wallet.network,
        verified_via=wallet.verified_via,
        linked_at=wallet.linked_at,
        last_synced_at=wallet.last_synced_at,
        owner=_owner_out(owner_user),
    )


def _transaction_out(row: ProjectTransaction) -> ProjectTransactionOut:
    report = row.report
    return ProjectTransactionOut(
        id=row.id,
        user_id=row.user_id,
        wallet=row.wallet,
        network=row.network,
        tx_hash=row.tx_hash,
        kind=row.kind,
        report_id=row.report_id,
        report_title=report.title if report is not None else None,
        report_hash=row.report_hash,
        prev_hash=row.prev_hash,
        contract_id=row.contract_id,
        status=row.status,
        error_code=row.error_code,
        error_message=row.error_message,
        ledger=row.ledger,
        ledger_closed_at=row.ledger_closed_at,
        fee_charged=row.fee_charged,
        source=row.source,
        meta=row.meta,
        created_at=row.created_at,
        updated_at=row.updated_at,
        submitted_at=row.submitted_at,
        confirmed_at=row.confirmed_at,
        owner=_owner_out(row.user),
    )


def _owned_wallet(db: Session, user: User, wallet_id: int) -> UserWallet:
    wallet = db.scalar(
        select(UserWallet).where(
            UserWallet.id == wallet_id,
            UserWallet.user_id == user.id,
        )
    )
    if wallet is None:
        raise HTTPException(status_code=404, detail="Wallet not found.")
    return wallet


@router.get("", response_model=list[WalletOut])
def list_my_wallets(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[WalletOut]:
    wallets = list(
        db.scalars(
            select(UserWallet)
            .options(joinedload(UserWallet.user))
            .where(UserWallet.user_id == user.id)
            .order_by(UserWallet.linked_at.desc())
        )
    )
    return [_wallet_out(wallet, user) for wallet in wallets]


@router.post(
    "/link-challenge",
    response_model=WalletLinkChallengeOut,
    status_code=status.HTTP_201_CREATED,
)
def create_link_challenge(
    body: WalletLinkChallengeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> WalletLinkChallengeOut:
    if not is_valid_account_id(body.public_key):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid Stellar account id (checksum mismatch).",
        )
    existing = db.scalar(
        select(UserWallet).where(
            UserWallet.public_key == body.public_key,
            UserWallet.network == body.network,
        )
    )
    if existing is not None and existing.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This wallet is already linked to another account.",
        )
    now = _utcnow()
    nonce = secrets.token_urlsafe(24)
    message = build_link_message(
        body.public_key,
        body.network,
        nonce,
        now.replace(microsecond=0).isoformat(),
    )
    challenge = WalletLinkChallenge(
        user_id=user.id,
        public_key=body.public_key,
        network=body.network,
        nonce=nonce,
        message=message,
        expires_at=now + timedelta(minutes=CHALLENGE_TTL_MINUTES),
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)
    return WalletLinkChallengeOut(
        challenge_id=challenge.id,
        public_key=challenge.public_key,
        network=challenge.network,
        nonce=challenge.nonce,
        message=challenge.message,
        expires_at=challenge.expires_at,
    )


@router.post("/link", response_model=WalletOut)
def link_wallet(
    body: WalletLinkRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> WalletOut:
    challenge = db.get(WalletLinkChallenge, body.challenge_id)
    if challenge is None or challenge.user_id != user.id:
        raise HTTPException(status_code=404, detail="Link challenge not found.")
    if challenge.consumed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This link challenge was already used. Start again.",
        )
    now = _utcnow()
    if now > _as_utc(challenge.expires_at):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Link challenge expired. Start again.",
        )
    if not verify_wallet_link_signature(
        challenge.public_key, challenge.message, body.signed_message
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Signature does not match this wallet and challenge.",
        )
    existing = db.scalar(
        select(UserWallet).where(
            UserWallet.public_key == challenge.public_key,
            UserWallet.network == challenge.network,
        )
    )
    if existing is not None and existing.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This wallet is already linked to another account.",
        )
    wallet, _created = link_wallet_to_user(
        db,
        user_id=user.id,
        public_key=challenge.public_key,
        network=challenge.network,
        verified_via="signature",
        proof_signature=body.signed_message.strip(),
    )
    assert wallet is not None  # existing-other-user case was handled above
    challenge.consumed_at = now
    db.commit()
    db.refresh(wallet)
    return _wallet_out(wallet, user)


@router.delete("/{wallet_id}")
def unlink_wallet(
    wallet_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    wallet = _owned_wallet(db, user, wallet_id)
    db.delete(wallet)
    db.commit()
    return {"message": "Wallet unlinked. Its recorded transactions are kept."}


@router.post("/{wallet_id}/sync", response_model=WalletSyncOut)
def sync_my_wallet(
    wallet_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> WalletSyncOut:
    wallet = _owned_wallet(db, user, wallet_id)
    try:
        cfg = settings.stellar_config(wallet.network)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    if not cfg.enabled or not cfg.contract_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Stellar {cfg.label} is not enabled on this deployment.",
        )
    try:
        stats = sync_wallet(
            db,
            wallet,
            contract_id=cfg.contract_id,
            horizon_base=cfg.horizon_url,
            network_label=cfg.label,
        )
    except TransactionVerificationError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not sync from Stellar {cfg.label}: {exc}",
        ) from exc
    db.refresh(wallet)
    return WalletSyncOut(
        wallet=_wallet_out(wallet, user),
        scanned=stats.scanned,
        matched=stats.matched,
        created=stats.created,
        confirmed=stats.confirmed,
        pages=stats.pages,
    )


@transactions_router.get("/overview", response_model=TransactionsOverviewOut)
def transactions_overview(
    scope: str | None = Query(None, pattern="^(mine|all)$"),
    network: str | None = Query(None, pattern="^(testnet|mainnet)$"),
    tx_status: str | None = Query(
        None, alias="status", pattern="^(pending|confirmed|failed)$"
    ),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TransactionsOverviewOut:
    can_view_all = is_developer(user)
    if scope is None:
        effective = "all" if can_view_all else "mine"
    elif scope == "all" and not can_view_all:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only developer accounts can view all users' transactions.",
        )
    else:
        effective = scope
    show_all = effective == "all"

    wallet_filters = []
    tx_filters = []
    if not show_all:
        wallet_filters.append(UserWallet.user_id == user.id)
        tx_filters.append(ProjectTransaction.user_id == user.id)
    if network:
        wallet_filters.append(UserWallet.network == network)
        tx_filters.append(ProjectTransaction.network == network)

    wallets = list(
        db.scalars(
            select(UserWallet)
            .options(joinedload(UserWallet.user))
            .where(*wallet_filters)
            .order_by(UserWallet.linked_at.desc())
        )
    )

    # Summary ignores the status filter so totals stay visible while filtering.
    status_rows = db.execute(
        select(ProjectTransaction.status, func.count())
        .where(*tx_filters)
        .group_by(ProjectTransaction.status)
    ).all()
    counts = {row[0]: int(row[1]) for row in status_rows}
    users_with_wallet = len({wallet.user_id for wallet in wallets})
    confirmed_user_rows = db.execute(
        select(ProjectTransaction.user_id)
        .where(*tx_filters, ProjectTransaction.status == "confirmed")
        .distinct()
    ).all()
    users_with_confirmed = len({row[0] for row in confirmed_user_rows if row[0] is not None})
    users_total = db.scalar(select(func.count()).select_from(User)) if show_all else 1

    tx_query = (
        select(ProjectTransaction)
        .options(
            joinedload(ProjectTransaction.report),
            joinedload(ProjectTransaction.user),
        )
        .where(*tx_filters)
        .order_by(ProjectTransaction.created_at.desc(), ProjectTransaction.id.desc())
        .limit(limit)
    )
    if tx_status:
        tx_query = tx_query.where(ProjectTransaction.status == tx_status)
    transactions = list(db.scalars(tx_query).unique())

    adoption: AdoptionSnapshotOut | None = None
    if can_view_all:
        # Global Testnet sprint snapshot, independent of the active list
        # scope/filters so developers always see progress toward the targets.
        adoption_rows = db.execute(
            select(
                ProjectTransaction.wallet,
                ProjectTransaction.confirmed_at,
                ProjectTransaction.created_at,
            ).where(
                ProjectTransaction.network == "testnet",
                ProjectTransaction.status == "confirmed",
                ProjectTransaction.kind == "report_attestation",
            )
        ).all()
        unique_wallets = len({row[0] for row in adoption_rows if row[0]})
        latest_confirmed = max(
            (row[1] or row[2] for row in adoption_rows if (row[1] or row[2])),
            default=None,
        )
        adoption = AdoptionSnapshotOut(
            network="testnet",
            target_attestations=3,
            target_wallets=2,
            confirmed_attestations=len(adoption_rows),
            unique_wallets=unique_wallets,
            attestations_met=len(adoption_rows) >= 3,
            wallets_met=unique_wallets >= 2,
            latest_confirmed_at=latest_confirmed,
        )

    return TransactionsOverviewOut(
        can_view_all=can_view_all,
        scope=effective,
        summary=TransactionsSummaryOut(
            wallets=len(wallets),
            confirmed=counts.get("confirmed", 0),
            pending=counts.get("pending", 0),
            failed=counts.get("failed", 0),
            users_total=int(users_total or 0),
            users_with_wallet=users_with_wallet,
            users_with_confirmed_tx=users_with_confirmed,
        ),
        adoption=adoption,
        wallets=[_wallet_out(wallet) for wallet in wallets],
        transactions=[_transaction_out(row) for row in transactions],
    )
