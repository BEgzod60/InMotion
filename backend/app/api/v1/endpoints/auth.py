"""Passwordless sign-in: Google and Telegram only.

There is no login or registration form anywhere in the product — the first
time an identity signs in, `accounts.get_or_create_user` creates the user;
every later sign-in finds the same row by (provider, provider_user_id).
Google and Telegram identities are never merged on a matching email: that
would let whoever controls an email address take over an existing account.
"""

import secrets
from typing import Literal, Optional
from urllib.parse import urlencode, urljoin

from fastapi import APIRouter, Cookie, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import DbSession
from app.core.config import get_settings
from app.core.security import (
    ACCESS_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
    create_access_token,
    generate_csrf_token,
)
from app.models.user import User
from app.schemas.user import (
    TelegramAuthIn,
    TelegramLoginRequestOut,
    TelegramLoginStatusOut,
    TokenOut,
    UserOut,
)
from app.services import demo as demo_service
from app.services import google_auth, sessions, telegram_login
from app.services.accounts import get_or_create_user
from app.services.rate_limit import enforce_rate_limit
from app.services.telegram_auth import validate_init_data, validate_widget_data

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

# Short-lived cookie holding the PKCE verifier and CSRF state between the
# redirect out to Google and the callback back.
OAUTH_STATE_COOKIE = "inmotion_oauth"
OAUTH_STATE_MAX_AGE = 600

REFRESH_COOKIE_PATH = "/api/v1/auth"


# --------------------------------------------------------------- cookie glue


def _set_auth_cookies(response: Response, *, access_token: str, refresh_token: str) -> None:
    common = {
        "secure": settings.cookie_secure,
        "samesite": "lax",
    }
    response.set_cookie(
        ACCESS_COOKIE_NAME,
        access_token,
        httponly=True,
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
        **common,
    )
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        refresh_token,
        httponly=True,
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path=REFRESH_COOKIE_PATH,
        **common,
    )
    # Not HttpOnly: the SPA reads it and echoes it back in a header, which
    # a cross-origin page cannot do.
    response.set_cookie(
        CSRF_COOKIE_NAME,
        generate_csrf_token(),
        httponly=False,
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path="/",
        **common,
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE_NAME, path="/")
    response.delete_cookie(REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH)
    response.delete_cookie(CSRF_COOKIE_NAME, path="/")


async def _issue_session(db: DbSession, response: Response, request: Request, user: User) -> str:
    refresh = await sessions.create_session(db, user.id, device=request.headers.get("user-agent"))
    access = create_access_token(subject=user.id)
    _set_auth_cookies(response, access_token=access, refresh_token=refresh)
    return access


def _safe_next(target: Optional[str]) -> str:
    """Only same-site paths are honoured — an open redirect here would turn
    the OAuth callback into a phishing hop."""
    if not target or not target.startswith("/") or target.startswith("//"):
        return "/app"
    return target


def _public_origin(request: Optional[Request]) -> Optional[str]:
    """Dev only: the origin the browser really used when the API is reached
    through a tunnel or proxy (X-Forwarded-Host). Lets one running backend
    serve both localhost and a temporary public URL. Never used outside dev,
    so a spoofed header cannot steer redirects in production.
    """
    if request is None or settings.environment != "dev":
        return None
    host = request.headers.get("x-forwarded-host", "").split(",")[0].strip()
    if not host or host.startswith(("localhost", "127.0.0.1")):
        return None
    proto = request.headers.get("x-forwarded-proto", "https").split(",")[0].strip() or "https"
    return f"{proto}://{host}"


def _google_redirect_uri(request: Request) -> str:
    origin = _public_origin(request)
    if origin:
        return f"{origin}/api/v1/auth/google/callback"
    return google_auth.redirect_uri_for(str(request.base_url))


def _frontend_url(path: str, request: Optional[Request] = None) -> str:
    base = (_public_origin(request) or settings.frontend_origin).rstrip("/") + "/"
    return urljoin(base, path.lstrip("/"))


def _error_redirect(reason: str, request: Optional[Request] = None) -> RedirectResponse:
    """Back to the landing page with the auth modal reopened and an error."""
    return RedirectResponse(
        _frontend_url("/", request) + "?" + urlencode({"auth_error": reason}),
        status_code=status.HTTP_303_SEE_OTHER,
    )


# -------------------------------------------------------------------- google


@router.get("/google/start")
async def google_start(request: Request, next: str = Query("/app")) -> RedirectResponse:
    if not google_auth.is_configured():
        return _error_redirect("google_not_configured", request)

    state = secrets.token_urlsafe(24)
    verifier, challenge = google_auth.make_pkce_pair()
    redirect_uri = _google_redirect_uri(request)

    response = RedirectResponse(
        google_auth.authorization_url(
            state=state, code_challenge=challenge, redirect_uri=redirect_uri
        ),
        status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    )
    # state, verifier and the post-login destination travel in one HttpOnly
    # cookie so nothing sensitive is parked in the URL.
    response.set_cookie(
        OAUTH_STATE_COOKIE,
        f"{state}:{verifier}:{_safe_next(next)}",
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=OAUTH_STATE_MAX_AGE,
        path=REFRESH_COOKIE_PATH,
    )
    return response


