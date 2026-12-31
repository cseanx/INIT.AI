"""Report reads need a session; public proof verification does not."""

import pytest

from app.api.deps import get_current_user
from app.main import app

PRIVATE_READS = [
    "/api/reports",
    "/api/reports/{id}",
    "/api/reports/{id}/attestation-message",
    "/api/reports/{id}/attestation",
    "/api/reports/{id}/xdr-prepare",
]


@pytest.mark.parametrize("path", PRIVATE_READS)
def test_report_reads_require_a_session(api, path):
    tc, _, _, report = api
    res = tc.get(path.format(id=report.id))
    assert res.status_code == 401
    assert "internal" not in res.text


@pytest.mark.parametrize("path", PRIVATE_READS)
def test_signed_in_users_can_still_read_reports(api, path):
    tc, _, user, report = api
    app.dependency_overrides[get_current_user] = lambda: user
    assert tc.get(path.format(id=report.id)).status_code == 200


def test_public_verification_stays_open(api):
    tc, _, _, _ = api
    assert tc.get("/api/stellar/attestations").status_code == 200
