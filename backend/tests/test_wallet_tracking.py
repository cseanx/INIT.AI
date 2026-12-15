"""Tests for wallet linking, attestation attempts, and project transaction tracking."""

from __future__ import annotations

import base64
import struct
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import (
    ProjectTransaction,
    Report,
    ReportAttestation,
    User,
    UserWallet,
    WalletLinkChallenge,
)
from app.services import stellar_codec as codec
from app.services.report_hash import attestation_hash
from app.services.stellar_verify import (
    scv_address_b64,
    scv_bytes_b64,
    scv_string_b64,
    scv_symbol_b64,
    strkey_to_ed25519,
)
from app.services.wallet_indexer import (
    parse_attest_operation,
    record_chain_attestation,
    sync_wallet,
)
from app.services.wallet_link import (
    SEP53_PREFIX,
    build_link_message,
    verify_wallet_link_signature,
)

TESTNET_CONTRACT = settings.stellar_testnet_contract_id


def _keypair() -> tuple[Ed25519PrivateKey, str]:
    private = Ed25519PrivateKey.generate()
    raw = private.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )
    return private, codec.strkey_encode(6 << 3, raw)


def _sign(
    private: Ed25519PrivateKey,
    message: str,
    *,
    sep53: bool = True,
    legacy_prefix: bool = False,
) -> str:
    """Sign a message the way Freighter does (current SEP-53 signs the
    SHA-256 digest of the prefixed bytes). ``legacy_prefix`` / ``sep53=False``
    reproduce older wallet behaviours for compatibility tests."""
    import hashlib

    message_bytes = message.encode("utf-8")
    if sep53:
        payload = hashlib.sha256(SEP53_PREFIX + message_bytes).digest()
    elif legacy_prefix:
        payload = SEP53_PREFIX + message_bytes
    else:
        payload = message_bytes
    return base64.b64encode(private.sign(payload)).decode("ascii")


def _scv_contract_b64(contract_id: str) -> str:
    raw = struct.pack(">II", 18, 1) + strkey_to_ed25519(contract_id)
    return base64.b64encode(raw).decode("ascii")


def _new_report(db, owner: User, title: str = "Heat Report") -> Report:
    report = Report(
        title=title,
        type="Summary",
        status="ready",
        city="Quezon City",
        recommendations="Plant trees.",
        auto_priority_areas=False,
        created_by_id=owner.id,
        generated_at=datetime(2026, 12, 1, tzinfo=timezone.utc),
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@pytest.fixture()
def env(monkeypatch):
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False)
    db = TestingSession()

    user1 = User(email="alice@lgu.gov.ph", name="Alice", password_hash="x", role="Climate Analyst")
    user2 = User(email="bob@lgu.gov.ph", name="Bob", password_hash="x", role="LGU Administrator")
    dev = User(email="dev@rain.systems", name="Dev", password_hash="x", role="Climate Analyst")
    db.add_all([user1, user2, dev])
    db.commit()
    for u in (user1, user2, dev):
        db.refresh(u)

    state = {"user": user1}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]

    from app.api import reports as reports_module

    monkeypatch.setattr(
        reports_module,
        "verify_attest_transaction",
        lambda *args, **kwargs: {"ledger": 4242, "verified_via": "stub"},
    )
    monkeypatch.setattr(settings, "developer_emails", "dev@rain.systems")

    with TestClient(app) as tc:
        yield tc, db, state, user1, user2, dev
    app.dependency_overrides.clear()
    db.close()


