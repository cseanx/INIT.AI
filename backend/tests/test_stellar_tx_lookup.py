"""Tests for public transaction-hash lookup and Horizon attest resolution."""

import base64
import struct
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import stellar as stellar_api
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Report, ReportAttestation
from app.services import stellar_verify as sv
from app.services.report_hash import attestation_hash

CID = "CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3"
HASH = "ab" * 32
PREV = "ef" * 32
TX = "cd" * 32
WALLET = "GBBU32EB3VNOIGDS6GUJ6JWWONQ6NP73BRG6IVE5D4BV3LCTYEJJFAHY"


def _contract_scv_b64(contract_id):
    key = sv.strkey_to_ed25519(contract_id)
    return base64.b64encode(struct.pack(">II", 18, 1) + key).decode()


def _fake_horizon(monkeypatch, *, successful=True, include_params=True):
    tx = {
        "successful": successful,
        "ledger": 321,
        "created_at": "2026-12-15T00:00:00Z",
        "_links": {
            "operations": {
                "href": f"https://horizon-testnet.stellar.org/transactions/{TX}/operations{{?cursor,limit,order}}"
            }
        },
    }
    parameters = []
    if include_params:
        parameters = [
            {"value": _contract_scv_b64(CID), "type": "Address"},
            {"value": sv.scv_symbol_b64("attest"), "type": "Sym"},
            {"value": sv.scv_address_b64(WALLET), "type": "Address"},
            {"value": sv.scv_bytes_b64(HASH), "type": "Bytes"},
            {"value": sv.scv_string_b64("7"), "type": "Str"},
            {"value": sv.scv_bytes_b64(PREV), "type": "Bytes"},
        ]
    ops = {"_embedded": {"records": [{"type": "invoke_host_function", "parameters": parameters}]}}

    def fake_get(path_or_url, horizon_base=sv.HORIZON_BASE, network_label="Testnet"):
        if path_or_url.startswith("/transactions/") and "/operations" not in path_or_url:
            return tx
        return ops

    monkeypatch.setattr(sv, "_horizon_get", fake_get)


def test_resolve_attest_transaction_decodes_parameters(monkeypatch):
    _fake_horizon(monkeypatch)
    resolved = sv.resolve_attest_transaction(TX)
    assert resolved == {
        "contract_id": CID,
        "wallet": WALLET,
        "hash": HASH,
        "report_ref": "7",
        "prev_hash": PREV,
        "ledger": 321,
        "recorded_at": "2026-12-15T00:00:00Z",
    }


def test_resolve_attest_transaction_rejects_failed_tx(monkeypatch):
    _fake_horizon(monkeypatch, successful=False)
    with pytest.raises(sv.TransactionVerificationError, match="failed on-chain"):
        sv.resolve_attest_transaction(TX)


def test_resolve_attest_transaction_rejects_non_attest_tx(monkeypatch):
    _fake_horizon(monkeypatch, include_params=False)
    with pytest.raises(sv.TransactionVerificationError, match="does not contain"):
        sv.resolve_attest_transaction(TX)


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False)

    db = TestingSession()
    report = Report(
        title="Tx Lookup Report",
        type="Summary",
        status="ready",
        recommendations="v1 content",
        auto_priority_areas=False,
        generated_at=datetime(2026, 8, 24, tzinfo=timezone.utc),
    )
    db.add(report)
    db.flush()
    record = ReportAttestation(
        report_id=report.id,
        stellar_hash=attestation_hash(report),
        tx_hash="a" * 64,
        contract_id=CID,
        network="testnet",
        wallet=WALLET,
        status="confirmed",
        meta={"source": "test", "ledger": 999},
    )
    db.add(record)
    db.commit()

    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client, report.id, record.stellar_hash
    app.dependency_overrides.clear()
    db.close()


def test_tx_lookup_prefers_mirror_record(client):
    tc, report_id, report_hash = client
    res = tc.get(f"/api/stellar/attestation/tx/{'a' * 64}?network=testnet")
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == "mirror"
    assert data["stellarHash"] == report_hash
    assert data["reportRef"] == str(report_id)
    assert data["ledger"] == 999
    assert data["mirror"]["reportTitle"] == "Tx Lookup Report"
    assert data["mirror"]["matchesCurrentContent"] is True


def test_tx_lookup_falls_back_to_horizon(client, monkeypatch):
    tc, _, _ = client
    monkeypatch.setattr(
        stellar_api,
        "resolve_attest_transaction",
        lambda tx_hash, **kwargs: {
            "contract_id": CID,
            "wallet": WALLET,
            "hash": HASH,
            "report_ref": "smoke-test",
            "prev_hash": PREV,
            "ledger": 321,
            "recorded_at": "2026-12-15T00:00:00Z",
        },
    )
    res = tc.get(f"/api/stellar/attestation/tx/{'b' * 64}?network=testnet")
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == "horizon"
    assert data["mirror"] is None
    assert data["stellarHash"] == HASH
    assert data["prevHash"] == PREV
    assert data["reportRef"] == "smoke-test"
    assert data["wallet"] == WALLET
    assert data["ledger"] == 321


def test_tx_lookup_rejects_invalid_hash(client):
    tc, _, _ = client
    res = tc.get("/api/stellar/attestation/tx/not-a-hash")
    assert res.status_code == 422


def test_tx_lookup_maps_horizon_not_found_to_404(client, monkeypatch):
    tc, _, _ = client

    def raise_not_found(tx_hash, **kwargs):
        raise sv.TransactionVerificationError("Transaction not found on Stellar Testnet.")

    monkeypatch.setattr(stellar_api, "resolve_attest_transaction", raise_not_found)
    res = tc.get(f"/api/stellar/attestation/tx/{'c' * 64}?network=testnet")
    assert res.status_code == 404
    assert "not found" in res.json()["detail"].lower()
