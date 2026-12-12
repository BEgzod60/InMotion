import pytest

from app.services.assistant.knowledge import PAGES, links_for
from app.services.assistant import service as assistant_service
from tests.test_admin import _make_admin


# ---- link routing: only real routes, only what the role may open ----


def test_student_question_gets_the_tests_page_but_never_the_admin_panel():
    links = links_for("Testlarni qayerdan topsam bo'ladi?", signed_in=True, is_admin=False)
    assert {"label": "Testlar sahifasiga o'tish", "href": "/app/tests"} in links
    assert all(link["href"] != "/admin" for link in links)


def test_admin_question_gets_the_admin_panel():
    links = links_for("Admin panelga qanday kiraman?", signed_in=True, is_admin=True)
    assert {"label": "Admin panelga o'tish", "href": "/admin"} in links


def test_every_href_is_a_real_route_from_the_catalogue():
    hrefs = {page.href for page in PAGES.values()}
    for question in (
        "test ishlash",
        "natijalarim",
        "profilimni o'zgartirish",
        "obuna narxi",
        "to'lov click",
        "o'quv markazlari",
        "markaz ochish arizasi",
        "admin panel",
        "ota-ona kabineti",
    ):
        for link in links_for(question, signed_in=True, is_admin=True):
            assert link["href"] in hrefs


def test_center_manager_gets_their_own_manage_link_and_no_duplicate():
    links = links_for(
        "test yaratmoqchiman",
        signed_in=True,
        is_admin=False,
        center_id="center-42",
    )
    assert links[0] == {
        "label": "Markazni boshqarishga o'tish",
        "href": "/education/manage/center-42",
    }
    assert all(link["href"] != "/app/tests" for link in links)


def test_guest_links_never_point_into_the_cabinet():
    links = links_for("Testlarni qayerdan topsam bo'ladi?", signed_in=False, is_admin=False)
    assert links == []


def test_greeting_gets_no_link():
    assert links_for("Salom!", signed_in=True, is_admin=True) == []


# ---- the endpoint ----


class _FakeAI:
    def __init__(self):
        self.calls = []

    async def chat(self, system, messages):
        self.calls.append((system, messages))
        return "**Natijalar** sahifasida ballaringizni ko'rasiz."


@pytest.mark.asyncio
async def test_chat_returns_ai_reply_and_a_real_link(client, monkeypatch):
    fake = _FakeAI()
    monkeypatch.setattr(assistant_service, "get_ai_client", lambda: fake)

    headers = await _make_admin("assistant-student", "student", client)
    resp = await client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "Test natijalarimni qayerdan ko'raman?", "lang": "uz"},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "ai"
    assert "Natijalar" in body["reply"]
    assert body["links"] == [
        {"label": "Natijalar sahifasiga o'tish", "href": "/app/results"},
        {"label": "Testlar sahifasiga o'tish", "href": "/app/tests"},
    ]
    # The prompt must carry the role, so a student is never offered admin work.
    assert "o'quvchi" in fake.calls[0][0]
    assert fake.calls[0][1][-1]["content"].startswith("Test natijalarimni")


@pytest.mark.asyncio
async def test_chat_falls_back_when_the_model_is_unavailable(client, monkeypatch):
    from app.services.ai_import.ai_client import NullAIClient

    monkeypatch.setattr(assistant_service, "get_ai_client", lambda: NullAIClient())

    resp = await client.post(
        "/api/v1/assistant/chat",
        json={"message": "Qanday qilib test ishlayman?", "lang": "uz"},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "offline"
    assert "Testlar" in body["reply"]
    # A guest still gets the sign-in button, never a cabinet page.
    assert body["links"] == [{"label": "Kirish oynasini ochish", "href": "/?auth=1"}]


@pytest.mark.asyncio
async def test_chat_rejects_an_overlong_message(client):
    resp = await client.post(
        "/api/v1/assistant/chat",
        json={"message": "x" * 1600, "lang": "uz"},
    )
    assert resp.status_code == 422
