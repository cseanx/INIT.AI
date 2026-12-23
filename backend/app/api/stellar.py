"""Public Stellar verification endpoints.

Minimal by design — everything else lives under /reports (see reports.py).
Read-only: no wallet material ever reaches the backend.
Week 2 adds: GeoJSON hashing + RPC simulation proxy (both stdlib-only).
"""

import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, field_validator
from pydantic.alias_generators import to_camel
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.db.session import get_db
from app.models import ReportAttestation
from app.services.geojson_hash import canonical_geojson, geojson_hash
from app.services.report_hash import attestation_hash
from app.services.stellar_simulate import (
    StellarRpcError,
    simulate_transaction,
)
from app.services.stellar_verify import (
    TransactionVerificationError,
    resolve_attest_transaction,
)

router = APIRouter(prefix="/stellar", tags=["stellar"])

_HEX64 = re.compile(r"^[0-9a-f]{64}$")
_CONTRACT_ID = re.compile(r"^C[A-Z2-7]{55}$")

_EXAMPLE_CONTRACT = "CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3"
_EXAMPLE_DIGEST = "1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b"
_EXAMPLE_TX = "4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532"
_EXAMPLE_WALLET = "GC4L7RVGONPWCAE7SUT2M4RPUDFZ7TAOUTJ62A26U4KIVUG4IQ4KZ4XR"
_LOOKUP_EXAMPLE = {
    "stellarHash": _EXAMPLE_DIGEST,
    "prevHash": None,
    "txHash": _EXAMPLE_TX,
    "contractId": _EXAMPLE_CONTRACT,
    "network": "testnet",
    "wallet": _EXAMPLE_WALLET,
    "status": "confirmed",
    "createdAt": "2026-12-17T00:23:01Z",
    "reportId": 22,
    "reportTitle": "Q3 Urban Heat Assessment",
    "matchesCurrentContent": True,
}
_DIRECTORY_EXAMPLE = {
    "network": "testnet",
    "contractId": _EXAMPLE_CONTRACT,
    "total": 9,
    "offset": 0,
    "limit": 20,
    "hasMore": False,
    "nextOffset": None,
    "adoption": {
        "network": "testnet",
        "targetAttestations": 3,
        "targetWallets": 2,
        "confirmedAttestations": 9,
        "uniqueWallets": 8,
        "attestationsMet": True,
        "walletsMet": True,
        "latestConfirmedAt": "2026-12-21T02:18:39.108877Z",
    },
    "attestations": [
        {
            "stellarHash": _EXAMPLE_DIGEST,
            "prevHash": None,
            "txHash": _EXAMPLE_TX,
            "contractId": _EXAMPLE_CONTRACT,
            "network": "testnet",
            "wallet": _EXAMPLE_WALLET,
            "reportId": 22,
            "reportTitle": "Q3 Urban Heat Assessment",
            "ledger": 6288665,
            "createdAt": "2026-12-17T00:23:01Z",
            "matchesCurrentContent": True,
            "publicVerifyPath": f"/verify?hash={_EXAMPLE_DIGEST}&network=testnet",
            "explorerTxUrl": f"https://stellar.expert/explorer/testnet/tx/{_EXAMPLE_TX}",
        }
    ],
}
_TX_LOOKUP_EXAMPLE = {
    "txHash": _EXAMPLE_TX,
    "network": "testnet",
    "stellarHash": _EXAMPLE_DIGEST,
    "prevHash": None,
    "contractId": _EXAMPLE_CONTRACT,
    "wallet": _EXAMPLE_WALLET,
    "reportRef": "22",
    "ledger": 6288665,
    "recordedAt": "2026-12-17T00:23:01Z",
    "source": "mirror",
    "mirror": _LOOKUP_EXAMPLE,
}
_SIMULATE_EXAMPLE = {
    "ok": True,
    "code": "OK",
    "message": "Simulation succeeded — the transaction is ready to sign.",
    "data": {"rpcResult": {"minResourceFee": "100", "latestLedger": 6405235}},
}