def test_signed_message_link_flow_and_wallet_uniqueness(env):
    tc, db, state, user1, user2, _dev = env
    private, public_key = _keypair()

    res = tc.post(
        "/api/wallets/link-challenge",
        json={"publicKey": public_key, "network": "testnet"},
    )
    assert res.status_code == 201, res.text
    challenge = res.json()
    assert public_key in challenge["message"]
    assert "INIT.AI wallet ownership proof" in challenge["message"]

    # Bad signature is rejected and does not consume the challenge.
    bad = tc.post(
        "/api/wallets/link",
        json={"challengeId": challenge["challengeId"], "signedMessage": base64.b64encode(b"x" * 64).decode()},
    )
    assert bad.status_code == 400

    good = tc.post(
        "/api/wallets/link",
        json={
            "challengeId": challenge["challengeId"],
            "signedMessage": _sign(private, challenge["message"]),
        },
    )
    assert good.status_code == 200, good.text
    wallet = good.json()
    assert wallet["publicKey"] == public_key
    assert wallet["verifiedVia"] == "signature"
    assert wallet["owner"]["id"] == user1.id

    # A challenge is single-use.
    reused = tc.post(
        "/api/wallets/link",
        json={
            "challengeId": challenge["challengeId"],
            "signedMessage": _sign(private, challenge["message"]),
        },
    )
    assert reused.status_code == 409

    # A second account cannot claim the same wallet.
    state["user"] = user2
    conflict = tc.post(
        "/api/wallets/link-challenge",
        json={"publicKey": public_key, "network": "testnet"},
    )
    assert conflict.status_code == 409

    # Wallets are per-user.
    assert tc.get("/api/wallets").json() == []
    state["user"] = user1
    assert len(tc.get("/api/wallets").json()) == 1


def test_sep53_reference_vector_verifies():
    """Official SEP-53 test vector (spec v1.0.0): Freighter-compatible wallets
    sign SHA-256("Stellar Signed Message:\\n" + message)."""
    address = "GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L"
    signature = (
        "fO5dbYhXUhBMhe6kId/cuVq/AfEnHRHEvsP8vXh03M1uLpi5e46yO2Q8rEBzu3feXQewcQE5GArp88u6ePK6BA=="
    )
    assert verify_wallet_link_signature(address, "Hello, World!", signature) is True
    assert verify_wallet_link_signature(address, "Hello, World?", signature) is False


def test_verify_accepts_legacy_encodings_and_rejects_tampering():
    private, public_key = _keypair()
    message = build_link_message(public_key, "testnet", "nonce-123", "2026-12-15T00:00:00+00:00")
    # Current SEP-53 (hashed), legacy prefixed raw, raw message.
    assert verify_wallet_link_signature(public_key, message, _sign(private, message)) is True
    assert (
        verify_wallet_link_signature(
            public_key, message, _sign(private, message, sep53=False, legacy_prefix=True)
        )
        is True
    )
    assert (
        verify_wallet_link_signature(public_key, message, _sign(private, message, sep53=False))
        is True
    )
    # Signature for a different message or by a different wallet must fail.
    other_message = message.replace("nonce-123", "nonce-999")
    assert verify_wallet_link_signature(public_key, other_message, _sign(private, message)) is False
    _other_private, other_public = _keypair()
    assert verify_wallet_link_signature(other_public, message, _sign(private, message)) is False


def test_link_accepts_raw_message_signature_and_rejects_expired(env):
    tc, db, state, user1, _user2, _dev = env
    private, public_key = _keypair()
    challenge = tc.post(
        "/api/wallets/link-challenge",
        json={"publicKey": public_key, "network": "testnet"},
    ).json()
    raw_sig = _sign(private, challenge["message"], sep53=False)
    res = tc.post(
        "/api/wallets/link",
        json={"challengeId": challenge["challengeId"], "signedMessage": raw_sig},
    )
    assert res.status_code == 200, res.text

    _priv2, public_key2 = _keypair()
    challenge2 = tc.post(
        "/api/wallets/link-challenge",
        json={"publicKey": public_key2, "network": "testnet"},
    ).json()
    row = db.get(WalletLinkChallenge, challenge2["challengeId"])
    row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    expired = tc.post(
        "/api/wallets/link",
        json={"challengeId": challenge2["challengeId"], "signedMessage": base64.b64encode(b"0" * 64).decode()},
    )
    assert expired.status_code == 400
    assert "expired" in expired.json()["detail"].lower()


