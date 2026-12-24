"""OpenAPI response examples for the public Stellar endpoints."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def openapi():
    with TestClient(app) as client:
        res = client.get("/openapi.json")
    assert res.status_code == 200
    return res.json()


def _response_example(openapi_schema, path, method):
    operation = openapi_schema["paths"][path][method]
    assert operation.get("summary") or operation.get("description")
    content = operation["responses"]["200"]["content"]["application/json"]
    if "example" in content:
        return content["example"]
    if "examples" in content:
        return next(iter(content["examples"].values()))["value"]
    raise AssertionError(f"No example for {method.upper()} {path}")


def test_public_directory_openapi_example(openapi):
    example = _response_example(openapi, "/api/stellar/attestations", "get")
    assert example["network"] == "testnet"
    assert "contractId" in example
    assert "adoption" in example
    assert "attestations" in example
    assert "hasMore" in example
    assert example["attestations"][0]["stellarHash"]


def test_digest_lookup_openapi_example(openapi):
    example = _response_example(openapi, "/api/stellar/attestation/{report_hash}", "get")
    assert len(example["stellarHash"]) == 64
    assert example["wallet"].startswith("G")
    assert example["matchesCurrentContent"] is True


def test_tx_lookup_openapi_example(openapi):
    example = _response_example(openapi, "/api/stellar/attestation/tx/{tx_hash}", "get")
    assert len(example["txHash"]) == 64
    assert len(example["stellarHash"]) == 64
    assert example["source"] == "mirror"
    assert example["mirror"]["wallet"] == example["wallet"]


def test_simulate_openapi_example(openapi):
    example = _response_example(openapi, "/api/stellar/simulate", "post")
    assert example["ok"] is True
    assert example["code"] == "OK"
    assert example["message"]


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q"]))