class GeoJsonHashRequest(BaseModel):
    """Arbitrary GeoJSON object to hash deterministically (Week 2 pipeline)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    geojson: dict[str, Any]


class GeoJsonHashResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    canonical_json: str
    hash: str


class SimulateRequest(BaseModel):
    """Unsigned (or signed-but-unsubmitted) transaction envelope, base64 XDR."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    xdr: str
    # Requested network; defaults to the deployment's primary network.
    network: str | None = None

    @field_validator("xdr")
    @classmethod
    def _xdr_present(cls, value: str) -> str:
        if not value or len(value.strip()) < 16:
            raise ValueError("xdr must be a base64 transaction envelope.")
        return value.strip()


class SimulateResponse(BaseModel):
    """Structured simulation result with stable `code` (see docs/rpc-errors.md)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    ok: bool
    code: str
    message: str
    data: dict[str, Any] | None = None


class AttestationLookup(BaseModel):
    """A proof resolved by hash, plus whether it still matches the report."""

    model_config = ConfigDict(from_attributes=True, alias_generator=to_camel, populate_by_name=True)

    stellar_hash: str
    prev_hash: str | None = None
    tx_hash: str
    contract_id: str
    network: str
    wallet: str
    status: str
    created_at: object
    report_id: int
    report_title: str
    """True when the attested hash equals the report's CURRENT content hash."""
    matches_current_content: bool


class TxAttestationLookup(BaseModel):
    """A proof resolved by Stellar transaction hash (mirror record or Horizon)."""

    model_config = ConfigDict(from_attributes=True, alias_generator=to_camel, populate_by_name=True)

    tx_hash: str
    network: str
    stellar_hash: str
    prev_hash: str | None = None
    contract_id: str
    wallet: str
    report_ref: str
    ledger: int | None = None
    recorded_at: str | None = None
    source: str
    mirror: AttestationLookup | None = None


class PublicAttestationEntry(BaseModel):
    """One confirmed proof in the public directory (no owner/account details)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    stellar_hash: str
    prev_hash: str | None = None
    tx_hash: str
    contract_id: str
    network: str
    wallet: str
    report_id: int
    report_title: str
    ledger: int | None = None
    created_at: object
    matches_current_content: bool
    public_verify_path: str
    explorer_tx_url: str


class PublicAdoptionSummary(BaseModel):
    """Public sprint adoption counts for the selected network + contract."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    network: str
    target_attestations: int = 3
    target_wallets: int = 2
    confirmed_attestations: int = 0
    unique_wallets: int = 0
    attestations_met: bool = False
    wallets_met: bool = False
    latest_confirmed_at: object | None = None


