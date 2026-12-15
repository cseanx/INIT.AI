from datetime import datetime

import re

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel


class ReportBase(BaseModel):
    """Accept camelCase field names (as the frontend sends them) while
    keeping snake_case internally."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    title: str
    type: str
    status: str = "ready"

    city: str | None = None
    coverage: str | None = None
    period_start: str | None = None
    period_end: str | None = None
    prepared_by: str | None = None
    area: str | None = None
    auto_priority_areas: bool = False
    datasets: list[str] = []
    areas: list[str] = []
    sections: list[str] = []
    recommendations: str = ""

    avg_surface_temp: float | None = None
    peak_temp: float | None = None
    peak_area: str | None = None
    critical_count: int | None = None
    high_count: int | None = None
    moderate_count: int | None = None
    avg_canopy: float | None = None
    mitigation_projects: int | None = None

    snapshot_hash: str | None = None
    snapshot_period_start: str | None = None
    snapshot_period_end: str | None = None
    snapshot_method_version: str | None = None
    snapshot_generated_at: datetime | None = None

    generated_at: datetime | None = None


class ReportCreate(ReportBase):
    pass


class ReportAttestationMessage(BaseModel):
    """Everything the frontend needs to attest a report on Stellar.

    `hash` is the server-authoritative SHA-256 of `canonical_payload` —
    the frontend signs/invokes with this hash instead of recomputing one.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    report_id: str
    hash: str
    canonical_payload: str


class XdrPrepareResponse(BaseModel):
    """Server-authoritative parameters to build the unsigned `attest` XDR.

    Week 2: REST endpoint for unsigned XDR preparation. The full XDR envelope
    is built client-side (needs the source account sequence from Soroban RPC
    + Freighter signing; the backend never holds keys). This response gives
    the frontend everything authoritative so it never recomputes hashes or
    guesses contract/prev linkage.

    `operation` mirrors the Soroban `attest` args in order:
    submitter (G… placeholder — replaced by connected wallet),
    hash (BytesN<32> hex), report_id (string), prev_hash (hex or null).
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    report_id: str
    hash: str
    prev_hash: str | None = None
    contract_id: str
    network: str = "testnet"
    function: str = "attest"
    # Ordered arg descriptors for `contract.call(...)`
    args: list[dict]
    # Client guidance (fee, timeout, RPC) — not consensus-critical.
    fee: str = "10000"
    timeout_seconds: int = 120
    rpc_url: str = "https://soroban-testnet.stellar.org"
    canonical_payload: str


class ReportAttestationCreate(BaseModel):
    """Payload the frontend sends after a confirmed Soroban invocation."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    report_hash: str
    prev_hash: str | None = None
    tx_hash: str
    contract_id: str
    network: str = "testnet"
    wallet: str
    meta: dict | None = None
    # Optional id returned by POST /attestation-attempts so the confirmed
    # transaction is tied to the attempt row created before signing.
    attempt_id: int | None = Field(default=None, ge=1)

    @field_validator("report_hash")
    @classmethod
    def _hash_shape(cls, value: str) -> str:
        if not re.fullmatch(r"[0-9a-f]{64}", value):
            raise ValueError("reportHash must be 64 lowercase hex characters (SHA-256).")
        return value

    @field_validator("prev_hash")
    @classmethod
    def _prev_hash_shape(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not re.fullmatch(r"[0-9a-f]{64}", value):
            raise ValueError("prevHash must be 64 lowercase hex characters (SHA-256) or null.")
        return value

    @field_validator("tx_hash")
    @classmethod
    def _tx_shape(cls, value: str) -> str:
        if not re.fullmatch(r"[0-9a-fA-F]{64}", value):
            raise ValueError("txHash must be a 64-character Stellar transaction hash.")
        return value.lower()

    @field_validator("contract_id")
    @classmethod
    def _contract_shape(cls, value: str) -> str:
        if not re.fullmatch(r"C[A-Z2-7]{55}", value):
            raise ValueError("contractId must be a 56-character Soroban contract id (C…).")
        return value

    @field_validator("wallet")
    @classmethod
    def _wallet_shape(cls, value: str) -> str:
        if not re.fullmatch(r"G[A-Z2-7]{55}", value):
            raise ValueError("wallet must be a 56-character Stellar account id (G…).")
        return value

    @field_validator("network")
    @classmethod
    def _known_network(cls, value: str) -> str:
        # Shape check only — the API rejects a network that differs from this
        # deployment's configured STELLAR_NETWORK (testnet by default).
        normalized = value.strip().lower()
        if normalized not in ("testnet", "mainnet"):
            raise ValueError("network must be 'testnet' or 'mainnet'.")
        return normalized


class ReportAttestationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, alias_generator=to_camel, populate_by_name=True)

    id: int
    report_id: int
    stellar_hash: str
    prev_hash: str | None = None
    tx_hash: str
    contract_id: str
    network: str
    wallet: str
    status: str
    meta: dict | None = None
    last_verified_at: datetime | None = None
    created_at: datetime


