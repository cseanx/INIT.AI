from datetime import datetime, timezone
from typing import Sequence

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import ProjectTransaction, Report, ReportAttestation, User
from app.schemas.wallet import (
    AttestationAttemptCreate,
    AttestationAttemptFail,
    AttestationAttemptOut,
)
from app.schemas.report import (
    ReportAttestationCreate,
    ReportAttestationMessage,
    ReportAttestationOut,
    ReportCreate,
    ReportOut,
    ReportUpdate,
    XdrPrepareResponse,
)
from app.services.hotspot_data import load_latest_snapshot, report_metrics
from app.services.pilot_areas import is_pilot_city
from app.services.permissions import can_manage_report
from app.services.report_hash import attestation_hash, canonical_json
from app.services.stellar_verify import (
    TransactionVerificationError,
    verify_attest_transaction,
)
from app.services.wallet_link import link_wallet_to_user

router = APIRouter(prefix="/reports", tags=["reports"])


def _get_report(db: Session, report_id: int) -> Report:
    report = db.scalar(
        select(Report)
        .options(joinedload(Report.owner))
        .where(Report.id == report_id)
    )
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


def _require_report_manager(report: Report, user: User) -> None:
    """Only the report's owner or an LGU Administrator may mutate it."""
    if can_manage_report(user, report):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "Only the report owner or an LGU Administrator can edit, delete, "
            "or attest this report."
        ),
    )


def _selected_network(network: str | None) -> str:
    """Validate the requested network for read endpoints."""
    selected = (network or settings.stellar_network).strip().lower()
    if selected not in ("testnet", "mainnet"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="network must be 'testnet' or 'mainnet'.",
        )
    return selected


def _previous_hash(
    db: Session, report: Report, current_hash: str, network: str
) -> str | None:
    """Latest confirmed proof hash that differs from the current content.

    Used as `prev_hash` for the next revision (xdr-prepare and attempt rows).
    """
    rows = list(
        db.scalars(
            select(ReportAttestation)
            .where(
                ReportAttestation.report_id == report.id,
                ReportAttestation.status == "confirmed",
                ReportAttestation.network == network,
            )
            .order_by(ReportAttestation.created_at.desc())
        )
    )
    for row in rows:
        if row.stellar_hash != current_hash:
            return row.stellar_hash
    return None


def _record_project_transaction(
    db: Session,
    *,
    user: User,
    report: Report,
    tx_hash: str,
    report_hash: str,
    prev_hash: str | None,
    wallet: str,
    network: str,
    contract_id: str,
    attempt_id: int | None,
    ledger: int | None,
    horizon_meta: dict,
) -> None:
    """Tie a verified attestation to the project transaction ledger.

    Links the wallet to the signer on first confirmed attestation and moves
    the matching pending attempt (when present) to `confirmed`.
    """
    now = datetime.now(timezone.utc)
    link_wallet_to_user(
        db,
        user_id=user.id,
        public_key=wallet,
        network=network,
        verified_via="attestation",
    )

    tx_row = db.scalar(
        select(ProjectTransaction).where(
            ProjectTransaction.network == network,
            ProjectTransaction.tx_hash == tx_hash,
        )
    )
    attempt_row = None
    if attempt_id is not None:
        attempt_row = db.scalar(
            select(ProjectTransaction).where(
                ProjectTransaction.id == attempt_id,
                ProjectTransaction.report_id == report.id,
                ProjectTransaction.user_id == user.id,
                ProjectTransaction.kind == "report_attestation",
            )
        )

    if tx_row is not None:
        # Already indexed (e.g. chain sync ran first). Fold any separate
        # attempt row into this confirmed transaction row.
        if attempt_row is not None and attempt_row.id != tx_row.id and attempt_row.tx_hash is None:
            db.delete(attempt_row)
        row = tx_row
        row.status = "confirmed"
        row.error_code = None
        row.error_message = None
        row.report_id = report.id
        row.report_hash = report_hash
        row.prev_hash = prev_hash
        row.contract_id = contract_id
        row.wallet = wallet
        row.user_id = row.user_id or user.id
        row.confirmed_at = row.confirmed_at or now
        if ledger is not None:
            row.ledger = ledger
        row.meta = {**(row.meta or {}), "verified_via": horizon_meta.get("verified_via")}
        db.flush()
        return

    row = attempt_row
    if row is None:
        row = db.scalar(
            select(ProjectTransaction)
            .where(
                ProjectTransaction.network == network,
                ProjectTransaction.wallet == wallet,
                ProjectTransaction.report_id == report.id,
                ProjectTransaction.report_hash == report_hash,
                ProjectTransaction.tx_hash.is_(None),
                ProjectTransaction.status == "pending",
                ProjectTransaction.user_id == user.id,
            )
            .order_by(ProjectTransaction.created_at.desc())
        )
    if row is None:
        row = ProjectTransaction(
            user_id=user.id,
            wallet=wallet,
            network=network,
            kind="report_attestation",
            report_id=report.id,
            report_hash=report_hash,
            prev_hash=prev_hash,
            contract_id=contract_id,
            status="pending",
            source="app",
            meta={"source": "web"},
        )
        db.add(row)

    row.tx_hash = tx_hash
    row.status = "confirmed"
    row.error_code = None
    row.error_message = None
    row.report_id = report.id
    row.report_hash = report_hash
    row.prev_hash = prev_hash
    row.contract_id = contract_id
    row.wallet = wallet
    row.user_id = user.id
    if ledger is not None:
        row.ledger = ledger
    row.confirmed_at = now
    row.submitted_at = row.submitted_at or now
    row.meta = {**(row.meta or {}), "verified_via": horizon_meta.get("verified_via")}
    db.flush()


