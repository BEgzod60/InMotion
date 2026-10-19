from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "dev"

    # SQLite by default so the API runs with zero extra setup;
    # point DATABASE_URL at Postgres (asyncpg) for staging/prod.
    database_url: str = "sqlite+aiosqlite:///./upscore.db"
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
    telegram_bot_username: str = ""  # without "@", used to build t.me deep links
    google_client_id: str = ""
    google_client_secret: str = ""
    gemini_api_key: str = ""

    aws_s3_bucket: str = ""
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""

    # Adaptive-module thresholds (admin-tunable in prod; env override for now).
    rw_hard_threshold: int = 18  # out of 27
    math_hard_threshold: int = 15  # out of 22


@lru_cache
def get_settings() -> Settings:
    return Settings()
