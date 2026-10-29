"""Verifies data Telegram hands us, for both entry points.

Mini App `initData`:
https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

Login Widget callback (the browser flow used on the landing page):
https://core.telegram.org/widgets/login#checking-authorization

The two use *different* secret keys — the Mini App derives it with
HMAC(key="WebAppData", msg=bot_token) while the widget uses a plain
SHA-256 of the bot token. Mixing them up silently rejects every login.
"""
import hashlib
import hmac
import json
import time
from typing import Optional
from urllib.parse import parse_qsl

# A widget payload is signed but not bound to a session, so a captured URL
# would otherwise be replayable forever.
WIDGET_MAX_AGE_SECONDS = 300


def validate_init_data(init_data: str, bot_token: str) -> Optional[dict]:
    if not bot_token:
        return None

    # Garbage in the body must read as "not authenticated", not blow up:
    # parse_qsl(strict_parsing=True) raises ValueError on a malformed string.
    try:
        pairs = dict(parse_qsl(init_data, strict_parsing=True))
    except ValueError:
        return None

    received_hash = pairs.pop("hash", None)
    if not received_hash:
        return None

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    computed_hash = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(computed_hash, received_hash):
        return None

    user_raw = pairs.get("user")
    if not user_raw:
        return None

    try:
        return json.loads(user_raw)
    except json.JSONDecodeError:
        return None


def validate_widget_data(payload: dict, bot_token: str) -> Optional[dict]:
    """Checks a Telegram Login Widget callback and returns the user profile.

    `payload` is the raw query string Telegram redirected with: id,
    first_name, last_name, username, photo_url, auth_date, hash.
    """
    if not bot_token:
        return None

    data = {k: v for k, v in payload.items() if v is not None}
    received_hash = data.pop("hash", None)
    if not received_hash:
        return None

    data_check_string = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    secret_key = hashlib.sha256(bot_token.encode()).digest()
    computed_hash = hmac.new(
        secret_key, data_check_string.encode(), hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(computed_hash, received_hash):
        return None

    try:
        auth_date = int(data.get("auth_date", "0"))
    except (TypeError, ValueError):
        return None
    if auth_date <= 0 or time.time() - auth_date > WIDGET_MAX_AGE_SECONDS:
        return None

    if not data.get("id"):
        return None

    return {
        "id": data["id"],
        "first_name": data.get("first_name"),
        "last_name": data.get("last_name"),
        "username": data.get("username"),
        "photo_url": data.get("photo_url"),
        "language_code": "uz",
    }
