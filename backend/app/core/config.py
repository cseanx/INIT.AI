"""Application settings loaded from environment variables / .env."""

from dataclasses import dataclass
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# The Testnet deployment this repo ships with. Never valid as a Mainnet
# contract id — the settings validator refuses to start in that combination,
# which prevents verifying Mainnet transactions against a Testnet contract.
TESTNET_DEFAULT_CONTRACT_ID = "CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3"

_STELLAR_DEFAULTS = {
    "testnet": {
        "horizon": "https://horizon-testnet.stellar.org",
        "rpc": "https://soroban-testnet.stellar.org",
    },
    "mainnet": {
        "horizon": "https://horizon.stellar.org",
        "rpc": "https://soroban-mainnet.stellar.org",
    },
}


@dataclass(frozen=True)
class StellarNetworkSettings:
    """Resolved settings for one Stellar network (Testnet or Mainnet)."""

    network: Literal["testnet", "mainnet"]
    label: str
    is_mainnet: bool
    contract_id: str
    horizon_url: str
    rpc_url: str
    enabled: bool


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Session cookie
    session_cookie_name: str = "initai_session"
    session_ttl_days: int = 7
    # Frontend and API live on different sites (www.initai.site vs
    # api.initai.site), so the cookie must be SameSite=None +
    # Secure — "lax" is silently dropped by browsers on cross-site fetches,
    # which made every refresh log the user out.
    session_cookie_secure: bool = True
    session_cookie_samesite: str = "none"

    # Per-client request limits (app/services/rate_limit.py).
    rate_limit_enabled: bool = True
    # Optional error reporting; nothing is sent anywhere while unset.
    sentry_dsn: str | None = None

    # Login attempt guard: lock out an IP + email after too many failures,
    # so repeated wrong logins stop burning expensive Argon2 verifications.
    login_max_attempts: int = 5
    login_window_seconds: int = 900
    login_lockout_seconds: int = 30

    # Stellar attestation verification (runtime Testnet ↔ Mainnet).
    # The backend pins the expected contract id per network: client-submitted
    # ids are ignored, so proofs can only be recorded against contracts THIS
    # deployment trusts. Horizon is queried read-only; no keys here.
    #
    # `stellar_network` is the primary/default network (also the API default
    # when a request omits `network`). Both networks can be enabled at once so
    # the in-app toggle works; Mainnet needs its contract id AND
    # STELLAR_MAINNET_ACK=true (deliberate opt-in — real XLM moves).
    # Runbook: contracts/soroban/MAINNET-RUNBOOK.md.
    stellar_network: Literal["testnet", "mainnet"] = "testnet"
    # Legacy/primary override. When unset, the per-network id below is used.
    stellar_contract_id: str | None = None
    stellar_testnet_contract_id: str = TESTNET_DEFAULT_CONTRACT_ID
    stellar_mainnet_contract_id: str | None = None
    stellar_mainnet_ack: bool = False
    # Primary-network endpoint overrides (unset = network defaults).
    stellar_horizon_base: str | None = None
    stellar_rpc_url: str | None = None
    # Mainnet-specific overrides used when the toggle targets Mainnet.
    stellar_mainnet_horizon_base: str | None = None
    stellar_mainnet_rpc_url: str | None = None

    @model_validator(mode="after")
    def _validate_stellar_network(self) -> "Settings":
        if self.stellar_mainnet_contract_id:
            if self.stellar_mainnet_contract_id == TESTNET_DEFAULT_CONTRACT_ID:
                raise ValueError(
                    "STELLAR_MAINNET_CONTRACT_ID must not be the Testnet deployment."
                )
            if not self.stellar_mainnet_ack:
                raise ValueError(
                    "STELLAR_MAINNET_CONTRACT_ID requires STELLAR_MAINNET_ACK=true "
                    "(deliberate opt-in: attestations cost real XLM)."
                )
        if self.stellar_network == "mainnet":
            if not self.stellar_mainnet_ack:
                raise ValueError(
                    "STELLAR_NETWORK=mainnet requires STELLAR_MAINNET_ACK=true "
                    "(deliberate opt-in: attestations cost real XLM)."
                )
            mainnet_contract = self.stellar_contract_id or self.stellar_mainnet_contract_id
            if not mainnet_contract or mainnet_contract == TESTNET_DEFAULT_CONTRACT_ID:
                raise ValueError(
                    "STELLAR_NETWORK=mainnet needs a Mainnet contract id "
                    "(STELLAR_CONTRACT_ID or STELLAR_MAINNET_CONTRACT_ID)."
                )
        return self

    @property
    def stellar_network_label(self) -> str:
        """'Testnet' or 'Mainnet' — label of the primary/default network."""
        return "Mainnet" if self.stellar_network == "mainnet" else "Testnet"

    def stellar_contract_for(self, network: str) -> str:
        """Contract id this deployment trusts for `network` ('' when unset)."""
        if network == self.stellar_network and self.stellar_contract_id:
            return self.stellar_contract_id
        if network == "mainnet":
            return self.stellar_mainnet_contract_id or ""
        return self.stellar_testnet_contract_id

    def stellar_config(self, network: str) -> StellarNetworkSettings:
        """Resolve one network's contract, endpoints, and availability."""
        if network not in ("testnet", "mainnet"):
            raise ValueError(f"Unsupported Stellar network: {network!r}")
        is_primary = network == self.stellar_network
        defaults = _STELLAR_DEFAULTS[network]
        is_mainnet = network == "mainnet"
        horizon = (
            self.stellar_horizon_base
            if is_primary and self.stellar_horizon_base
            else self.stellar_mainnet_horizon_base
            if is_mainnet and self.stellar_mainnet_horizon_base
            else defaults["horizon"]
        )
        rpc = (
            self.stellar_rpc_url
            if is_primary and self.stellar_rpc_url
            else self.stellar_mainnet_rpc_url
            if is_mainnet and self.stellar_mainnet_rpc_url
            else defaults["rpc"]
        )
        contract = self.stellar_contract_for(network)
        return StellarNetworkSettings(
            network=network,  # type: ignore[arg-type]
            label="Mainnet" if is_mainnet else "Testnet",
            is_mainnet=is_mainnet,
            contract_id=contract,
            horizon_url=horizon,
            rpc_url=rpc,
            enabled=bool(contract) and (not is_mainnet or self.stellar_mainnet_ack),
        )

    @property
    def stellar_networks(self) -> dict[str, StellarNetworkSettings]:
        return {
            "testnet": self.stellar_config("testnet"),
            "mainnet": self.stellar_config("mainnet"),
        }

    @property
    def stellar_horizon_url(self) -> str:
        return self.stellar_config(self.stellar_network).horizon_url

    @property
    def stellar_rpc_endpoint(self) -> str:
        return self.stellar_config(self.stellar_network).rpc_url

    # Account / email configuration
    frontend_url: str = "http://localhost:5173"
    email_from: str = "noreply@init.ai"
    email_verification_ttl_hours: int = 24
    password_reset_ttl_hours: int = 1
    email_change_ttl_hours: int = 24

    # SMTP delivery. When SMTP_HOST is set, verification / password-reset
    # messages are sent for real; otherwise they are logged to stdout
    # (development-safe). Works with any provider that exposes SMTP
    # (Resend, Postmark, SES, Gmail app passwords, a local relay, …).
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    # 587 usually needs STARTTLS; 465 uses implicit TLS (SMTP_SSL).
    smtp_starttls: bool = True
    smtp_ssl: bool = False
    smtp_timeout_seconds: int = 15

    # When true, email content (including one-time links) is logged to stdout.
    # Keep true in development; set false in production when SMTP is configured
    # so verification/reset tokens never appear in server logs.
    email_log_enabled: bool = True

    # Comma-separated emails allowed to log in without email_verified.
    # Empty by default so production accounts must verify. Seed/demo accounts
    # are created verified; set this only for local demo accounts that cannot
    # receive email.
    demo_bypass_emails: str = ""

    # Developer accounts allowed to see EVERY user's wallet and transaction
    # records. Comma-separated emails (case-insensitive). Regular users --
    # including LGU Administrators -- only ever see their own wallets.
    developer_emails: str = ""

    # Climate Intelligence assistant. Gemini is optional: when the key is
    # absent, quota is exhausted, or the provider fails, answers fall back to
    # the deterministic rules over the same grounded snapshot/report data.
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_timeout_seconds: float = 25.0
    gemini_max_output_tokens: int = 1200
    # Per-user daily limits (UTC day). The Gemini cap protects the shared
    # free-tier quota; rules fallback remains available up to the query cap.
    climate_daily_query_limit: int = 100
    climate_daily_gemini_limit: int = 20

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def developer_email_set(self) -> set[str]:
        return {
            email.strip().lower()
            for email in self.developer_emails.split(",")
            if email.strip()
        }

    @property
    def sqlalchemy_url(self) -> str:
        """DATABASE_URL as given by Neon is `postgresql://...`; force the
        psycopg (v3) driver so the verbatim Neon URL works out of the box."""
        url = self.database_url
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url


settings = Settings()
