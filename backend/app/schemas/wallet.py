"""Schemas for wallet linking, transaction tracking, and attestation attempts."""

from __future__ import annotations

import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

_ACCOUNT_RE = re.compile(r"^G[A-Z2-7]{55}$")
_CONTRACT_RE = re.compile(r"^C[A-Z2-7]{55}$")


def _validate_network(value: str) -> str:
    normalized = value.strip().lower()
    if normalized not in ("testnet", "mainnet"):
        raise ValueError("network must be 'testnet' or 'mainnet'.")
    return normalized


class WalletOwnerOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    organization: str | None = None


class WalletOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    user_id: int
    public_key: str
    network: str
    verified_via: str
    linked_at: datetime
    last_synced_at: datetime | None = None
    owner: WalletOwnerOut | None = None


class WalletLinkChallengeRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    public_key: str
    network: str = "testnet"

    @field_validator("public_key")
    @classmethod
    def _key_shape(cls, value: str) -> str:
        if not _ACCOUNT_RE.fullmatch(value):
            raise ValueError("publicKey must be a 56-character Stellar account id (G...).")
        return value

    @field_validator("network")
    @classmethod
    def _network(cls, value: str) -> str:
        return _validate_network(value)


class WalletLinkChallengeOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    challenge_id: int
    public_key: str
    network: str
    nonce: str
    message: str
    expires_at: datetime


class WalletLinkRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    challenge_id: int
    signed_message: str = Field(min_length=1, max_length=2048)


class WalletSyncOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    wallet: WalletOut
    scanned: int
    matched: int
    created: int
    confirmed: int
    pages: int


class ProjectTransactionOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    user_id: int | None = None
    wallet: str
    network: str
    tx_hash: str | None = None
    kind: str
    report_id: int | None = None
    report_title: str | None = None
    report_hash: str | None = None
    prev_hash: str | None = None
    contract_id: str | None = None
    status: str
    error_code: str | None = None
    error_message: str | None = None
    ledger: int | None = None
    ledger_closed_at: datetime | None = None
    fee_charged: str | None = None
    source: str
    meta: dict | None = None
    created_at: datetime
    updated_at: datetime | None = None
    submitted_at: datetime | None = None
    confirmed_at: datetime | None = None
    owner: WalletOwnerOut | None = None


class TransactionsSummaryOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    wallets: int = 0
    confirmed: int = 0
    pending: int = 0
    failed: int = 0
    users_total: int = 0
    users_with_wallet: int = 0
    users_with_confirmed_tx: int = 0


class AdoptionSnapshotOut(BaseModel):
    """Developer-only progress against the sprint's Testnet adoption targets."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    network: str = "testnet"
    target_attestations: int = 3
    target_wallets: int = 2
    confirmed_attestations: int = 0
    unique_wallets: int = 0
    attestations_met: bool = False
    wallets_met: bool = False
    latest_confirmed_at: datetime | None = None


class TransactionsOverviewOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    can_view_all: bool
    scope: str
    summary: TransactionsSummaryOut
    adoption: AdoptionSnapshotOut | None = None
    wallets: list[WalletOut]
    transactions: list[ProjectTransactionOut]


class AttestationAttemptCreate(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    wallet: str
    network: str = "testnet"

    @field_validator("wallet")
    @classmethod
    def _wallet_shape(cls, value: str) -> str:
        if not _ACCOUNT_RE.fullmatch(value):
            raise ValueError("wallet must be a 56-character Stellar account id (G...).")
        return value

    @field_validator("network")
    @classmethod
    def _network(cls, value: str) -> str:
        return _validate_network(value)


class AttestationAttemptFail(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    error_code: str | None = Field(default=None, max_length=60)
    error_message: str | None = Field(default=None, max_length=500)


class AttestationAttemptOut(BaseModel):
    model_config = ConfigDict(
        from_attributes=True, alias_generator=to_camel, populate_by_name=True
    )

    id: int
    report_id: int | None = None
    wallet: str
    network: str
    status: str
    report_hash: str | None = None
    prev_hash: str | None = None
    contract_id: str | None = None
    error_code: str | None = None
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
