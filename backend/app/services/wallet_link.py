"""Wallet ownership proofs and wallet-to-user linking."""

from __future__ import annotations

import base64
import binascii
from datetime import datetime, timezone

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import UserWallet
from app.services.stellar_codec import is_valid_account_id, strkey_decode

# SEP-53: Wallets (Freighter and others) prefix the signed message with this.
SEP53_PREFIX = b"Stellar Signed Message:\n"
PROOF_DOMAIN = "INIT.AI wallet ownership proof"


def build_link_message(public_key: str, network: str, nonce: str, issued_at: str) -> str:
    """Human-readable challenge. Includes domain, wallet, network and nonce so
    a signature can never be replayed on another site, wallet, or request."""
    return (
        f"{PROOF_DOMAIN}\n"
        f"Wallet: {public_key}\n"
        f"Network: {network}\n"
        f"Nonce: {nonce}\n"
        f"Issued: {issued_at}\n"
        "\n"
        "Signing this message proves you control this wallet. "
        "It is not a transaction and costs no network fees."
    )


def verify_wallet_link_signature(
    public_key: str, message: str, signed_message_b64: str
) -> bool:
    """Verify an Ed25519 signature over the challenge message.

    Accepts SEP-53 prefixed payloads (Freighter / StellarWalletsKit standard)
    and, as a compatibility fallback, signatures over the raw UTF-8 message.
    """
    if not is_valid_account_id(public_key):
        return False
    if not signed_message_b64 or not isinstance(signed_message_b64, str):
        return False
    try:
        padded = signed_message_b64.strip() + "=" * ((4 - len(signed_message_b64.strip()) % 4) % 4)
        signature = base64.b64decode(padded, validate=True)
    except (binascii.Error, ValueError):
        return False
    if len(signature) != 64:
        return False
    try:
        _, raw_key = strkey_decode(public_key)
    except ValueError:
        return False
    verifier = Ed25519PublicKey.from_public_bytes(raw_key)
    candidates = [SEP53_PREFIX + message.encode("utf-8"), message.encode("utf-8")]
    for payload in candidates:
        try:
            verifier.verify(signature, payload)
            return True
        except InvalidSignature:
            continue
    return False


def link_wallet_to_user(
    db: Session,
    *,
    user_id: int,
    public_key: str,
    network: str,
    verified_via: str = "attestation",
    proof_signature: str | None = None,
) -> tuple[UserWallet | None, bool]:
    """Idempotently link a wallet to a user.

    Returns ``(wallet, created)``. When the wallet is already linked to a
    DIFFERENT account, returns ``(None, False)`` and leaves the link untouched
    — one wallet can never be claimed by two users on the same network.
    """
    existing = db.scalar(
        select(UserWallet).where(
            UserWallet.public_key == public_key,
            UserWallet.network == network,
        )
    )
    if existing is not None:
        if existing.user_id != user_id:
            return None, False
        # A signed-message proof upgrades an attestation-only link.
        if verified_via == "signature" and existing.verified_via != "signature":
            existing.verified_via = "signature"
            existing.proof_signature = proof_signature
        return existing, False

    wallet = UserWallet(
        user_id=user_id,
        public_key=public_key,
        network=network,
        verified_via=verified_via,
        proof_signature=proof_signature,
    )
    db.add(wallet)
    db.flush()
    return wallet, True


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
