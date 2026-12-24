"""Tests for the public confirmed-attestation directory endpoint."""

import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Report, ReportAttestation, User
from app.services.report_hash import attestation_hash

CID = "CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3"
OTHER_CID = "C" + "B" * 55
WALLET_A = "G" + "A" * 55
WALLET_B = "G" + "B" * 55


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False)

    db = TestingSession()
    owner = User(
        email="private-owner@example.test",
        name="Private Owner",
        password_hash="x",
        role="user",
    )
    db.add(owner)
    db.flush()

    report_new = Report(
        title="Newer Proof Report",
        type="Summary",
        status="ready",
        owner=owner,
        recommendations="newer content",
        auto_priority_areas=False,
        generated_at=datetime(2026, 12, 2, tzinfo=timezone.utc),
    )
    report_old = Report(
        title="Older Proof Report",
        type="Summary",
        status="ready",
        owner=owner,
        recommendations="older content",
        auto_priority_areas=False,
        generated_at=datetime(2026, 12, 1, tzinfo=timezone.utc),
    )
    db.add_all([report_new, report_old])
    db.flush()

    new_hash = attestation_hash(report_new)
    old_hash = attestation_hash(report_old)
    db.add_all(
        [
            ReportAttestation(
                report_id=report_new.id,
                stellar_hash=new_hash,
                tx_hash="1" * 64,
                contract_id=CID,
                network="testnet",
                wallet=WALLET_A,
                status="confirmed",
                meta={"ledger": 500, "source": "web"},
                created_at=datetime(2026, 12, 3, 10, 0, tzinfo=timezone.utc),
            ),
            ReportAttestation(
                report_id=report_old.id,
                stellar_hash=old_hash,
                prev_hash=None,
                tx_hash="2" * 64,
                contract_id=CID,
                network="testnet",
                wallet=WALLET_B,
                status="confirmed",
                meta={"ledger": 400, "source": "web"},
                created_at=datetime(2026, 12, 2, 10, 0, tzinfo=timezone.utc),
            ),
            # These rows must never appear in the public confirmed directory.
            ReportAttestation(
                report_id=report_old.id,
                stellar_hash="3" * 64,
                tx_hash="3" * 64,
                contract_id=CID,
                network="testnet",
                wallet=WALLET_A,
                status="failed",
                meta={"ledger": 300},
            ),
            ReportAttestation(
                report_id=report_old.id,
                stellar_hash="4" * 64,
                tx_hash="4" * 64,
                contract_id=CID,
                network="testnet",
                wallet=WALLET_A,
                status="pending",
                meta={"ledger": 200},
            ),
            ReportAttestation(
                report_id=report_new.id,
                stellar_hash="5" * 64,
                tx_hash="5" * 64,
                contract_id=CID,
                network="mainnet",
                wallet=WALLET_A,
                status="confirmed",
                meta={"ledger": 100},
            ),
            ReportAttestation(
                report_id=report_new.id,
                stellar_hash="6" * 64,
                tx_hash="6" * 64,
                contract_id=OTHER_CID,
                network="testnet",
                wallet=WALLET_B,
                status="confirmed",
                meta={"ledger": 50},
            ),
        ]
    )
    db.commit()

    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client, db, report_new.id, report_old.id, new_hash, old_hash
    app.dependency_overrides.clear()
    db.close()


def test_public_directory_lists_confirmed_proofs_and_adoption(client):
    tc, _, report_new_id, report_old_id, new_hash, old_hash = client
    res = tc.get("/api/stellar/attestations?network=testnet")
    assert res.status_code == 200
    data = res.json()

    assert data["network"] == "testnet"
    assert data["contractId"] == CID
    assert data["total"] == 2
    assert data["adoption"] == {
        "network": "testnet",
        "targetAttestations": 3,
        "targetWallets": 2,
        "confirmedAttestations": 2,
        "uniqueWallets": 2,
        "attestationsMet": False,
        "walletsMet": True,
        "latestConfirmedAt": "2026-12-03T10:00:00",
    }

    entries = data["attestations"]
    assert [entry["stellarHash"] for entry in entries] == [new_hash, old_hash]
    first = entries[0]
    assert first["reportId"] == report_new_id
    assert first["reportTitle"] == "Newer Proof Report"
    assert first["wallet"] == WALLET_A
    assert first["ledger"] == 500
    assert first["matchesCurrentContent"] is True
    assert first["publicVerifyPath"] == f"/verify?hash={new_hash}&network=testnet"
    assert first["explorerTxUrl"] == f"https://stellar.expert/explorer/testnet/tx/{'1' * 64}"
    assert entries[1]["reportId"] == report_old_id


def test_public_directory_respects_limit_and_contract_filter(client):
    tc, *_ = client
    limited = tc.get("/api/stellar/attestations?network=testnet&limit=1")
    assert limited.status_code == 200
    body = limited.json()
    assert body["total"] == 2
    assert len(body["attestations"]) == 1
    assert body["adoption"]["confirmedAttestations"] == 2

    other = tc.get(
        f"/api/stellar/attestations?network=testnet&contractId={OTHER_CID}"
    )
    assert other.status_code == 200
    other_body = other.json()
    assert other_body["contractId"] == OTHER_CID
    assert other_body["total"] == 1
    assert other_body["adoption"]["confirmedAttestations"] == 1
    assert other_body["adoption"]["uniqueWallets"] == 1
    assert other_body["attestations"][0]["stellarHash"] == "6" * 64


