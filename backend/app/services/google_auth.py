"""Google OpenID Connect — authorization code flow with PKCE.

The ID token is verified locally (RS256 signature against Google's JWKS,
then issuer / audience / expiry) rather than trusted because it arrived
over TLS: the token endpoint response is the only thing TLS vouches for,
not the claims inside it.

Only `python-jose` and `httpx` are used, both already project dependencies.
"""

import base64
import hashlib
import secrets
import time
from typing import Optional

import httpx
from jose import jwt
from jose.exceptions import JWTError

from app.core.config import get_settings

settings = get_settings()

AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = {"https://accounts.google.com", "accounts.google.com"}

SCOPES = "openid email profile"

# Google rotates signing keys slowly; refetching on every login would add a
# round trip to each sign-in and hand Google a trivial DoS lever over us.
_jwks_cache: dict = {"keys": [], "fetched_at": 0.0}
_JWKS_TTL_SECONDS = 3600


class GoogleAuthError(Exception):
    """Raised for any failure that must not be reported to the user in
    detail — the endpoint turns it into a generic 401."""


def is_configured() -> bool:
    return bool(settings.google_client_id and settings.google_client_secret)


def make_pkce_pair() -> tuple[str, str]:
    """Returns (verifier, S256 challenge)."""
    verifier = secrets.token_urlsafe(64)[:128]
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return verifier, challenge


def authorization_url(*, state: str, code_challenge: str, redirect_uri: str) -> str:
    from urllib.parse import urlencode

    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": SCOPES,
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        # Keeps repeat sign-ins to one click while still letting a user who
        # is signed into several Google accounts pick one.
        "prompt": "select_account",
    }
    return f"{AUTH_ENDPOINT}?{urlencode(params)}"


async def _fetch_jwks() -> list[dict]:
    now = time.time()
    if _jwks_cache["keys"] and now - _jwks_cache["fetched_at"] < _JWKS_TTL_SECONDS:
        return _jwks_cache["keys"]

    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(JWKS_URI)
    if response.status_code != 200:
        # A stale cache is better than failing every login while Google's
        # cert endpoint is briefly unavailable.
        if _jwks_cache["keys"]:
            return _jwks_cache["keys"]
        raise GoogleAuthError("JWKS olinmadi")

    keys = response.json().get("keys", [])
    _jwks_cache["keys"] = keys
    _jwks_cache["fetched_at"] = now
    return keys


async def exchange_code(*, code: str, verifier: str, redirect_uri: str) -> dict:
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.post(
            TOKEN_ENDPOINT,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": verifier,
            },
        )
    if response.status_code != 200:
        raise GoogleAuthError(f"Token almashuvi muvaffaqiyatsiz: {response.status_code}")
    return response.json()


async def verify_id_token(id_token: str) -> dict:
    """Returns the verified claims, or raises GoogleAuthError."""
    try:
        header = jwt.get_unverified_header(id_token)
    except JWTError as exc:
        raise GoogleAuthError("ID token o'qib bo'lmadi") from exc

    kid = header.get("kid")
    keys = await _fetch_jwks()
    key = next((k for k in keys if k.get("kid") == kid), None)
    if key is None:
        # A key we have never seen may mean Google rotated mid-flight.
        _jwks_cache["fetched_at"] = 0.0
        keys = await _fetch_jwks()
        key = next((k for k in keys if k.get("kid") == kid), None)
    if key is None:
        raise GoogleAuthError("ID token kaliti topilmadi")

    try:
        claims = jwt.decode(
            id_token,
            key,
            algorithms=[header.get("alg", "RS256")],
            audience=settings.google_client_id,
            options={"verify_at_hash": False},
        )
    except JWTError as exc:
        raise GoogleAuthError("ID token imzosi yoki muddati yaroqsiz") from exc

    if claims.get("iss") not in ISSUERS:
        raise GoogleAuthError("ID token issuer noto'g'ri")
    if not claims.get("sub"):
        raise GoogleAuthError("ID tokenda 'sub' yo'q")

    return claims


def profile_from_claims(claims: dict) -> dict:
    """Maps Google claims onto the shape `accounts.get_or_create_user` reads."""
    return {
        "first_name": claims.get("given_name"),
        "last_name": claims.get("family_name"),
        "username": claims.get("email"),
        "photo_url": claims.get("picture"),
        "language_code": (claims.get("locale") or "uz").split("-")[0],
        "email": claims.get("email"),
        "email_verified": claims.get("email_verified", False),
    }


def redirect_uri_for(base_url: str) -> str:
    """Google requires an exact, pre-registered redirect URI."""
    configured: Optional[str] = settings.google_redirect_uri or None
    if configured:
        return configured
    return f"{base_url.rstrip('/')}/api/v1/auth/google/callback"