def test_attestation_attempt_lifecycle_autolink_and_visibility(env):
    tc, db, state, user1, user2, _dev = env
    _private, public_key = _keypair()
    report = _new_report(db, user1)
    expected_hash = attestation_hash(report)

    # Attempt is recorded as pending before signing, with server-derived hash.
    attempt = tc.post(
        f"/api/reports/{report.id}/attestation-attempts",
        json={"wallet": public_key, "network": "testnet"},
    )
    assert attempt.status_code == 201, attempt.text
    a = attempt.json()
    assert a["status"] == "pending"
    assert a["reportHash"] == expected_hash
    assert a["prevHash"] is None
    # Repeated call reuses the same pending attempt.
    again = tc.post(
        f"/api/reports/{report.id}/attestation-attempts",
        json={"wallet": public_key, "network": "testnet"},
    )
    assert again.json()["id"] == a["id"]

    # Declined signing marks it failed (and does not link the wallet).
    failed = tc.patch(
        f"/api/reports/{report.id}/attestation-attempts/{a['id']}",
        json={"errorCode": "declined", "errorMessage": "Signature declined in wallet."},
    )
    assert failed.status_code == 200, failed.text
    assert failed.json()["status"] == "failed"
    assert failed.json()["errorCode"] == "declined"
    assert db.scalar(select(UserWallet)) is None

    # A fresh pending attempt is created for the next try.
    a2 = tc.post(
        f"/api/reports/{report.id}/attestation-attempts",
        json={"wallet": public_key, "network": "testnet"},
    ).json()
    assert a2["id"] != a["id"]

    tx_hash = "ab" * 32
    recorded = tc.post(
        f"/api/reports/{report.id}/attestation",
        json={
            "reportHash": expected_hash,
            "txHash": tx_hash,
            "contractId": TESTNET_CONTRACT,
            "network": "testnet",
            "wallet": public_key,
            "attemptId": a2["id"],
            "meta": {"source": "test"},
        },
    )
    assert recorded.status_code == 201, recorded.text

    # Attempt was confirmed, wallet auto-linked via the verified attestation.
    rows = list(db.scalars(select(ProjectTransaction).order_by(ProjectTransaction.id)))
    assert [r.status for r in rows] == ["failed", "confirmed"]
    confirmed = rows[-1]
    assert confirmed.tx_hash == tx_hash
    assert confirmed.ledger == 4242
    assert confirmed.user_id == user1.id
    assert confirmed.report_id == report.id
    wallet = db.scalar(select(UserWallet))
    assert wallet.public_key == public_key
    assert wallet.user_id == user1.id
    assert wallet.verified_via == "attestation"

    # Confirmed attempts cannot be downgraded.
    patch = tc.patch(
        f"/api/reports/{report.id}/attestation-attempts/{a2['id']}",
        json={"errorCode": "oops"},
    )
    assert patch.json()["status"] == "confirmed"

    # Owner sees own wallets + transactions.
    overview = tc.get("/api/transactions/overview").json()
    assert overview["canViewAll"] is False
    assert overview["scope"] == "mine"
    assert overview["summary"]["confirmed"] == 1
    assert overview["summary"]["failed"] == 1
    assert overview["summary"]["wallets"] == 1
    assert len(overview["transactions"]) == 2
    confirmed_out = next(t for t in overview["transactions"] if t["status"] == "confirmed")
    assert confirmed_out["reportTitle"] == report.title
    assert confirmed_out["txHash"] == tx_hash
    assert len(overview["wallets"]) == 1

    # Another non-developer (even LGU Administrator) sees nothing of Alice's
    # and cannot request the global scope.
    state["user"] = user2
    other = tc.get("/api/transactions/overview").json()
    assert other["canViewAll"] is False
    assert other["transactions"] == []
    assert other["wallets"] == []
    forbidden = tc.get("/api/transactions/overview?scope=all")
    assert forbidden.status_code == 403