@router.get("/google/callback")
async def google_callback(
    request: Request,
    db: DbSession,
    code: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    error: Optional[str] = Query(None),
    inmotion_oauth: Optional[str] = Cookie(default=None),
) -> RedirectResponse:
    if error:
        return _error_redirect("google_denied", request)
    if not code or not state or not inmotion_oauth:
        return _error_redirect("invalid_state", request)

    expected_state, _, rest = inmotion_oauth.partition(":")
    verifier, _, next_path = rest.partition(":")
    if not secrets.compare_digest(expected_state, state) or not verifier:
        return _error_redirect("invalid_state", request)

    try:
        tokens = await google_auth.exchange_code(
            code=code,
            verifier=verifier,
            redirect_uri=_google_redirect_uri(request),
        )
        id_token = tokens.get("id_token")
        if not id_token:
            raise google_auth.GoogleAuthError("javobda id_token yo'q")
        claims = await google_auth.verify_id_token(id_token)
    except google_auth.GoogleAuthError:
        return _error_redirect("google_failed", request)

    user = await get_or_create_user(
        db, "google", claims["sub"], google_auth.profile_from_claims(claims)
    )
    # Google is the authority on this address, so it is safe to store on the
    # account it just authenticated — but it never *selects* an account, and
    # `users.email` is unique, so an address already claimed by a different
    # user is simply left unset rather than failing the sign-in.
    email = claims.get("email")
    if claims.get("email_verified") and email and not user.email:
        taken = (
            await db.execute(select(User.id).where(User.email == email, User.id != user.id))
        ).scalar_one_or_none()
        if taken is None:
            user.email = email
            await db.commit()

    # Promote configured admin e-mails; requires Google's verified flag so an
    # unverified address can never claim the role.
    if (
        claims.get("email_verified")
        and email
        and email.lower() in settings.admin_email_set
        and user.role != "admin"
    ):
        user.role = "admin"
        await db.commit()

    response = RedirectResponse(
        _frontend_url(_safe_next(next_path), request), status_code=status.HTTP_303_SEE_OTHER
    )
    await _issue_session(db, response, request, user)
    response.delete_cookie(OAUTH_STATE_COOKIE, path=REFRESH_COOKIE_PATH)
    return response


# ------------------------------------------------------------------ telegram


@router.get("/telegram/callback")
async def telegram_widget_callback(request: Request, db: DbSession) -> RedirectResponse:
    """Telegram Login Widget redirect target. Every field is signed by the
    bot token, so nothing the browser sends is trusted on its own."""
    params = dict(request.query_params)
    next_path = _safe_next(params.pop("next", None))

    profile = validate_widget_data(params, settings.telegram_bot_token)
    if profile is None:
        return _error_redirect("telegram_failed", request)

    user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
    response = RedirectResponse(
        _frontend_url(next_path, request), status_code=status.HTTP_303_SEE_OTHER
    )
    await _issue_session(db, response, request, user)
    return response


@router.post("/telegram/deep-link", response_model=TelegramLoginRequestOut)
async def start_telegram_deep_link(
    request: Request, db: DbSession, next: str = Query("/app")
) -> TelegramLoginRequestOut:
    """Starts a bot deep-link sign-in.

    Unlike the Login Widget this needs no BotFather domain, so it is the
    only Telegram flow that works on localhost and on any host without a
    public HTTPS name.
    """
    await enforce_rate_limit(request, "auth:tg-deeplink", limit=10, window_seconds=60)

    if not settings.telegram_bot_username:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Telegram bot sozlanmagan (TELEGRAM_BOT_USERNAME)",
        )

    row, poll_token = await telegram_login.create_request(db, _safe_next(next))
    return TelegramLoginRequestOut(
        poll_token=poll_token,
        deep_link=f"https://t.me/{settings.telegram_bot_username}?start=login_{row.start_token}",
        expires_at=row.expires_at,
    )


@router.post("/telegram/deep-link/claim", response_model=TelegramLoginStatusOut)
async def claim_telegram_deep_link(
    request: Request, response: Response, db: DbSession, poll_token: str = Query(...)
) -> TelegramLoginStatusOut:
    """Polled by the browser until the bot approves.

    The poll token never travels through Telegram, so seeing the t.me link
    is not enough to steal the resulting session.
    """
    await enforce_rate_limit(request, "auth:tg-claim", limit=120, window_seconds=60)

    state, user, next_path = await telegram_login.claim(db, poll_token)
    if state != "approved" or user is None:
        return TelegramLoginStatusOut(status=state)

    await _issue_session(db, response, request, user)
    return TelegramLoginStatusOut(
        status="approved", user=UserOut.model_validate(user), next=next_path or "/app"
    )


