"""Index Stellar transactions that belong to INIT.AI.

Only transactions that invoke our ``SpatialAttestationRegistry`` contract's
``attest`` function are stored. The scan walks Horizon's per-account
transaction history for LINKED wallets (backfill on first sync, then
incremental from the saved paging cursor), so attestations made outside the
app are still captured and attributed to the wallet's owner.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    ProjectTransaction,
    Report,
    ReportAttestation,
    UserWallet,
)
from app.services import stellar_codec as codec
from app.services.stellar_verify import TransactionVerificationError, _horizon_get

PAGE_LIMIT = 50
MAX_PAGES_DEFAULT = 50


@dataclass
class SyncStats:
    wallet_id: int = 0
    scanned: int = 0
    matched: int = 0
    created: int = 0
    confirmed: int = 0
    pages: int = 0


def parse_attest_operation(operation: dict, contract_id: str) -> dict | None:
    """Extract attest arguments from a Horizon invoke_host_function op.

    Horizon encodes a contract call as:
      param[0] Address  - invoked contract (C...)
      param[1] Symbol   - function name ("attest")
      param[2] Address  - submitter wallet (G...)
      param[3] Bytes    - report hash (32 bytes)
      param[4] String   - report reference (INIT.AI report id)
      param[5] optional Bytes - prev_hash (revisions); Void for first version
    Returns None for any other operation. Never raises on malformed data.
    """
    if not isinstance(operation, dict) or operation.get("type") != "invoke_host_function":
        return None
    parameters = operation.get("parameters") or []
    values = [p.get("value") for p in parameters if isinstance(p, dict)]
    if len(values) < 5 or any(not isinstance(v, str) for v in values[:5]):
        return None
    try:
        invoked = codec.decode_scval_address(values[0])
        function = codec.decode_scval_text(values[1])
        if invoked != contract_id or function != "attest":
            return None
        submitter = codec.decode_scval_address(values[2])
        report_hash = codec.decode_scval_bytes(values[3]).hex()
        report_ref = codec.decode_scval_text(values[4])
        prev_hash: str | None = None
        for extra in values[5:]:
            if not isinstance(extra, str):
                continue
            try:
                raw = codec.decode_scval_bytes(extra)
            except ValueError:
                continue
            if len(raw) == 32:
                prev_hash = raw.hex()
                break
    except (ValueError, TypeError):
        return None
    return {
        "wallet": submitter,
        "report_hash": report_hash,
        "report_ref": report_ref,
        "prev_hash": prev_hash,
    }


def _parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def record_chain_attestation(
    db: Session,
    *,
    network: str,
    contract_id: str,
    tx_hash: str,
    ledger: int | None,
    ledger_closed_at: datetime | None,
    fee_charged: str | None,
    match: dict,
) -> tuple[ProjectTransaction | None, bool, bool]:
    """Store one confirmed attestation found on-chain.

    Returns (row, created, newly_confirmed). ``row`` is None when the
    submitter wallet is not linked to any account (not attributable yet; it
    will be picked up once the wallet is linked and re-synced).
    """
    tx_hash = tx_hash.lower()
    existing = db.scalar(
        select(ProjectTransaction).where(
            ProjectTransaction.network == network,
            ProjectTransaction.tx_hash == tx_hash,
        )
    )
    if existing is not None:
        changed = False
        if existing.status != "confirmed":
            existing.status = "confirmed"
            existing.error_code = None
            existing.error_message = None
            existing.confirmed_at = existing.confirmed_at or _utcnow()
            if ledger is not None:
                existing.ledger = ledger
            if ledger_closed_at is not None:
                existing.ledger_closed_at = ledger_closed_at
            if fee_charged:
                existing.fee_charged = fee_charged
            changed = True
        return existing, False, changed

    submitter_wallet = db.scalar(
        select(UserWallet).where(
            UserWallet.public_key == match["wallet"],
            UserWallet.network == network,
        )
    )
    if submitter_wallet is None:
        # Not a linked account (yet) — skip. Re-linking the wallet and syncing
        # will revisit this transaction from the wallet's own history.
        return None, False, False

    report = _resolve_report(db, match.get("report_ref"))

    # If the app already recorded a pending attempt (e.g. the client timed out
    # before persisting the confirmation), attach the hash to that same row
    # instead of creating a duplicate.
    pending = db.scalar(
        select(ProjectTransaction)
        .where(
            ProjectTransaction.network == network,
            ProjectTransaction.wallet == match["wallet"],
            ProjectTransaction.report_hash == match["report_hash"],
            ProjectTransaction.tx_hash.is_(None),
            ProjectTransaction.status == "pending",
            ProjectTransaction.source == "app",
        )
        .order_by(ProjectTransaction.created_at.desc())
    )
    now = _utcnow()
    if pending is not None:
        pending.tx_hash = tx_hash
        pending.status = "confirmed"
        pending.error_code = None
        pending.error_message = None
        pending.report_id = report.id if report is not None else pending.report_id
        pending.prev_hash = match.get("prev_hash")
        pending.contract_id = contract_id
        pending.ledger = ledger
        pending.ledger_closed_at = ledger_closed_at
        pending.fee_charged = fee_charged
        pending.confirmed_at = now
        pending.meta = {**(pending.meta or {}), "confirmed_via": "chain_sync"}
        db.flush()
        _mirror_report_attestation(
            db,
            report=report,
            match=match,
            tx_hash=tx_hash,
            network=network,
            contract_id=contract_id,
            ledger=ledger,
        )
        return pending, False, True

    row = ProjectTransaction(
        user_id=submitter_wallet.user_id,
        wallet=match["wallet"],
        network=network,
        tx_hash=tx_hash,
        kind="report_attestation",
        report_id=report.id if report is not None else None,
        report_hash=match["report_hash"],
        prev_hash=match.get("prev_hash"),
        contract_id=contract_id,
        status="confirmed",
        ledger=ledger,
        ledger_closed_at=ledger_closed_at,
        fee_charged=fee_charged,
        source="chain_sync",
        meta={"source": "chain_sync", "report_ref": match.get("report_ref")},
        confirmed_at=now,
    )
    db.add(row)
    db.flush()
    _mirror_report_attestation(
        db,
        report=report,
        match=match,
        tx_hash=tx_hash,
        network=network,
        contract_id=contract_id,
        ledger=ledger,
    )
    return row, True, True


def _resolve_report(db: Session, report_ref: str | None) -> Report | None:
    if not report_ref or not str(report_ref).isdigit():
        return None
    return db.get(Report, int(report_ref))


def _mirror_report_attestation(
    db: Session,
    *,
    report: Report | None,
    match: dict,
    tx_hash: str,
    network: str,
    contract_id: str,
    ledger: int | None,
) -> None:
    """Keep report_attestations in step with chain-synced proofs so the
    Reports UI shows 'attested' for attestations made outside the app too."""
    if report is None:
        return
    existing = db.scalar(
        select(ReportAttestation).where(
            ReportAttestation.stellar_hash == match["report_hash"],
            ReportAttestation.network == network,
        )
    )
    if existing is not None:
        return
    db.add(
        ReportAttestation(
            report_id=report.id,
            stellar_hash=match["report_hash"],
            prev_hash=match.get("prev_hash"),
            tx_hash=tx_hash,
            contract_id=contract_id,
            network=network,
            wallet=match["wallet"],
            status="confirmed",
            meta={
                "source": "chain_sync",
                "ledger": ledger,
                "verified_at": _utcnow().isoformat(),
            },
        )
    )
    db.flush()


def _operations_url(tx: dict) -> str | None:
    try:
        href = tx["_links"]["operations"]["href"]
    except (KeyError, TypeError):
        return None
    return href.split("{")[0] + "?limit=20&order=asc"


def sync_wallet(
    db: Session,
    wallet: UserWallet,
    *,
    contract_id: str,
    horizon_base: str,
    network_label: str,
    max_pages: int = MAX_PAGES_DEFAULT,
    fetch=None,
) -> SyncStats:
    """Backfill / incrementally sync one linked wallet's attest transactions."""
    fetch_fn = fetch or _horizon_get
    stats = SyncStats(wallet_id=wallet.id)
    network = wallet.network
    base = (
        f"/accounts/{wallet.public_key}/transactions"
        f"?order=asc&limit={PAGE_LIMIT}"
    )
    url: str | None = (
        f"{base}&cursor={wallet.sync_cursor}" if wallet.sync_cursor else base
    )

    while url and stats.pages < max_pages:
        page = fetch_fn(url, horizon_base, network_label)
        stats.pages += 1
        records = (page.get("_embedded") or {}).get("records") or []
        if not records:
            break
        for tx in records:
            stats.scanned += 1
            cursor = tx.get("paging_token")
            if cursor:
                wallet.sync_cursor = str(cursor)
            tx_hash = str(tx.get("hash") or "").lower()
            if not tx.get("successful") or len(tx_hash) != 64:
                continue
            existing = db.scalar(
                select(ProjectTransaction.id).where(
                    ProjectTransaction.network == network,
                    ProjectTransaction.tx_hash == tx_hash,
                )
            )
            if existing is not None:
                continue
            ops_url = _operations_url(tx)
            if not ops_url:
                continue
            try:
                operations = fetch_fn(ops_url, horizon_base, network_label)
            except TransactionVerificationError:
                continue
            match = None
            for operation in (operations.get("_embedded") or {}).get("records") or []:
                match = parse_attest_operation(operation, contract_id)
                if match is not None:
                    break
            if match is None:
                continue
            stats.matched += 1
            _, created, confirmed = record_chain_attestation(
                db,
                network=network,
                contract_id=contract_id,
                tx_hash=tx_hash,
                ledger=tx.get("ledger"),
                ledger_closed_at=_parse_iso(tx.get("created_at")),
                fee_charged=str(tx.get("fee_charged")) if tx.get("fee_charged") else None,
                match=match,
            )
            if created:
                stats.created += 1
            if confirmed:
                stats.confirmed += 1
        wallet.last_synced_at = _utcnow()
        db.commit()

        if len(records) < PAGE_LIMIT:
            break
        next_href = ((page.get("_links") or {}).get("next") or {}).get("href")
        if not next_href:
            break
        # Continue from the page's next link (same horizon host).
        url = next_href
    return stats