def test_unlink_keeps_transaction_history(env):
    tc, db, _state, user1, _user2, _dev = env
    _private, public_key = _keypair()
    report = _new_report(db, user1)
    report_hash = attestation_hash(report)
    db.add(
        ProjectTransaction(
            user_id=user1.id,
            wallet=public_key,
            network="testnet",
            tx_hash="cd" * 32,
            report_id=report.id,
            report_hash=report_hash,
            contract_id=TESTNET_CONTRACT,
            status="confirmed",
            source="app",
        )
    )
    db.add(
        UserWallet(user_id=user1.id, public_key=public_key, network="testnet", verified_via="attestation")
    )
    db.commit()
    wallet_id = db.scalar(select(UserWallet.id))
    res = tc.delete(f"/api/wallets/{wallet_id}")
    assert res.status_code == 200
    assert tc.get("/api/wallets").json() == []
    overview = tc.get("/api/transactions/overview").json()
    assert len(overview["transactions"]) == 1
    assert db.scalar(select(UserWallet)) is None


def test_developer_sees_all_users_but_can_scope_to_self(env):
    tc, db, state, user1, user2, dev = env
    for owner, key_byte in ((user1, "aa"), (user2, "bb")):
        _priv, public_key = _keypair()
        report = _new_report(db, owner, title=f"{owner.name}'s report")
        db.add(
            ProjectTransaction(
                user_id=owner.id,
                wallet=public_key,
                network="testnet",
                tx_hash=key_byte * 32,
                report_id=report.id,
                report_hash=attestation_hash(report),
                contract_id=TESTNET_CONTRACT,
                status="confirmed",
                source="app",
            )
        )
        db.add(UserWallet(user_id=owner.id, public_key=public_key, network="testnet"))
    db.commit()

    state["user"] = dev
    everything = tc.get("/api/transactions/overview").json()
    assert everything["canViewAll"] is True
    assert everything["scope"] == "all"
    assert len(everything["transactions"]) == 2
    assert {t["owner"]["email"] for t in everything["transactions"]} == {
        "alice@lgu.gov.ph",
        "bob@lgu.gov.ph",
    }
    assert everything["summary"]["usersTotal"] == 3
    assert everything["summary"]["usersWithWallet"] == 2
    assert everything["summary"]["usersWithConfirmedTx"] == 2
    assert everything["summary"]["confirmed"] == 2
    assert everything["adoption"]["confirmedAttestations"] == 2
    assert everything["adoption"]["uniqueWallets"] == 2
    assert everything["adoption"]["attestationsMet"] is False
    assert everything["adoption"]["walletsMet"] is True

    mine = tc.get("/api/transactions/overview?scope=mine").json()
    assert mine["scope"] == "mine"
    assert mine["transactions"] == []
    # The adoption snapshot remains global even when the list is scoped.
    assert mine["adoption"]["confirmedAttestations"] == 2

    filtered = tc.get("/api/transactions/overview?status=failed").json()
    assert filtered["transactions"] == []
    # Totals ignore the status filter.
    assert filtered["summary"]["confirmed"] == 2


def test_adoption_snapshot_is_developer_only_and_counts_testnet_confirmed(env):
    tc, db, state, user1, user2, dev = env
    _priv1, wallet1 = _keypair()
    _priv2, wallet2 = _keypair()
    report = _new_report(db, user1)
    report_hash = attestation_hash(report)
    rows = [
        (user1, wallet1, "testnet", "confirmed"),
        (user1, wallet1, "testnet", "confirmed"),
        (user2, wallet2, "testnet", "confirmed"),
        (user1, wallet1, "mainnet", "confirmed"),
        (user1, wallet1, "testnet", "failed"),
        (user1, wallet1, "testnet", "pending"),
    ]
    for index, (owner, wallet, network, status) in enumerate(rows):
        db.add(
            ProjectTransaction(
                user_id=owner.id,
                wallet=wallet,
                network=network,
                tx_hash=f"{index + 1:02x}" * 32,
                report_id=report.id,
                report_hash=report_hash,
                contract_id=TESTNET_CONTRACT,
                status=status,
                source="app",
                kind="report_attestation",
            )
        )
    db.commit()

    # Regular users never receive the global adoption snapshot.
    regular = tc.get("/api/transactions/overview").json()
    assert regular["canViewAll"] is False
    assert regular["adoption"] is None

    state["user"] = dev
    dev_overview = tc.get(
        "/api/transactions/overview?status=failed&network=mainnet"
    ).json()
    adoption = dev_overview["adoption"]
    assert adoption["network"] == "testnet"
    assert adoption["targetAttestations"] == 3
    assert adoption["targetWallets"] == 2
    # Only confirmed Testnet report attestations count toward the targets.
    assert adoption["confirmedAttestations"] == 3
    assert adoption["uniqueWallets"] == 2
    assert adoption["attestationsMet"] is True
    assert adoption["walletsMet"] is True
    assert adoption["latestConfirmedAt"] is not None