def test_public_directory_rejects_invalid_network_and_contract(client):
    tc, *_ = client
    bad_network = tc.get("/api/stellar/attestations?network=devnet")
    assert bad_network.status_code == 422
    bad_contract = tc.get("/api/stellar/attestations?network=testnet&contractId=not-a-contract")
    assert bad_contract.status_code == 422
    bad_offset = tc.get("/api/stellar/attestations?network=testnet&offset=-1")
    assert bad_offset.status_code == 422


def test_public_directory_paginates_with_page_metadata(client):
    tc, _, report_new_id, report_old_id, new_hash, old_hash = client

    first = tc.get("/api/stellar/attestations?network=testnet&limit=1&offset=0")
    assert first.status_code == 200
    first_body = first.json()
    assert first_body["total"] == 2
    assert first_body["offset"] == 0
    assert first_body["limit"] == 1
    assert first_body["hasMore"] is True
    assert first_body["nextOffset"] == 1
    assert [entry["stellarHash"] for entry in first_body["attestations"]] == [new_hash]
    assert first_body["attestations"][0]["reportId"] == report_new_id
    # Adoption is global for the contract, not limited to the page/filter.
    assert first_body["adoption"]["confirmedAttestations"] == 2
    assert first_body["adoption"]["uniqueWallets"] == 2

    second = tc.get("/api/stellar/attestations?network=testnet&limit=1&offset=1")
    assert second.status_code == 200
    second_body = second.json()
    assert second_body["total"] == 2
    assert second_body["offset"] == 1
    assert second_body["hasMore"] is False
    assert second_body["nextOffset"] is None
    assert [entry["stellarHash"] for entry in second_body["attestations"]] == [old_hash]
    assert second_body["attestations"][0]["reportId"] == report_old_id

    beyond = tc.get("/api/stellar/attestations?network=testnet&limit=1&offset=5")
    assert beyond.status_code == 200
    beyond_body = beyond.json()
    assert beyond_body["total"] == 2
    assert beyond_body["attestations"] == []
    assert beyond_body["hasMore"] is False
    assert beyond_body["nextOffset"] is None


def test_public_directory_searches_title_report_id_and_hashes(client):
    tc, _, report_new_id, report_old_id, new_hash, old_hash = client

    by_title = tc.get("/api/stellar/attestations?network=testnet&q=NEWER").json()
    assert by_title["total"] == 1
    assert by_title["attestations"][0]["reportId"] == report_new_id

    by_report_id = tc.get(
        f"/api/stellar/attestations?network=testnet&q={report_old_id}"
    ).json()
    assert [entry["reportId"] for entry in by_report_id["attestations"]] == [report_old_id]

    by_digest = tc.get(
        f"/api/stellar/attestations?network=testnet&q={new_hash[:12]}"
    ).json()
    assert by_digest["total"] == 1
    assert by_digest["attestations"][0]["stellarHash"] == new_hash
    assert by_digest["attestations"][0]["reportId"] == report_new_id

    no_match = tc.get("/api/stellar/attestations?network=testnet&q=zzz-no-match").json()
    assert no_match["total"] == 0
    assert no_match["attestations"] == []
    assert no_match["adoption"]["confirmedAttestations"] == 2

    # Search combines with pagination using the filtered total.
    paged = tc.get(
        "/api/stellar/attestations?network=testnet&q=report&limit=1&offset=0"
    ).json()
    assert paged["total"] == 2
    assert len(paged["attestations"]) == 1
    assert paged["hasMore"] is True


def test_public_directory_filters_by_current_content_status(client):
    tc, db, report_new_id, report_old_id, new_hash, old_hash = client
    report = db.get(Report, report_old_id)
    report.recommendations = "edited after attestation"
    db.commit()

    current = tc.get(
        "/api/stellar/attestations?network=testnet&matchesCurrentContent=true"
    )
    assert current.status_code == 200
    current_body = current.json()
    assert current_body["total"] == 1
    assert [entry["stellarHash"] for entry in current_body["attestations"]] == [new_hash]
    assert current_body["attestations"][0]["matchesCurrentContent"] is True
    assert current_body["adoption"]["confirmedAttestations"] == 2

    stale = tc.get(
        "/api/stellar/attestations?network=testnet&matchesCurrentContent=false"
    )
    assert stale.status_code == 200
    stale_body = stale.json()
    assert stale_body["total"] == 1
    assert [entry["stellarHash"] for entry in stale_body["attestations"]] == [old_hash]
    assert stale_body["attestations"][0]["matchesCurrentContent"] is False
    assert stale_body["attestations"][0]["reportId"] == report_old_id


def test_public_directory_does_not_expose_owner_details(client):
    tc, *_ = client
    res = tc.get("/api/stellar/attestations?network=testnet")
    assert res.status_code == 200
    serialized = res.text
    assert "private-owner@example.test" not in serialized
    assert "Private Owner" not in serialized
    assert "ownerId" not in serialized
    assert "email" not in serialized


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q"]))