_REPORT_METRIC_FIELDS = (
    "avg_surface_temp",
    "peak_temp",
    "peak_area",
    "critical_count",
    "high_count",
    "moderate_count",
    "avg_canopy",
    "mitigation_projects",
    "snapshot_hash",
    "snapshot_period_start",
    "snapshot_period_end",
    "snapshot_method_version",
    "snapshot_generated_at",
)


def _apply_snapshot_metrics(db: Session, report: Report) -> None:
    """Replace client-supplied numbers with the latest real snapshot.

    Supported pilot LGU reports must have a real snapshot; unsupported places
    have no hotspot product, so their metrics stay explicitly null.
    """
    if is_pilot_city(report.city):
        payload = load_latest_snapshot(db, report.city)
        if payload is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"No real hotspot snapshot is available for {report.city}.",
            )
        metrics = report_metrics(payload)
        meta = payload.get("meta") or {}
        # The report's stated period must match the snapshot that produced
        # its metrics. Do not let a client label current data as July 2026.
        report.period_start = meta.get("period_start")
        report.period_end = meta.get("period_end")
    else:
        metrics = {field: None for field in _REPORT_METRIC_FIELDS}

    for field, value in metrics.items():
        setattr(report, field, value)


def _serialize_with_attestations(
    db: Session, reports: Sequence[Report], network: str
) -> list[ReportOut]:
    """Serialize reports with their Stellar attestation summary.

    One batched query covers the whole page: per report we count confirmed
    proofs and keep the newest one's timestamp; `attestedCurrent` is True
    when any proof's hash equals the report's CURRENT content hash (same
    rule the editor panel uses). Hashing is CPU-only and cheap.
    """
    counts: dict[int, int] = {}
    hashes_by_report: dict[int, set[str]] = {}
    latest_by_report: dict[int, datetime | None] = {}

    ids = [r.id for r in reports]
    if ids:
        rows = db.execute(
            select(
                ReportAttestation.report_id,
                ReportAttestation.stellar_hash,
                ReportAttestation.created_at,
            )
            .where(
                ReportAttestation.report_id.in_(ids),
                ReportAttestation.status == "confirmed",
                ReportAttestation.network == network,
            )
            .order_by(ReportAttestation.created_at.desc())
        ).all()
        for report_id, stellar_hash, created_at in rows:
            counts[report_id] = counts.get(report_id, 0) + 1
            hashes_by_report.setdefault(report_id, set()).add(stellar_hash)
            # Rows arrive newest-first, so the first seen per report is newest.
            latest_by_report.setdefault(report_id, created_at)

    outs: list[ReportOut] = []
    for report in reports:
        out = ReportOut.model_validate(report)
        out.attestation_count = counts.get(report.id, 0)
        out.attested_at = latest_by_report.get(report.id)
        out.attested_current = (
            attestation_hash(report) in hashes_by_report.get(report.id, set())
        )
        outs.append(out)
    return outs


