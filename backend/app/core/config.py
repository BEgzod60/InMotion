from functools import lru_cache
from typing import Optional

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Two files, lowest priority first: the repo-root .env holds the values
    # shared with docker-compose and the frontend, while backend/.env (if
    # present) overrides them for a local API run.
    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    environment: str = "dev"

    # SQLite by default so the API runs with zero extra setup;
    # point DATABASE_URL at Postgres (asyncpg) for staging/prod.
    database_url: str = "sqlite+aiosqlite:///./inmotion.db"
    redis_url: str = "redis://localhost:6379/0"

    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    # Sliding window: a session survives this long between refreshes, so an
    # exam in progress never expires but an abandoned device eventually does.
    refresh_token_expire_days: int = 30
    # Cookies must be Secure in production; local dev is plain http.
    cookie_secure: bool = False

    telegram_bot_token: str = ""
    telegram_bot_username: str = ""  # bare username; see the validator below
    # The Login Widget only renders on a domain registered with BotFather
    # (/setdomain), so it is off by default and the bot deep-link flow is
    # used instead — that one works on localhost too.
    telegram_login_widget: bool = False
    # Public HTTPS URL of the frontend's /app, opened as the Mini App from
    # the bot's menu button. Telegram rejects plain http.
    telegram_webapp_url: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    # Must match a redirect URI registered on the Google OAuth client. Left
    # empty, it is derived from the incoming request's base URL, which works
    # in local dev but not behind a proxy that rewrites the host.
    google_redirect_uri: str = ""
    gemini_api_key: str = ""
    # Google retires models often; override with GEMINI_MODEL without a code change.
    gemini_model: str = "gemini-3.5-flash-lite"
    # Comma-separated e-mails that become admins on their next Google sign-in
    # (only when Google reports the address as verified).
    admin_emails: str = ""

    # Where to send the browser back after an OAuth round trip, and the only
    # origin a `next` parameter may point at.
    frontend_origin: str = "http://localhost:3000"

    # --- Payments (see docs/PAYMENTS.md). Empty = that provider is switched off.
    # Payme Business cabinet: merchant id + the cash-register key. The test
    # cabinet has its own key; with PAYME_TEST_MODE=true the test key and the
    # test checkout (test.paycom.uz) are used.
    payme_merchant_id: str = ""
    payme_key: str = ""
    payme_test_key: str = ""
    payme_test_mode: bool = False
    # Click merchant cabinet: service id, merchant id and the secret key.
    click_service_id: str = ""
    click_merchant_id: str = ""
    click_secret_key: str = ""

    # One-click demo accounts (student / teacher / center owner) on the sign-in
    # dialog. On by default everywhere except prod; set DEMO_ACCOUNTS_ENABLED=true
    # to show them in production too. See app/services/demo.py.
    demo_accounts_enabled: Optional[bool] = None

    aws_s3_bucket: str = ""
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""

    # Adaptive-module thresholds (admin-tunable in prod; env override for now).
    rw_hard_threshold: int = 18  # out of 27
    math_hard_threshold: int = 15  # out of 22


    @model_validator(mode="after")
    def _production_must_be_hardened(self) -> "Settings":
        """Refuse to boot in prod with development defaults: a guessable
        JWT secret lets anyone mint an admin session, and a non-Secure
        cookie travels over plain http."""
        if self.environment != "prod":
            return self
        weak = {"", "change-me", "changeme", "secret", "dev", "test"}
        if self.jwt_secret.lower() in weak or len(self.jwt_secret) < 32:
            raise ValueError("ENVIRONMENT=prod requires JWT_SECRET of at least 32 random characters")
        if not self.cookie_secure:
            raise ValueError("ENVIRONMENT=prod requires COOKIE_SECURE=true (HTTPS only)")
        return self

    @property
    def demo_accounts_on(self) -> bool:
        if self.demo_accounts_enabled is not None:
            return self.demo_accounts_enabled
        return self.environment != "prod"

    @field_validator("telegram_bot_username", mode="after")
    @classmethod
    def _bare_username(cls, value: str) -> str:
        """The Telegram Login Widget and t.me deep links both want a bare
        username, but a full `https://t.me/<bot>` URL is the natural thing
        to paste into .env — accept either."""
        value = value.strip().rstrip("/")
        for prefix in ("https://t.me/", "http://t.me/", "t.me/", "@"):
            if value.lower().startswith(prefix.lower()):
                value = value[len(prefix):]
                break
        return value

    @field_validator("database_url", mode="after")
    @classmethod
    def _async_driver(cls, value: str) -> str:
        """Hosting panels hand out `postgres://` / `postgresql://` URLs, but
        the async engine needs the asyncpg driver spelled out."""
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+asyncpg://" + value[len(prefix):]
        return value

    @property
    def admin_email_set(self) -> frozenset[str]:
        return frozenset(e.strip().lower() for e in self.admin_emails.split(",") if e.strip())

    @field_validator("frontend_origin", mode="after")
    @classmethod
    def _no_trailing_slash(cls, value: str) -> str:
        return value.rstrip("/")


@lru_cache
def get_settings() -> Settings:
    return Settings()