class ReportUpdate(BaseModel):
    """Partial update — only provided fields are written."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")

    title: str | None = None
    type: str | None = None
    status: str | None = None
    city: str | None = None
    coverage: str | None = None
    period_start: str | None = None
    period_end: str | None = None
    prepared_by: str | None = None
    area: str | None = None
    auto_priority_areas: bool | None = None
    datasets: list[str] | None = None
    areas: list[str] | None = None
    sections: list[str] | None = None
    recommendations: str | None = None
    avg_surface_temp: float | None = None
    peak_temp: float | None = None
    peak_area: str | None = None
    critical_count: int | None = None
    high_count: int | None = None
    moderate_count: int | None = None
    avg_canopy: float | None = None
    mitigation_projects: int | None = None
    snapshot_hash: str | None = None
    snapshot_period_start: str | None = None
    snapshot_period_end: str | None = None
    snapshot_method_version: str | None = None
    snapshot_generated_at: datetime | None = None
    generated_at: datetime | None = None


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, alias_generator=to_camel, populate_by_name=True)

    id: int
    title: str
    type: str
    status: str
    created_at: datetime
    barangay_name: str | None = None

    city: str | None = None
    coverage: str | None = None
    period_start: str | None = None
    period_end: str | None = None
    prepared_by: str | None = None
    area: str | None = None
    auto_priority_areas: bool = False
    datasets: list[str] = []
    areas: list[str] = []
    sections: list[str] = []
    recommendations: str = ""

    avg_surface_temp: float | None = None
    peak_temp: float | None = None
    peak_area: str | None = None
    critical_count: int | None = None
    high_count: int | None = None
    moderate_count: int | None = None
    avg_canopy: float | None = None
    mitigation_projects: int | None = None

    snapshot_hash: str | None = None
    snapshot_period_start: str | None = None
    snapshot_period_end: str | None = None
    snapshot_method_version: str | None = None
    snapshot_generated_at: datetime | None = None

    generated_at: datetime | None = None

    # Display fields the frontend table expects. `date` is the generated-on
    # date; `area` falls back to the legacy barangay for seeded rows.
    date: str = ""

    # Ownership: only the owner (created_by_id) or an LGU Administrator may
    # edit, delete, or attest. Exposed so the UI can hide unavailable actions.
    owner_id: int | None = None
    owner_name: str | None = None

    # Stellar attestation summary (computed by the API, not stored on Report):
    # total confirmed proofs for this report across all its versions.
    attestation_count: int = 0
    # True when the report's CURRENT content hash has a confirmed proof —
    # i.e. what is shown right now is exactly what was attested on-chain.
    attested_current: bool = False
    # When that current-content proof was recorded (None if not attested).
    attested_at: datetime | None = None

    @model_validator(mode="after")
    def fill_display_fields(self) -> "ReportOut":
        if not self.area:
            if self.barangay_name:
                self.area = self.barangay_name
            elif self.city:
                self.area = f"{self.city} ({self.coverage or 'All Areas'})"
        if not self.date:
            self.date = self.created_at.strftime("%b %d, %Y")
        return self