@router.get("", response_model=list[ReportOut])
def list_reports(
    limit: int = Query(100, ge=1, le=500),
    network: str | None = Query(None, description="testnet or mainnet"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[ReportOut]:
    statement = (
        select(Report)
        .options(joinedload(Report.owner))
        .order_by(Report.created_at.desc())
        .limit(limit)
    )
    selected = _selected_network(network)
    return _serialize_with_attestations(
        db, list(db.scalars(statement)), selected
    )


@router.get("/{report_id}", response_model=ReportOut)
def get_report(
    report_id: int,
    network: str | None = Query(None, description="testnet or mainnet"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ReportOut:
    return _serialize_with_attestations(
        db, [_get_report(db, report_id)], _selected_network(network)
    )[0]


@router.get(
    "/{report_id}/attestation-message",
    response_model=ReportAttestationMessage,
)
def get_attestation_message(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ReportAttestationMessage:
    """Server-authoritative Stellar attestation message for a report.

    The hash covers report CONTENT only (no ids/timestamps added by the
    database), so editing a report intentionally invalidates old proofs.
    """
    report = _get_report(db, report_id)
    return ReportAttestationMessage(
        report_id=str(report.id),
        hash=attestation_hash(report),
        canonical_payload=canonical_json(report),
    )


@router.get("/{report_id}/attestation", response_model=list[ReportAttestationOut])
def list_attestations(
    report_id: int,
    network: str | None = Query(None, description="testnet or mainnet"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[ReportAttestation]:
    _get_report(db, report_id)  # 404 guard
    selected = _selected_network(network)
    statement = (
        select(ReportAttestation)
        .where(
            ReportAttestation.report_id == report_id,
            ReportAttestation.network == selected,
        )
        .order_by(ReportAttestation.created_at.desc())
    )
    return list(db.scalars(statement))


@router.get("/{report_id}/xdr-prepare", response_model=XdrPrepareResponse)
def get_xdr_prepare(
    report_id: int,
    network: str | None = Query(None, description="testnet or mainnet (default: deployment default)"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> XdrPrepareResponse:
    """Week 2: unsigned XDR preparation parameters (server-authoritative).

    Returns everything the frontend needs to build the unsigned `attest`
    transaction *without* recomputing hashes or guessing revision linkage:
    current content hash, prev_hash (latest confirmed != current, else null),
    contract id, and ordered arg descriptors.

    The full XDR envelope is intentionally built client-side
    (`src/services/stellar/attestation.ts :: prepareSignedAttestation`):
    it needs the source account sequence from Soroban RPC plus Freighter
    signing, and the backend never holds keys. Requires a session: the
    canonical payload is the full report content.
    """
    selected = (network or settings.stellar_network).strip().lower()
    try:
        network_cfg = settings.stellar_config(selected)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    if not network_cfg.enabled:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Stellar {network_cfg.label} is not enabled on this deployment"
                + (
                    " — set STELLAR_MAINNET_CONTRACT_ID and STELLAR_MAINNET_ACK=true."
                    if network_cfg.is_mainnet
                    else "."
                )
            ),
        )

    report = _get_report(db, report_id)
    current_hash = attestation_hash(report)
    canonical = canonical_json(report)
    prev_hash = _previous_hash(db, report, current_hash, selected)

    return XdrPrepareResponse(
        report_id=str(report.id),
        hash=current_hash,
        prev_hash=prev_hash,
        contract_id=network_cfg.contract_id,
        network=network_cfg.network,
        function="attest",
        args=[
            {"name": "submitter", "type": "Address", "value": "<connected-wallet-G…>"},
            {"name": "hash", "type": "BytesN<32>", "value": current_hash},
            {"name": "report_id", "type": "String", "value": str(report.id)},
            {"name": "prev_hash", "type": "Option<BytesN<32>>", "value": prev_hash},
        ],
        fee="10000",
        timeout_seconds=120,
        rpc_url=network_cfg.rpc_url,
        canonical_payload=canonical,
    )


@router.post(
    "/{report_id}/attestation-attempts",
    response_model=AttestationAttemptOut,
    status_code=status.HTTP_201_CREATED,
)
def create_attestation_attempt(
    report_id: int,
    body: AttestationAttemptCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectTransaction:
    """Record the intent to attest (status=pending) BEFORE the wallet signs.

    The server derives the hash, prev_hash and contract id itself — the client
    only says which wallet + network it is about to use. Declined or failed
    signing flows are closed via PATCH .../attestation-attempts/{id}.
    """
    report = _get_report(db, report_id)
    _require_report_manager(report, user)
    try:
        network_cfg = settings.stellar_config(body.network)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    if not network_cfg.enabled:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Stellar {network_cfg.label} is not enabled on this deployment.",
        )
    current_hash = attestation_hash(report)
    prev_hash = _previous_hash(db, report, current_hash, network_cfg.network)
    existing = db.scalar(
        select(ProjectTransaction)
        .where(
            ProjectTransaction.user_id == user.id,
            ProjectTransaction.report_id == report.id,
            ProjectTransaction.wallet == body.wallet,
            ProjectTransaction.network == network_cfg.network,
            ProjectTransaction.report_hash == current_hash,
            ProjectTransaction.tx_hash.is_(None),
            ProjectTransaction.status == "pending",
            ProjectTransaction.kind == "report_attestation",
        )
        .order_by(ProjectTransaction.created_at.desc())
    )
    if existing is not None:
        existing.prev_hash = prev_hash
        existing.contract_id = network_cfg.contract_id
        existing.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(existing)
        return existing
    row = ProjectTransaction(
        user_id=user.id,
        wallet=body.wallet,
        network=network_cfg.network,
        kind="report_attestation",
        report_id=report.id,
        report_hash=current_hash,
        prev_hash=prev_hash,
        contract_id=network_cfg.contract_id,
        status="pending",
        source="app",
        meta={"source": "web"},
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.patch(
    "/{report_id}/attestation-attempts/{attempt_id}",
    response_model=AttestationAttemptOut,
)
def fail_attestation_attempt(
    report_id: int,
    attempt_id: int,
    body: AttestationAttemptFail,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectTransaction:
    """Close a pending attempt as failed (declined, rejected, timed out).

    A confirmed transaction is never downgraded; calling this after the proof
    was verified simply returns the confirmed record.
    """
    report = _get_report(db, report_id)
    row = db.scalar(
        select(ProjectTransaction).where(
            ProjectTransaction.id == attempt_id,
            ProjectTransaction.report_id == report.id,
            ProjectTransaction.kind == "report_attestation",
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Attestation attempt not found.")
    if row.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own attestation attempts.",
        )
    if row.status == "confirmed" or row.status == "failed":
        return row
    row.status = "failed"
    row.error_code = (body.error_code or "failed")[:60]
    row.error_message = body.error_message[:500] if body.error_message else None
    db.commit()
    db.refresh(row)
    return row


@router.post(
    "/{report_id}/attestation",
    response_model=ReportAttestationOut,
    status_code=status.HTTP_201_CREATED,
)
def record_attestation(
    report_id: int,
    body: ReportAttestationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReportAttestation:
    """Persist an on-chain attestation after a confirmed Soroban invocation.

    The submitted hash is checked against the server-authoritative content
    hash — a mismatch (report edited after signing) is rejected with 409.
    Re-submitting the same hash is an idempotent update; a new hash (report
    was edited and re-attested) starts a new proof row.
    """
    report = _get_report(db, report_id)
    _require_report_manager(report, user)

    expected = attestation_hash(report)
    if body.report_hash != expected:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Report hash mismatch — the stored report content differs from "
                f"what was signed. Expected {expected}. Re-open the report to "
                "attest its current form."
            ),
        )

    # Trust nothing: confirm on the requested network that this exact
    # transaction exists, succeeded, and invoked attest() with this wallet,
    # hash and report ref. Each network's contract id is pinned to THIS
    # deployment's configured value — the client-supplied id is only
    # cross-checked for a clear error message.
    try:
        network_cfg = settings.stellar_config(body.network)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    if not network_cfg.enabled:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Stellar {network_cfg.label} is not enabled on this deployment"
                + (
                    " — set STELLAR_MAINNET_CONTRACT_ID and STELLAR_MAINNET_ACK=true."
                    if network_cfg.is_mainnet
                    else "."
                )
            ),
        )
    if body.contract_id != network_cfg.contract_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Unknown {network_cfg.label} contract id — this deployment verifies "
                f"attestations against {network_cfg.contract_id}."
            ),
        )
    # Validate prev_hash linkage off-chain for friendly errors before Horizon check.
    if body.prev_hash is not None:
        prev_record = db.scalar(
            select(ReportAttestation).where(
                ReportAttestation.stellar_hash == body.prev_hash,
                ReportAttestation.network == network_cfg.network,
            )
        )
        if prev_record is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="prevHash references unknown attestation — attest the previous version first.",
            )
        if prev_record.report_id != report.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="prevHash must reference the same report_id as the new attestation.",
            )
        if body.prev_hash == body.report_hash:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="prevHash must differ from the new report hash.",
            )

    try:
        horizon_meta = verify_attest_transaction(
            body.tx_hash,
            expected_contract_id=network_cfg.contract_id,
            expected_hash_hex=body.report_hash,
            expected_report_ref=str(report.id),
            expected_wallet=body.wallet,
            expected_prev_hash_hex=body.prev_hash,
            horizon_base=network_cfg.horizon_url,
            network_label=network_cfg.label,
        )
    except TransactionVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))

    verification_meta = {
        **(body.meta or {}),
        **horizon_meta,
        # Off-chain snapshot of the exact canonical content that was attested.
        # Powers field-level "what changed since attestation" comparisons; the
        # raw report content never goes on-chain.
        "canonical_payload": canonical_json(report),
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }

    existing = db.scalar(
        select(ReportAttestation).where(
            ReportAttestation.stellar_hash == body.report_hash,
            ReportAttestation.network == network_cfg.network,
        )
    )
    if existing is not None:
        if existing.report_id != report.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This report hash is already attested under a different report.",
            )
        # Idempotent re-submit: refresh chain pointers/metadata.
        existing.tx_hash = body.tx_hash
        existing.contract_id = network_cfg.contract_id
        existing.network = network_cfg.network
        existing.wallet = body.wallet
        existing.prev_hash = body.prev_hash
        existing.status = "confirmed"
        existing.meta = verification_meta
        existing.last_verified_at = datetime.now(timezone.utc)
        _record_project_transaction(
            db,
            user=user,
            report=report,
            tx_hash=body.tx_hash,
            report_hash=body.report_hash,
            prev_hash=body.prev_hash,
            wallet=body.wallet,
            network=network_cfg.network,
            contract_id=network_cfg.contract_id,
            attempt_id=body.attempt_id,
            ledger=horizon_meta.get("ledger"),
            horizon_meta=horizon_meta,
        )
        db.commit()
        db.refresh(existing)
        return existing

    record = ReportAttestation(
        report_id=report.id,
        stellar_hash=body.report_hash,
        prev_hash=body.prev_hash,
        tx_hash=body.tx_hash,
        contract_id=network_cfg.contract_id,
        network=network_cfg.network,
        wallet=body.wallet,
        status="confirmed",
        meta=verification_meta,
    )
    db.add(record)
    _record_project_transaction(
        db,
        user=user,
        report=report,
        tx_hash=body.tx_hash,
        report_hash=body.report_hash,
        prev_hash=body.prev_hash,
        wallet=body.wallet,
        network=network_cfg.network,
        contract_id=network_cfg.contract_id,
        attempt_id=body.attempt_id,
        ledger=horizon_meta.get("ledger"),
        horizon_meta=horizon_meta,
    )
    db.commit()
    db.refresh(record)
    return record


