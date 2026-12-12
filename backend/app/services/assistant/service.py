"""The chat turn: prompt building, the Gemini call, and the offline fallback.

The fallback matters. A missing key, a retired model or an upstream 5xx must
not leave the widget dead — in that case a short, hand-written answer from the
same knowledge base is returned and the reply is marked ``source="offline"``.
"""

from __future__ import annotations

import re
from typing import Optional

from app.models.user import User
from app.services.ai_import.ai_client import get_ai_client
from app.services.assistant import knowledge

MAX_REPLY_CHARS = 3500

# Short canned answers used only when the model is unavailable. Keyed by the
# same keywords as the link rules so the text and the button agree.
FALLBACK: list[tuple[tuple[str, ...], str]] = [
    (
        ("test ishla", "testlar", "тест", "test", "mock", "imtihon", "экзамен"),
        "Testlarni **Testlar** bo'limida topasiz: ro'yxatdan kerakli testni tanlab, "
        "\"Boshlash\" tugmasini bosing. Test ichida taymer ishlaydi va javoblaringiz "
        "avtomatik saqlanadi. Pastdagi tugma sizni o'sha sahifaga olib boradi.",
    ),
    (
        ("natija", "результат", "result", "ball", "score", "tahlil"),
        "O'tgan testlaringiz natijasi **Natijalar** bo'limida turadi. Har bir natijani "
        "ochsangiz, ball, to'g'ri javoblar va tushuntirishlar ko'rinadi.",
    ),
    (
        ("profil", "профиль", "profile"),
        "Profilni **Profil** sahifasida o'zgartirasiz: ism, rasm va aloqa ma'lumotlari. "
        "Til va boshqa sozlamalar **Sozlamalar** sahifasida.",
    ),
    (
        ("markaz", "центр", "center", "guruh", "group"),
        "O'quv markazlari **Markazlar** sahifasida. O'z markazingizni ochish uchun ariza "
        "qoldirasiz, markaz egasi va o'qituvchilari uchun boshqaruv paneli bor: testlar, "
        "guruhlar, o'quvchilar va natijalar.",
    ),
    (
        ("to'lov", "оплат", "payment", "click", "payme", "obuna", "premium", "tarif"),
        "To'lov **To'lovlar** sahifasida: Click yoki Payme orqali amalga oshiriladi. "
        "Premium tariflar **Premium** sahifasida ko'rsatilgan.",
    ),
    (
        ("kirish", "ro'yxatdan", "войти", "регистрац", "login", "google", "telegram"),
        "Kirish uchun saytdagi \"Kirish\" tugmasini bosing. Google akkaunt yoki Telegram "
        "bot orqali bir bosishda kirasiz — parol kerak emas.",
    ),
]

GENERIC = (
    "Men InMotion AI yordamchisiman. Platformadan foydalanish, testlar, natijalar, "
    "o'quv markazlari va sozlamalar bo'yicha yordam beraman. Savolingizni yozing yoki "
    "quyidagi tayyor savollardan birini tanlang."
)

OFF_TOPIC = (
    "Men faqat InMotion platformasi bo'yicha yordamchiman, shu sababli bu savolga javob "
    "bera olmayman. Testlar, natijalar, o'quv markazlari yoki profil haqida so'rasangiz, "
    "bajonidil yordam beraman."
)

_OFF_TOPIC_HINTS = (
    "ob-havo", "погода", "weather", "futbol", "football", "reja tuz", "she'r", "стих",
    "kod yoz", "напиши код", "write code", "python", "retsept", "recipe", "siyosat",
    "политик", "politics", "dorixona", "film", "кино", "movie",
)


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _fallback_reply(message: str) -> str:
    lowered = message.lower()
    if any(hint in lowered for hint in _OFF_TOPIC_HINTS):
        return OFF_TOPIC
    for words, text in FALLBACK:
        if any(word in lowered for word in words):
            return text
    return GENERIC


async def center_context(db, user: Optional[User]) -> tuple[Optional[str], Optional[str]]:
    """The user's first study-center id and their role in it, if any.

    Used for two things: the manage link must point at the user's own center,
    and the prompt should only offer management help to center staff.
    """
    if user is None:
        return None, None
    from sqlalchemy import select

    from app.models.education import CenterMember

    row = (
        await db.execute(
            select(CenterMember)
            .where(CenterMember.user_id == user.id, CenterMember.status == "active")
            .limit(1)
        )
    ).scalar_one_or_none()
    if row is None:
        return None, None
    return row.center_id, row.role


async def answer(
    db,
    user: Optional[User],
    *,
    message: str,
    history: list[dict[str, str]],
    lang: str,
) -> dict:
    """One assistant turn. Always returns a reply plus real page links."""
    signed_in = user is not None
    is_admin = bool(user and user.role in ("admin", "content_editor"))
    center_id, center_role = await center_context(db, user)

    role = user.role if user else "guest"
    system = knowledge.build_system_prompt(role=role, center_role=center_role, lang=lang)

    turns: list[dict[str, str]] = []
    for item in history[-8:]:
        content = _clean(str(item.get("content", "")))[:1500]
        if content:
            turns.append({"role": item.get("role", "user"), "content": content})
    turns.append({"role": "user", "content": message})

    client = get_ai_client()
    reply = await client.chat(system, turns)
    source = "ai" if reply else "offline"
    reply = (reply or _fallback_reply(message))[:MAX_REPLY_CHARS]

    links = knowledge.links_for(
        message,
        signed_in=signed_in,
        is_admin=is_admin,
        center_id=center_id,
    )
    if not links and not signed_in:
        # A guest has no cabinet to open, but the sign-in dialog is the next
        # useful step for almost every question they can ask.
        links = [{"label": knowledge.PAGES["login"].label, "href": knowledge.PAGES["login"].href}]
    if not reply.strip():
        reply = GENERIC
        source = "offline"

    return {"reply": reply, "links": links, "source": source}
