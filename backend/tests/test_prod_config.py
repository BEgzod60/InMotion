"""The app must refuse to start in production with development defaults."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings

STRONG = "x" * 40


def make(**kw):
    return Settings(_env_file=None, **kw)


def test_prod_rejects_default_or_short_jwt_secret():
    for bad in ("change-me", "short", ""):
        with pytest.raises(ValidationError):
            make(environment="prod", jwt_secret=bad, cookie_secure=True)


def test_prod_requires_secure_cookies():
    with pytest.raises(ValidationError):
        make(environment="prod", jwt_secret=STRONG, cookie_secure=False)


def test_prod_accepts_hardened_settings_and_dev_stays_easy():
    assert make(environment="prod", jwt_secret=STRONG, cookie_secure=True).environment == "prod"
    assert make(environment="dev").jwt_secret == "change-me"  # local dev needs no setup