class PublicAttestationDirectory(BaseModel):
    """Public confirmed-proof directory + adoption snapshot."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    network: str
    contract_id: str
    total: int
    offset: int = 0
    limit: int = 20
    has_more: bool = False
    next_offset: int | None = None
    adoption: PublicAdoptionSummary
    attestations: list[PublicAttestationEntry]


def _attestation_lookup_from_record(record: ReportAttestation) -> AttestationLookup:
    matches = False
    if record.report is not None:
        matches = attestation_hash(record.report) == record.stellar_hash
    return AttestationLookup(
        stellar_hash=record.stellar_hash,
        prev_hash=record.prev_hash,
        tx_hash=record.tx_hash,
        contract_id=record.contract_id,
        network=record.network,
        wallet=record.wallet,
        status=record.status,
        created_at=record.created_at,
        report_id=record.report_id,
        report_title=record.report.title if record.report else "",
        matches_current_content=matches,
    )


def _select_network(network: str | None) -> str:
    selected = (network or settings.stellar_network).strip().lower()
    if selected not in ("testnet", "mainnet"):
        raise HTTPException(status_code=422, detail="network must be 'testnet' or 'mainnet'.")
    return selected


@router.post("/geojson-hash", response_model=GeoJsonHashResponse)
def hash_geojson(body: GeoJsonHashRequest) -> GeoJsonHashResponse:
    """Week 2: SHA-256 GeoJSON hashing pipeline (deterministic, public).

    Accepts any GeoJSON object (FeatureCollection, Feature, Geometry),
    canonicalizes per `initai-canonical-v1` GeoJSON annex
    (`docs/canonical-v1.md` §2, `backend/app/services/geojson_hash.py`):
    sorted keys, 6-decimal coordinate rounding, compact UTF-8, SHA-256.
    """
    canonical = canonical_geojson(body.geojson)
    return GeoJsonHashResponse(canonical_json=canonical, hash=geojson_hash(body.geojson))


@router.post(
    "/simulate",
    response_model=SimulateResponse,
    summary="Simulate a Soroban attestation transaction",
    responses={
        200: {
            "description": "Structured simulation result with a stable code.",
            "content": {"application/json": {"example": _SIMULATE_EXAMPLE}},
        }
    },
)
def simulate(body: SimulateRequest) -> SimulateResponse:
    """Week 2: Soroban RPC simulation proxy with structured errors.

    Forwards the supplied (unsigned) XDR to the configured network's
    `simulateTransaction` via `backend/app/services/stellar_simulate.py`
    (stdlib only, no keys).
    Returns stable `code` values documented in `docs/rpc-errors.md`:
    OK, DUPLICATE_HASH, UNKNOWN_PREV, REPORT_MISMATCH, CONTRACT_ERROR,
    INVALID_XDR. Transport failures surface as 502 with RPC_UNREACHABLE /
    RPC_HTTP_ERROR.
    """
    selected = (body.network or settings.stellar_network).strip().lower()
    try:
        network_cfg = settings.stellar_config(selected)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not network_cfg.enabled:
        raise HTTPException(
            status_code=422,
            detail=f"Stellar {network_cfg.label} is not enabled on this deployment.",
        )

    try:
        result = simulate_transaction(
            body.xdr,
            rpc_url=network_cfg.rpc_url,
            network_label=network_cfg.label,
        )
    except StellarRpcError as exc:
        status = 502 if exc.code in ("RPC_UNREACHABLE", "RPC_HTTP_ERROR", "TIMEOUT") else 422
        raise HTTPException(status_code=status, detail={"code": exc.code, "message": str(exc), "detail": exc.detail})
    return SimulateResponse(ok=result.ok, code=result.code, message=result.message, data=result.data)


@router.get(
    "/attestations",
    response_model=PublicAttestationDirectory,
    summary="List confirmed public attestations",
    responses={
        200: {
            "description": "Confirmed proofs for the contract plus the global adoption snapshot.",
            "content": {"application/json": {"example": _DIRECTORY_EXAMPLE}},
        }
    },
)
def list_public_attestations(
    network: str | None = Query(None, description="testnet or mainnet"),
    contract_id: str | None = Query(
        None,
        alias="contractId",
        description="Optional Stellar contract id (defaults to this deployment's network contract).",
    ),
    q: str | None = Query(
        None,
        max_length=120,
        description="Case-insensitive search across report title, report reference, digest, wallet, and tx hash.",
    ),
    matches_current_content: bool | None = Query(
        None,
        alias="matchesCurrentContent",
        description="Filter by whether the report's current content still matches the attested digest.",
    ),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> PublicAttestationDirectory:
    """Public, login-free directory of confirmed attestations for a contract.

    Only proof metadata is returned (digest, tx hash, wallet, ledger, report
    reference/title and current-content status). No owner names, emails, or
    report bodies are exposed. The adoption snapshot uses the same Testnet
    target as the developer card: >= 3 attestations across >= 2 wallets, and
    remains global to the contract regardless of search/filter/pagination.
    """
    selected = _select_network(network)
    network_cfg = settings.stellar_config(selected)
    contract = (contract_id or network_cfg.contract_id or "").strip()
    if not contract:
        raise HTTPException(
            status_code=422,
            detail=f"No Stellar {network_cfg.label} contract is configured for this deployment.",
        )
    if not _CONTRACT_ID.match(contract):
        raise HTTPException(status_code=422, detail="contractId must be a valid 56-character Stellar contract id.")
    if not network_cfg.enabled:
        raise HTTPException(
            status_code=422,
            detail=f"Stellar {network_cfg.label} is not enabled on this deployment.",
        )

    filters = (
        ReportAttestation.network == selected,
        ReportAttestation.contract_id == contract,
        ReportAttestation.status == "confirmed",
    )
    adoption_rows = db.execute(
        select(ReportAttestation.wallet, ReportAttestation.created_at).where(*filters)
    ).all()
    unique_wallets = len({row[0] for row in adoption_rows if row[0]})
    latest_confirmed = max(
        (row[1] for row in adoption_rows if row[1] is not None),
        default=None,
    )
    confirmed_count = len(adoption_rows)
    adoption = PublicAdoptionSummary(
        network=selected,
        target_attestations=3,
        target_wallets=2,
        confirmed_attestations=confirmed_count,
        unique_wallets=unique_wallets,
        attestations_met=confirmed_count >= 3,
        wallets_met=unique_wallets >= 2,
        latest_confirmed_at=latest_confirmed,
    )

    records = list(
        db.scalars(
            select(ReportAttestation)
            .options(joinedload(ReportAttestation.report))
            .where(*filters)
            .order_by(ReportAttestation.created_at.desc(), ReportAttestation.id.desc())
        ).unique()
    )
    explorer_path = "public" if selected == "mainnet" else "testnet"
    entries: list[PublicAttestationEntry] = []
    for record in records:
        meta = record.meta if isinstance(record.meta, dict) else {}
        ledger = meta.get("ledger")
        matches = bool(
            record.report is not None
            and attestation_hash(record.report) == record.stellar_hash
        )
        entries.append(
            PublicAttestationEntry(
                stellar_hash=record.stellar_hash,
                prev_hash=record.prev_hash,
                tx_hash=record.tx_hash,
                contract_id=record.contract_id,
                network=record.network,
                wallet=record.wallet,
                report_id=record.report_id,
                report_title=record.report.title if record.report else "",
                ledger=ledger if isinstance(ledger, int) else None,
                created_at=record.created_at,
                matches_current_content=matches,
                public_verify_path=f"/verify?hash={record.stellar_hash}&network={selected}",
                explorer_tx_url=f"https://stellar.expert/explorer/{explorer_path}/tx/{record.tx_hash}",
            )
        )

    query = (q or "").strip().lower()
    if query:
        entries = [
            entry
            for entry in entries
            if query in entry.report_title.lower()
            or str(entry.report_id) == query
            or (
                len(query) >= 4
                and (
                    query in entry.stellar_hash.lower()
                    or query in entry.tx_hash.lower()
                    or query in entry.wallet.lower()
                )
            )
        ]
    if matches_current_content is not None:
        entries = [
            entry
            for entry in entries
            if entry.matches_current_content is matches_current_content
        ]

    filtered_total = len(entries)
    page = entries[offset : offset + limit]
    next_offset = offset + limit if offset + limit < filtered_total else None

    return PublicAttestationDirectory(
        network=selected,
        contract_id=contract,
        total=filtered_total,
        offset=offset,
        limit=limit,
        has_more=next_offset is not None,
        next_offset=next_offset,
        adoption=adoption,
        attestations=page,
    )


@router.get(
    "/attestation/{report_hash}",
    response_model=AttestationLookup,
    summary="Look up an attestation by report digest",
    responses={
        200: {
            "description": "Stored proof record with current-content comparison.",
            "content": {"application/json": {"example": _LOOKUP_EXAMPLE}},
        }
    },
)
def lookup_attestation(
    report_hash: str,
    network: str | None = Query(None, description="testnet or mainnet"),
    db: Session = Depends(get_db),
) -> AttestationLookup:
    """Resolve an attestation by its 64-hex SHA-256.

    Public by design: auditors verify proofs without authentication and
    without knowing which report produced them. `matchesCurrentContent`
    tells the caller whether the linked report has been edited since the
    proof was made.
    """
    if not _HEX64.match(report_hash):
        raise HTTPException(status_code=422, detail="reportHash must be 64 hex characters.")

    selected = _select_network(network)
    record = db.scalar(
        select(ReportAttestation).where(
            ReportAttestation.stellar_hash == report_hash,
            ReportAttestation.network == selected,
        )
    )
    if record is None:
        raise HTTPException(status_code=404, detail="No attestation exists for this hash.")

    return _attestation_lookup_from_record(record)


@router.get(
    "/attestation/tx/{tx_hash}",
    response_model=TxAttestationLookup,
    summary="Look up an attestation by transaction hash",
    responses={
        200: {
            "description": "Mirror or Horizon-resolved proof for the transaction hash.",
            "content": {"application/json": {"example": _TX_LOOKUP_EXAMPLE}},
        }
    },
)
def lookup_attestation_by_tx(
    tx_hash: str,
    network: str | None = Query(None, description="testnet or mainnet"),
    db: Session = Depends(get_db),
) -> TxAttestationLookup:
    """Resolve an attestation by Stellar transaction hash.

    Public by design. Uses INIT.AI's mirror record first; when the transaction
    is not mirrored (e.g. written outside the app), decodes the confirmed
    `attest` invocation from Horizon so an auditor with only a tx hash can
    still find the digest to verify.
    """
    normalized_tx = tx_hash.lower()
    if not _HEX64.match(normalized_tx):
        raise HTTPException(status_code=422, detail="txHash must be 64 hex characters.")
    selected = _select_network(network)

    record = db.scalar(
        select(ReportAttestation).where(
            ReportAttestation.tx_hash == normalized_tx,
            ReportAttestation.network == selected,
        )
    )
    if record is not None:
        meta = record.meta if isinstance(record.meta, dict) else {}
        ledger = meta.get("ledger")
        created_at = record.created_at
        return TxAttestationLookup(
            tx_hash=record.tx_hash,
            network=record.network,
            stellar_hash=record.stellar_hash,
            prev_hash=record.prev_hash,
            contract_id=record.contract_id,
            wallet=record.wallet,
            report_ref=str(record.report_id),
            ledger=ledger if isinstance(ledger, int) else None,
            recorded_at=(
                created_at.isoformat()
                if hasattr(created_at, "isoformat")
                else (str(created_at) if created_at else None)
            ),
            source="mirror",
            mirror=_attestation_lookup_from_record(record),
        )

    try:
        network_cfg = settings.stellar_config(selected)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        resolved = resolve_attest_transaction(
            normalized_tx,
            horizon_base=network_cfg.horizon_url,
            network_label=network_cfg.label,
        )
    except TransactionVerificationError as exc:
        message = str(exc)
        lowered = message.lower()
        if "not found" in lowered:
            status_code = 404
        elif "could not reach" in lowered or "returned http" in lowered:
            status_code = 502
        else:
            status_code = 422
        raise HTTPException(status_code=status_code, detail=message) from exc

    return TxAttestationLookup(
        tx_hash=normalized_tx,
        network=selected,
        stellar_hash=resolved["hash"],
        prev_hash=resolved.get("prev_hash"),
        contract_id=resolved["contract_id"],
        wallet=resolved["wallet"],
        report_ref=str(resolved.get("report_ref") or ""),
        ledger=resolved.get("ledger") if isinstance(resolved.get("ledger"), int) else None,
        recorded_at=resolved.get("recorded_at"),
        source="horizon",
        mirror=None,
    )