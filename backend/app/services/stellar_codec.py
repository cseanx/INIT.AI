"""Stellar strkey + SCVal decoding helpers (stdlib only).

Used to read Soroban ``attest`` invocations from Horizon operations without
adding an SDK dependency. Mirrors the encoders in ``stellar_verify.py``.
"""

from __future__ import annotations

import base64
import struct

# SCValType switch values.
_SCV_BYTES = 13
_SCV_STRING = 14
_SCV_SYMBOL = 15
_SCV_ADDRESS = 18

# StrKey version bytes (payload type << 3).
_ACCOUNT_VERSION = 6 << 3  # 'G...'
_CONTRACT_VERSION = 2 << 3  # 'C...'


def crc16_xmodem(data: bytes) -> int:
    crc = 0
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc


def strkey_encode(version_byte: int, payload: bytes) -> str:
    body = bytes([version_byte]) + payload
    checksum = crc16_xmodem(body).to_bytes(2, "little")
    return base64.b32encode(body + checksum).decode("ascii").rstrip("=")


def strkey_decode(address: str) -> tuple[int, bytes]:
    """Decode and CRC-check a Stellar strkey. Raises ValueError when invalid."""
    if not isinstance(address, str) or len(address) != 56:
        raise ValueError("invalid strkey length")
    try:
        raw = base64.b32decode(address + "=" * ((8 - len(address) % 8) % 8), casefold=False)
    except Exception as exc:  # binascii.Error, ValueError
        raise ValueError("invalid strkey encoding") from exc
    if len(raw) != 35:
        raise ValueError("invalid strkey payload length")
    body, checksum = raw[:-2], raw[-2:]
    if crc16_xmodem(body).to_bytes(2, "little") != checksum:
        raise ValueError("invalid strkey checksum")
    return body[0], body[1:]


def is_valid_account_id(address: str) -> bool:
    try:
        version, payload = strkey_decode(address)
    except ValueError:
        return False
    return version == _ACCOUNT_VERSION and len(payload) == 32


def is_valid_contract_id(address: str) -> bool:
    try:
        version, payload = strkey_decode(address)
    except ValueError:
        return False
    return version == _CONTRACT_VERSION and len(payload) == 32


def _b64(value: str) -> bytes:
    padded = value + "=" * ((4 - len(value) % 4) % 4)
    return base64.b64decode(padded, validate=True)


def decode_scval_address(value_b64: str) -> str:
    """Decode an Address ScVal (G... account or C... contract) to strkey."""
    raw = _b64(value_b64)
    if len(raw) < 8:
        raise ValueError("short address scval")
    switch, address_type = struct.unpack(">II", raw[:8])
    if switch != _SCV_ADDRESS:
        raise ValueError("not an address scval")
    if address_type == 0:  # SC_ADDRESS_TYPE_ACCOUNT
        if len(raw) < 44:
            raise ValueError("short account address scval")
        key_type = struct.unpack(">I", raw[8:12])[0]
        if key_type != 0:
            raise ValueError("unsupported public key type")
        return strkey_encode(_ACCOUNT_VERSION, raw[12:44])
    if address_type == 1:  # SC_ADDRESS_TYPE_CONTRACT
        if len(raw) < 40:
            raise ValueError("short contract address scval")
        return strkey_encode(_CONTRACT_VERSION, raw[8:40])
    raise ValueError("unsupported address type")


def decode_scval_bytes(value_b64: str) -> bytes:
    raw = _b64(value_b64)
    if len(raw) < 8:
        raise ValueError("short bytes scval")
    switch, length = struct.unpack(">II", raw[:8])
    if switch != _SCV_BYTES:
        raise ValueError("not a bytes scval")
    payload = raw[8 : 8 + length]
    if len(payload) != length:
        raise ValueError("truncated bytes scval")
    return payload


def decode_scval_text(value_b64: str) -> str:
    """Decode a String or Symbol ScVal to text."""
    raw = _b64(value_b64)
    if len(raw) < 8:
        raise ValueError("short text scval")
    switch, length = struct.unpack(">II", raw[:8])
    if switch not in (_SCV_STRING, _SCV_SYMBOL):
        raise ValueError("not a string/symbol scval")
    payload = raw[8 : 8 + length]
    if len(payload) != length:
        raise ValueError("truncated text scval")
    return payload.decode("utf-8")