@router.post("", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def create_report(
    body: ReportCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Report:
    data = body.model_dump(exclude={"area"})
    # Environmental metrics are server-derived, never trusted from the client.
    for field in _REPORT_METRIC_FIELDS:
        data.pop(field, None)
    # Ownership is server-assigned; clients cannot choose an owner.
    report = Report(**data, created_by_id=user.id)
    _apply_snapshot_metrics(db, report)
    report.generated_at = datetime.now(timezone.utc)
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.put("/{report_id}", response_model=ReportOut)
def update_report(
    report_id: int,
    body: ReportUpdate,
    network: str | None = Query(None, description="testnet or mainnet"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReportOut:
    report = _get_report(db, report_id)
    _require_report_manager(report, user)
    patch = body.model_dump(exclude_unset=True)
    # Ignore client-supplied metrics/provenance; recompute after the edit.
    for field in _REPORT_METRIC_FIELDS:
        patch.pop(field, None)
    for field, value in patch.items():
        setattr(report, field, value)
    _apply_snapshot_metrics(db, report)
    report.generated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(report)
    # Re-serialize after the content change: an edit may invalidate existing
    # proofs (attestedCurrent flips to False for the new content hash).
    return _serialize_with_attestations(
        db, [report], _selected_network(network)
    )[0]


@router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    report = _get_report(db, report_id)
    _require_report_manager(report, user)
    db.delete(report)
    db.commit()