@router.post("/telegram", response_model=TokenOut)
async def login_with_telegram(
    payload: TelegramAuthIn, db: DbSession, response: Response, request: Request
) -> TokenOut:
    """Telegram Mini App entry point — the app runs inside Telegram, which
    hands it a signed `initData` blob instead of a redirect."""
    await enforce_rate_limit(request, "auth:telegram", limit=20, window_seconds=60)

    profile = validate_init_data(payload.init_data, settings.telegram_bot_token)
    if profile is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "initData imzosi noto'g'ri")

    user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
    access = await _issue_session(db, response, request, user)
    return TokenOut(access_token=access, user=UserOut.model_validate(user))


# ------------------------------------------------------------------- session


@router.post("/refresh", response_model=TokenOut)
async def refresh_access_token(
    db: DbSession,
    response: Response,
    request: Request,
    inmotion_refresh: Optional[str] = Cookie(default=None),
) -> TokenOut:
    """Silent re-auth for long sessions — a 134-minute mock outlives a
    15-minute access token several times over."""
    def _rejected(detail: str) -> JSONResponse:
        # Returned, not raised: an HTTPException discards cookies set on the
        # injected `response`, which would leave the stale session cookies in
        # the browser. Clearing them is what lets the frontend stop treating
        # the visitor as signed in.
        rejection = JSONResponse({"detail": detail}, status_code=status.HTTP_401_UNAUTHORIZED)
        _clear_auth_cookies(rejection)
        return rejection

    if not inmotion_refresh:
        return _rejected("Sessiya topilmadi")  # type: ignore[return-value]

    rotated = await sessions.rotate_session(db, inmotion_refresh)
    if rotated is None:
        return _rejected("Sessiya muddati tugagan")  # type: ignore[return-value]

    user_id, new_token = rotated
    user = await db.get(User, user_id)
    if user is None:
        return _rejected("Foydalanuvchi topilmadi")  # type: ignore[return-value]

    access = create_access_token(subject=user.id)
    _set_auth_cookies(response, access_token=access, refresh_token=new_token)
    return TokenOut(access_token=access, user=UserOut.model_validate(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    db: DbSession,
    response: Response,
    inmotion_refresh: Optional[str] = Cookie(default=None),
) -> None:
    if inmotion_refresh:
        await sessions.revoke_session(db, inmotion_refresh)
    _clear_auth_cookies(response)


@router.get("/providers")
async def available_providers() -> dict:
    """Lets the sign-in modal show only the buttons that will actually
    work, instead of failing after the click."""
    telegram_ready = bool(settings.telegram_bot_token and settings.telegram_bot_username)
    return {
        "google": google_auth.is_configured(),
        "telegram": telegram_ready,
        "telegram_bot": settings.telegram_bot_username or None,
        # "widget" needs a BotFather-registered domain; "deeplink" works
        # anywhere, including localhost.
        "telegram_mode": "widget" if settings.telegram_login_widget else "deeplink",
    }


@router.get("/demo-accounts")
async def demo_accounts() -> list[dict]:
    """The one-click demo accounts on offer ([] when switched off)."""
    if not demo_service.demo_enabled():
        return []
    return [{"role": role, "name": f"{first} {last}", "description": text} for role, (_k, first, last, text) in demo_service.ROLES.items()]


class DemoLoginIn(BaseModel):
    role: Literal["student", "teacher", "owner"]


@router.post("/demo-login", response_model=TokenOut)
async def demo_login(body: DemoLoginIn, db: DbSession, response: Response, request: Request) -> TokenOut:
    """Signs in as a demo account. No credentials: the accounts are unprivileged
    (see app/services/demo.py) and the whole feature can be switched off."""
    if not demo_service.demo_enabled():
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    await enforce_rate_limit(request, "demo_login", limit=30, window_seconds=60)
    users = await demo_service.ensure_demo_data(db)
    user = users[body.role]
    access = await _issue_session(db, response, request, user)
    return TokenOut(access_token=access, user=UserOut.model_validate(user))


@router.post("/dev-login", response_model=TokenOut, include_in_schema=False)
async def dev_login(
    db: DbSession,
    response: Response,
    request: Request,
    telegram_id: str = "dev-user",
) -> TokenOut:
    """Local-only shortcut so the API is testable without a real Telegram
    bot token or Google client. Disabled outside dev."""
    if settings.environment == "prod":
        raise HTTPException(status.HTTP_404_NOT_FOUND)

    user = await get_or_create_user(
        db, "telegram", telegram_id, {"first_name": "Dev", "last_name": "User"}
    )
    access = await _issue_session(db, response, request, user)
    return TokenOut(access_token=access, user=UserOut.model_validate(user))
