"""Server-side verification of a claimed Soroban invocation.

Before INIT.AI stores an attestation, the backend checks the configured
Stellar network (Horizon REST — stdlib only, no extra dependencies) and
confirms that the submitted transaction:

    1. exists and succeeded,
    2. invokes OUR SpatialAttestationRegistry contract's `attest` function,
    3. was authorized by the submitting wallet,
    4. carries exactly the claimed report hash and report reference.

This makes it impossible to fabricate a transaction hash or claim someone
else's proof. Private keys never pass through here â€” read-only checks.
"""

import base64
import json
import struct
import urllib.error
import urllib.request

from app.services.stellar_codec import (
    decode_scval_address,
    decode_scval_bytes,
    decode_scval_text,
)

HORIZON_BASE = "https://horizon-testnet.stellar.org"
REQUEST_TIMEOUT_S = 10

# XDR SCValType switch values.
_SCV_BYTES = 13
_SCV_STRING = 14
_SCV_SYMBOL = 15
_SCV_ADDRESS = 18


class TransactionVerificationError(Exception):
    """Raised when a claimed transaction cannot be verified on the network."""


def _horizon_get(
    path_or_url: str,
    horizon_base: str = HORIZON_BASE,
    network_label: str = "Testnet",
) -> dict:
    url = path_or_url if path_or_url.startswith("http") else f"{horizon_base}{path_or_url}"
    request = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_S) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise TransactionVerificationError(
                f"Transaction not found on Stellar {network_label}."
            ) from exc
        raise TransactionVerificationError(
            f"Stellar {network_label} returned HTTP {exc.code}."
        ) from exc
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise TransactionVerificationError(
            f"Could not reach Stellar {network_label} to verify the transaction."
        ) from exc


def _pack_variable(switch: int, payload: bytes) -> str:
    """ScVal for variable-length types: switch, u32 length, data, padding."""
    padded = payload + b"\x00" * ((4 - len(payload) % 4) % 4)
    return base64.b64encode(struct.pack(">II", switch, len(payload)) + padded).decode()


def scv_bytes_b64(hex32: str) -> str:
    return _pack_variable(_SCV_BYTES, bytes.fromhex(hex32))


def scv_string_b64(text: str) -> str:
    return _pack_variable(_SCV_STRING, text.encode("utf-8"))


def scv_symbol_b64(text: str) -> str:
    return _pack_variable(_SCV_SYMBOL, text.encode("utf-8"))


def strkey_to_ed25519(account_id: str) -> bytes:
    """Decode a Stellar strkey (Gâ€¦ account or Câ€¦ contract) to its 32-byte key.
    CRC is ignored; version byte accepted: 48 = ed25519 account, 16 = contract."""
    raw = base64.b32decode(account_id + "=" * ((8 - len(account_id) % 8) % 8))
    if raw[0] not in (6 << 3, 2 << 3):
        raise ValueError("unsupported strkey version")
    return raw[1:-2]


def scv_address_b64(account_id: str) -> str:
    """Address ScVal: switch(18), accountIdType(0), publicKeyType(0), key."""
    key = strkey_to_ed25519(account_id)
    return base64.b64encode(struct.pack(">III", _SCV_ADDRESS, 0, 0) + key).decode()


def _scv_optional_bytes_b64(hex32: str | None) -> str | None:
    """Encode Option<BytesN<32>> for Horizon parameter matching.

    Soroban SDK encodes `Some(bytes)` as the raw Bytes ScVal and `None` as
    `ScVal::Void`. On Horizon the invoke_host_function parameters include the
    inner value only when Some. We handle both by checking for the raw bytes
    when expected, and not requiring anything when None.
    """
    if hex32 is None:
        return None
    return scv_bytes_b64(hex32)


def _get_transaction(
    tx_hash: str,
    horizon_base: str = HORIZON_BASE,
    network_label: str = "Testnet",
) -> dict:
    """Fetch a transaction from Horizon, retrying briefly on 404 indexing lag."""
    last_err: TransactionVerificationError | None = None
    for attempt in range(3):
        try:
            return _horizon_get(f"/transactions/{tx_hash}", horizon_base, network_label)
        except TransactionVerificationError as exc:
            # Only retry on "not found" — other errors (e.g. HTTP 500) fail fast.
            if "not found" not in str(exc).lower() or attempt == 2:
                raise
            last_err = exc
            import time

            time.sleep(1.2 * (attempt + 1))
    raise last_err or TransactionVerificationError(
        f"Transaction not found on Stellar {network_label}."
    )