def test_chain_sync_extracts_attest_and_attributes_to_linked_wallet(env):
    tc, db, _state, user1, _user2, _dev = env
    _priv, public_key = _keypair()
    report = _new_report(db, user1)
    report_hash = attestation_hash(report)
    wallet = UserWallet(
        user_id=user1.id, public_key=public_key, network="testnet", verified_via="signature"
    )
    db.add(wallet)
    db.commit()
    db.refresh(wallet)

    tx_hash = "ef" * 32
    prev_hash = "12" * 32
    tx_record = {
        "hash": tx_hash,
        "successful": True,
        "ledger": 777,
        "created_at": "2026-12-15T01:02:03Z",
        "fee_charged": "2712181",
        "paging_token": "999001",
        "_links": {"operations": {"href": "https://horizon/ops{?cursor,limit,order}"}},
    }
    attest_op = {
        "type": "invoke_host_function",
        "parameters": [
            {"value": _scv_contract_b64(TESTNET_CONTRACT), "type": "Address"},
            {"value": scv_symbol_b64("attest"), "type": "Sym"},
            {"value": scv_address_b64(public_key), "type": "Address"},
            {"value": scv_bytes_b64(report_hash), "type": "Bytes"},
            {"value": scv_string_b64(str(report.id)), "type": "Str"},
            {"value": scv_bytes_b64(prev_hash), "type": "Bytes"},
        ],
    }
    calls: list[str] = []

    def fake_fetch(url, horizon_base, network_label):
        calls.append(url)
        if "/transactions" in url:
            return {
                "_embedded": {"records": [tx_record]},
                "_links": {"next": {"href": "https://horizon/next-page"}},
            }
        return {"_embedded": {"records": [attest_op]}}

    stats = sync_wallet(
        db,
        wallet,
        contract_id=TESTNET_CONTRACT,
        horizon_base="https://horizon-testnet.stellar.org",
        network_label="Testnet",
        fetch=fake_fetch,
        max_pages=1,
    )
    assert stats.scanned == 1
    assert stats.matched == 1
    assert stats.created == 1
    assert stats.confirmed == 1
    assert "?" in calls[1] and "limit=20" in calls[1]

    row = db.scalar(select(ProjectTransaction))
    assert row.tx_hash == tx_hash
    assert row.status == "confirmed"
    assert row.source == "chain_sync"
    assert row.user_id == user1.id
    assert row.wallet == public_key
    assert row.report_id == report.id
    assert row.report_hash == report_hash
    assert row.prev_hash == prev_hash
    assert row.ledger == 777
    assert row.fee_charged == "2712181"
    assert row.ledger_closed_at.replace(tzinfo=timezone.utc) == datetime(
        2026, 12, 15, 1, 2, 3, tzinfo=timezone.utc
    )

    # Reports UI also sees the proof (mirrored into report_attestations).
    att = db.scalar(select(ReportAttestation))
    assert att.report_id == report.id
    assert att.tx_hash == tx_hash
    assert att.network == "testnet"
    assert att.meta["source"] == "chain_sync"

    # Cursor saved; next sync continues from it and is idempotent.
    db.refresh(wallet)
    assert wallet.sync_cursor == "999001"

    def fake_fetch_next(url, horizon_base, network_label):
        calls.append(url)
        assert "cursor=999001" in url
        return {"_embedded": {"records": []}, "_links": {}}

    stats2 = sync_wallet(
        db,
        wallet,
        contract_id=TESTNET_CONTRACT,
        horizon_base="https://h",
        network_label="Testnet",
        fetch=fake_fetch_next,
    )
    assert stats2.scanned == 0
    assert len(list(db.scalars(select(ProjectTransaction)))) == 1
    assert len(list(db.scalars(select(ReportAttestation)))) == 1

    overview = tc.get("/api/transactions/overview").json()
    assert len(overview["transactions"]) == 1
    assert overview["transactions"][0]["source"] == "chain_sync"


