"""Phase E authorization sweep.

Instead of hand-picking endpoints, this walks the OpenAPI schema and calls
EVERY protected operation as an anonymous caller, as an unrelated user and
(for centre routes) as a plain student of another centre. Anything that
answers 2xx or 5xx is a hole or a crash. New routes are covered
automatically, which is the point.
"""

import re

import pytest

from app.main import app
from app.services import rate_limit
from tests.test_education import create_center, join_student, make_user

# Operations that are public on purpose (everything else must demand a login).
PUBLIC = {
    ("GET", "/api/health"),
    ("GET", "/api/v1/auth/demo-accounts"),
    ("POST", "/api/v1/auth/demo-login"),
    ("GET", "/api/v1/auth/google/callback"),
    ("GET", "/api/v1/auth/google/start"),
    ("POST", "/api/v1/auth/logout"),
    ("GET", "/api/v1/auth/providers"),
    ("POST", "/api/v1/auth/refresh"),
    ("POST", "/api/v1/auth/telegram"),
    ("GET", "/api/v1/auth/telegram/callback"),
    ("POST", "/api/v1/auth/telegram/deep-link"),
    ("POST", "/api/v1/auth/telegram/deep-link/claim"),
    ("GET", "/api/v1/catalog/categories"),
    ("GET", "/api/v1/catalog/categories/{slug}"),
    ("GET", "/api/v1/catalog/exams"),
    ("GET", "/api/v1/catalog/languages"),
    ("GET", "/api/v1/catalog/navigation"),
    ("GET", "/api/v1/catalog/stats"),
    ("GET", "/api/v1/education/invitations/link/{token}"),
    ("GET", "/api/v1/payments/providers"),
    ("GET", "/api/v1/plans"),
    ("GET", "/api/v1/reviews"),
    ("GET", "/api/v1/tests"),
    ("GET", "/api/v1/tests/{test_id}/modules"),
    ("GET", "/api/v1/time"),
}


# Signed-in users get extra data, anonymous callers get the public view. Paid
# lessons still demand a login/enrollment inside the handler (see catalog.py).
OPTIONAL_AUTH = {
    ("GET", "/api/v1/catalog/leaderboard"),
    ("GET", "/api/v1/catalog/courses"),
    ("GET", "/api/v1/catalog/courses/{slug}"),
    ("GET", "/api/v1/catalog/lessons/{lesson_id}"),
}


@pytest.fixture(autouse=True)
def _reset_limits():
    rate_limit.reset()


def _operations():
    schema = app.openapi()
    for path, ops in schema["paths"].items():
        for method, op in ops.items():
            if method.upper() in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
                yield method.upper(), path, op


def _fill(path: str) -> str:
    # Syntactically valid but non-existent ids: a correct authz layer answers
    # before it ever looks them up.
    return re.sub(r"\{[^}]+\}", "00000000-0000-0000-0000-000000000000", path)


async def _call(client, method, path, headers=None):
    kwargs = {"headers": headers or {}}
    if method in {"POST", "PUT", "PATCH"}:
        kwargs["json"] = {}
    return await client.request(method, _fill(path), **kwargs)


@pytest.mark.asyncio
async def test_every_protected_operation_rejects_anonymous_callers(client):
    leaks = []
    for method, path, op in _operations():
        if (method, path) in PUBLIC | OPTIONAL_AUTH:
            continue
        resp = await _call(client, method, path)
        if resp.status_code != 401:
            leaks.append(f"{method} {path} -> {resp.status_code}")
    assert not leaks, "Protected routes reachable without a login:\n" + "\n".join(leaks)


@pytest.mark.asyncio
async def test_public_operations_are_exactly_the_reviewed_list(client):
    """A new route without authentication fails here until a human adds it to
    PUBLIC — the review step that stops accidental exposure."""
    unprotected = {(m, p) for m, p, op in _operations() if not op.get("security")}
    assert unprotected == PUBLIC, (
        f"unreviewed public routes: {sorted(unprotected - PUBLIC)}; "
        f"no longer public: {sorted(PUBLIC - unprotected)}"
    )


@pytest.mark.asyncio
async def test_admin_routes_reject_every_non_admin(client):
    _, student_h = await make_user("Plain Student")
    _, editor_h = await make_user("Editor", role="content_editor")
    _, _, owner_h, _ = await create_center(client, "Sweep Admin Centre")

    # content_editor legitimately reaches the editor-level admin routes, so
    # only the strictly admin-only surfaces are asserted for it.
    admin_only_prefixes = ("/api/v1/admin/education", "/api/v1/admin/users", "/api/v1/admin/settings", "/api/v1/admin/payments")

    leaks = []
    for method, path, _op in _operations():
        if not path.startswith("/api/v1/admin"):
            continue
        for who, headers in (("student", student_h), ("centre owner", owner_h)):
            resp = await _call(client, method, path, headers)
            if resp.status_code != 403:
                leaks.append(f"{who}: {method} {path} -> {resp.status_code}")
        if path.startswith(admin_only_prefixes):
            resp = await _call(client, method, path, editor_h)
            if resp.status_code != 403:
                leaks.append(f"editor: {method} {path} -> {resp.status_code}")
    assert not leaks, "Admin routes open to non-admins:\n" + "\n".join(leaks)


@pytest.mark.asyncio
async def test_centre_routes_reject_outsiders_and_foreign_staff(client):
    cid_a, _, _owner_a, _ = await create_center(client, "Sweep A")
    _cid_b, _, owner_b, _ = await create_center(client, "Sweep B")
    _, outsider_h = await make_user("Outsider")
    _, student_b_h = await join_student(client, _cid_b, owner_b, "B Student")

    leaks = []
    for method, path, _op in _operations():
        if "/education/centers/{center_id}" not in path:
            continue
        # Only the real centre A id, so the check is about membership and not
        # about a missing row.
        real = path.replace("{center_id}", cid_a)
        for who, headers in (("outsider", outsider_h), ("owner of another centre", owner_b), ("student of another centre", student_b_h)):
            kwargs = {"headers": headers}
            if method in {"POST", "PUT", "PATCH"}:
                kwargs["json"] = {}
            resp = await client.request(method, _fill(real), **kwargs)
            if resp.status_code not in (403, 404):
                leaks.append(f"{who}: {method} {path} -> {resp.status_code}")
    assert not leaks, "Centre routes reachable by non-members:\n" + "\n".join(leaks)


@pytest.mark.asyncio
async def test_no_operation_crashes_on_empty_input(client):
    """5xx on garbage input means an unhandled exception path."""
    _, user_h = await make_user("Fuzz User")
    crashes = []
    for method, path, op in _operations():
        if (method, path) in PUBLIC and path.startswith("/api/v1/auth"):
            continue  # OAuth/Telegram flows call out to external services
        resp = await _call(client, method, path, user_h)
        if resp.status_code >= 500:
            crashes.append(f"{method} {path} -> {resp.status_code}")
    assert not crashes, "Server errors on empty input:\n" + "\n".join(crashes)