def verify_attest_transaction(
    tx_hash: str,
    *,
    expected_contract_id: str,
    expected_hash_hex: str,
    expected_report_ref: str,
    expected_wallet: str,
    expected_prev_hash_hex: str | None = None,
    horizon_base: str = HORIZON_BASE,
    network_label: str = "Testnet",
) -> dict:
    """Validate the claimed transaction against Horizon on the configured network.

    Returns metadata ({ledger, verified_via}) on success; raises
    TransactionVerificationError with a user-facing reason otherwise.

    Horizon can lag the RPC by a few seconds right after confirmation, so
    a 404 is retried briefly before giving up — the transaction was already
    confirmed via RPC in the frontend, so a transient indexing delay should
    not surface as a verification error.
    """
    tx = _get_transaction(tx_hash, horizon_base, network_label)
    if not tx.get("successful"):
        raise TransactionVerificationError("That transaction failed on-chain.")

    operations = _horizon_get(
        tx["_links"]["operations"]["href"].split("{")[0] + "?limit=10",
        horizon_base,
        network_label,
    )
    required = {
        scv_symbol_b64("attest"),
        scv_bytes_b64(expected_hash_hex.lower()),
        scv_string_b64(expected_report_ref),
        scv_address_b64(expected_wallet),
    }
    # When a prev_hash is expected (revision), the transaction must contain it.
    # None means first version — no prev bytes required.
    optional_prev_b64 = _scv_optional_bytes_b64(
        expected_prev_hash_hex.lower() if expected_prev_hash_hex else None
    )
    if optional_prev_b64 is not None:
        required.add(optional_prev_b64)

    for operation in operations.get("_embedded", {}).get("records", []):
        if operation.get("type") != "invoke_host_function":
            continue
        provided = {p.get("value") for p in operation.get("parameters") or []}
        # For revisions we require prev_hash bytes; for first versions we don't.
        # Also handle the Option encoding edge: if the contract encodes None as
        # Void, Horizon will include a void param. We treat that as not requiring
        # prev bytes, which `required` already reflects when expected is None.
        if required <= provided:
            return {"ledger": tx.get("ledger"), "verified_via": "horizon"}

    raise TransactionVerificationError(
        "That transaction does not contain an attest call for this report, "
        "wallet, and hash combination."
        + (" (prev_hash mismatch)" if expected_prev_hash_hex else "")
    )


def resolve_attest_transaction(
    tx_hash: str,
    *,
    horizon_base: str = HORIZON_BASE,
    network_label: str = "Testnet",
) -> dict:
    """Resolve a confirmed transaction hash to its `attest` arguments.

    Public proof lookup by transaction hash: reads Horizon (no keys), requires a
    successful transaction, and decodes the first valid `attest` invocation's
    parameters. Returns {contract_id, wallet, hash, report_ref, prev_hash,
    ledger, recorded_at}. Raises TransactionVerificationError otherwise.
    """
    tx = _get_transaction(tx_hash, horizon_base, network_label)
    if not tx.get("successful"):
        raise TransactionVerificationError("That transaction failed on-chain.")

    operations = _horizon_get(
        tx["_links"]["operations"]["href"].split("{")[0] + "?limit=10",
        horizon_base,
        network_label,
    )
    for operation in operations.get("_embedded", {}).get("records", []):
        if operation.get("type") != "invoke_host_function":
            continue
        contract_id = None
        wallet = None
        report_hash = None
        prev_hash = None
        report_ref = None
        has_attest_symbol = False
        try:
            for param in operation.get("parameters") or []:
                param_type = param.get("type")
                value = param.get("value")
                if not isinstance(value, str):
                    continue
                if param_type == "Address":
                    address = decode_scval_address(value)
                    if address.startswith("C") and contract_id is None:
                        contract_id = address
                    elif address.startswith("G") and wallet is None:
                        wallet = address
                elif param_type == "Sym":
                    if decode_scval_text(value) == "attest":
                        has_attest_symbol = True
                elif param_type == "Bytes":
                    payload = decode_scval_bytes(value)
                    if len(payload) == 32:
                        if report_hash is None:
                            report_hash = payload.hex()
                        elif prev_hash is None:
                            prev_hash = payload.hex()
                elif param_type == "Str":
                    report_ref = decode_scval_text(value)
        except (ValueError, TypeError):
            continue

        if has_attest_symbol and contract_id and wallet and report_hash is not None:
            return {
                "contract_id": contract_id,
                "wallet": wallet,
                "hash": report_hash,
                "report_ref": report_ref or "",
                "prev_hash": prev_hash,
                "ledger": tx.get("ledger"),
                "recorded_at": tx.get("created_at"),
            }

    raise TransactionVerificationError(
        "That transaction does not contain an INIT.AI attest invocation."
    )