def test_parse_attest_operation_rejects_other_calls_and_missing_prev():
    _priv, public_key = _keypair()
    base_params = [
        {"value": _scv_contract_b64(TESTNET_CONTRACT)},
        {"value": scv_symbol_b64("attest")},
        {"value": scv_address_b64(public_key)},
        {"value": scv_bytes_b64("ab" * 32)},
        {"value": scv_string_b64("7")},
        {"value": "AAAAAQ=="},  # ScVal::Void -> Option::None (first version)
    ]
    parsed = parse_attest_operation(
        {"type": "invoke_host_function", "parameters": base_params}, TESTNET_CONTRACT
    )
    assert parsed == {
        "wallet": public_key,
        "report_hash": "ab" * 32,
        "report_ref": "7",
        "prev_hash": None,
    }
    # Wrong contract.
    other_contract = codec.strkey_encode(2 << 3, b"\x01" * 32)
    wrong_params = [
        {"value": _scv_contract_b64(other_contract)},
        *base_params[1:],
    ]
    assert (
        parse_attest_operation(
            {"type": "invoke_host_function", "parameters": wrong_params}, TESTNET_CONTRACT
        )
        is None
    )
    # Wrong function.
    verify_params = [base_params[0], {"value": scv_symbol_b64("verify")}, *base_params[2:]]
    assert (
        parse_attest_operation(
            {"type": "invoke_host_function", "parameters": verify_params}, TESTNET_CONTRACT
        )
        is None
    )
    # Not a Soroban invocation / malformed input never raises.
    assert parse_attest_operation({"type": "payment"}, TESTNET_CONTRACT) is None
    assert (
        parse_attest_operation(
            {"type": "invoke_host_function", "parameters": [{"value": "!!!"}]},
            TESTNET_CONTRACT,
        )
        is None
    )


def test_chain_sync_attaches_to_pending_app_attempt(env):
    _tc, db, _state, user1, _user2, _dev = env
    _priv, public_key = _keypair()
    report = _new_report(db, user1)
    report_hash = attestation_hash(report)
    db.add(
        UserWallet(user_id=user1.id, public_key=public_key, network="testnet", verified_via="attestation")
    )
    pending = ProjectTransaction(
        user_id=user1.id,
        wallet=public_key,
        network="testnet",
        kind="report_attestation",
        report_id=report.id,
        report_hash=report_hash,
        contract_id=TESTNET_CONTRACT,
        status="pending",
        source="app",
        meta={"source": "web"},
    )
    db.add(pending)
    db.commit()

    row, created, confirmed = record_chain_attestation(
        db,
        network="testnet",
        contract_id=TESTNET_CONTRACT,
        tx_hash="34" * 32,
        ledger=900,
        ledger_closed_at=datetime(2026, 12, 15, tzinfo=timezone.utc),
        fee_charged="100",
        match={
            "wallet": public_key,
            "report_hash": report_hash,
            "report_ref": str(report.id),
            "prev_hash": None,
        },
    )
    db.commit()
    assert row.id == pending.id
    assert created is False
    assert confirmed is True
    assert row.status == "confirmed"
    assert row.tx_hash == "34" * 32
    assert row.source == "app"
    assert len(list(db.scalars(select(ProjectTransaction)))) == 1


def test_chain_sync_skips_unlinked_submitter(env):
    _tc, db, _state, _user1, _user2, _dev = env
    _priv, public_key = _keypair()
    row, created, confirmed = record_chain_attestation(
        db,
        network="testnet",
        contract_id=TESTNET_CONTRACT,
        tx_hash="56" * 32,
        ledger=1,
        ledger_closed_at=None,
        fee_charged=None,
        match={
            "wallet": public_key,
            "report_hash": "ab" * 32,
            "report_ref": "1",
            "prev_hash": None,
        },
    )
    assert row is None and created is False and confirmed is False
    assert list(db.scalars(select(ProjectTransaction))) == []
