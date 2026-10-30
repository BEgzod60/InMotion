"""Tech spec, bot responsibilities: "ro'yxatdan o'tish, kontakt olish,
akkaunt bog'lash, eslatmalar". Talks to the same database as the FastAPI
backend (via `app.core.database`), reusing `app.services.accounts` so a
student who signs up through the bot and one who signs up through the
mini app end up with identical `User`/`AuthIdentity` rows.
"""

from datetime import datetime, timezone

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.filters.command import CommandObject
from aiogram.types import Message
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.time import as_aware
from app.models.link_token import LinkToken
from app.services import telegram_login
from app.services.accounts import get_or_create_user, save_phone
from app.core.config import get_settings
from bot.keyboards import open_app_kb, remove_kb, share_contact_kb

router = Router(name="upscore")


async def _consume_link_token(db, raw_token: str, telegram_identity_profile: dict) -> bool:
    """Attaches the Telegram account that opened `t.me/<bot>?start=link_<token>`
    to the user who requested that token (tech spec: "Bir tugma bilan
    bog'lash"). Returns True if the token was valid and just consumed.
    """
    result = await db.execute(select(LinkToken).where(LinkToken.token == raw_token))
    token = result.scalar_one_or_none()
    if token is None or token.consumed_at is not None:
        return False
    if as_aware(token.expires_at) < datetime.now(timezone.utc):
        return False

    from app.models.user import AuthIdentity  # local import avoids a cycle at module load time

    existing = await db.execute(
        select(AuthIdentity).where(
            AuthIdentity.provider == "telegram",
            AuthIdentity.provider_user_id == str(telegram_identity_profile["id"]),
        )
    )
    if existing.scalar_one_or_none() is not None:
        return False  # this Telegram account is already linked somewhere

    db.add(
        AuthIdentity(
            user_id=token.user_id,
            provider="telegram",
            provider_user_id=str(telegram_identity_profile["id"]),
            username=telegram_identity_profile.get("username"),
            raw_profile=telegram_identity_profile,
        )
    )
    token.consumed_at = datetime.now(timezone.utc)
    await db.commit()
    return True


def _profile_from_message(message: Message) -> dict:
    u = message.from_user
    return {
        "id": u.id,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "username": u.username,
        "language_code": u.language_code or "uz",
    }


@router.message(CommandStart())
async def start_handler(message: Message, command: CommandObject) -> None:
    profile = _profile_from_message(message)
    payload = (command.args or "").strip()

    async with AsyncSessionLocal() as db:
        if payload.startswith("link_"):
            linked = await _consume_link_token(db, payload.removeprefix("link_"), profile)
            if linked:
                await message.answer(
                    "✅ Telegram akkauntingiz muvaffaqiyatli bog'landi. UPscore'dagi "
                    "natijalaringiz va eslatmalar endi shu yerga keladi."
                )
                return
            await message.answer(
                "⚠️ Bog'lash havolasi yaroqsiz yoki muddati o'tgan. Saytdan qaytadan urinib ko'ring."
            )
            return

        if payload.startswith("login_"):
            # Site sign-in: Telegram has already authenticated this user for
            # us, so the browser that started the request never had to prove
            # anything about who it is.
            user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
            approved = await telegram_login.approve(
                db, payload.removeprefix("login_"), user.id
            )
            if approved:
                await message.answer(
                    f"✅ Saytga kirish tasdiqlandi, {user.name or 'do‘stim'}! "
                    "Brauzerga qayting — sahifa o'zi ochiladi.",
                    reply_markup=remove_kb,
                )
            else:
                await message.answer(
                    "⚠️ Kirish havolasi yaroqsiz yoki muddati o'tgan (5 daqiqa). "
                    "Saytda «Telegram orqali davom etish» tugmasini qayta bosing."
                )
            return

        referral_code = payload.removeprefix("ref_") if payload.startswith("ref_") else None

        user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
        if referral_code and not user.referred_by_teacher_id:
            user.referred_by_teacher_id = referral_code
            await db.commit()

        if user.phone_verified:
            await message.answer(
                f"Xush kelibsiz, {user.name or 'do‘stim'}! UPscore'da SAT mock testlarini "
                "yechishga tayyormisiz? Ilovani oching va mashqni boshlang.",
                reply_markup=open_app_kb(get_settings().telegram_webapp_url) or remove_kb,
            )
        else:
            await message.answer(
                "UPscore botiga xush kelibsiz! Davom etish uchun telefon raqamingizni ulashing.",
                reply_markup=share_contact_kb,
            )


@router.message(F.contact)
async def contact_handler(message: Message) -> None:
    contact = message.contact
    if contact is None or contact.user_id != message.from_user.id:
        await message.answer("Faqat o'zingizning kontaktingizni ulashing.")
        return

    profile = _profile_from_message(message)
    async with AsyncSessionLocal() as db:
        user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
        await save_phone(db, user, contact.phone_number)

    await message.answer(
        "Rahmat! Raqamingiz saqlandi. Endi UPscore ilovasida birinchi mock testingizni boshlashingiz mumkin.",
        reply_markup=remove_kb,
    )
    app_kb = open_app_kb(get_settings().telegram_webapp_url)
    if app_kb:
        await message.answer("Ilovani ochish uchun tugmani bosing 👇", reply_markup=app_kb)


@router.message(Command("app"))
async def app_handler(message: Message) -> None:
    app_kb = open_app_kb(get_settings().telegram_webapp_url)
    if app_kb is None:
        await message.answer("Mini App manzili hali sozlanmagan.")
        return
    await message.answer("UPscore ilovasi 👇", reply_markup=app_kb)


@router.message(Command("help"))
async def help_handler(message: Message) -> None:
    await message.answer(
        "UPscore bot buyruqlari:\n"
        "/start — ro'yxatdan o'tish\n"
        "/app — Mini App'ni ochish\n"
        "Raqam ulashish — profilni to'ldirish uchun\n\n"
        "Google orqali ro'yxatdan o'tgan bo'lsangiz, profilda 'Telegram'ni ulash' "
        "tugmasini bosib, ochilgan havolani shu botda oching — akkauntlar birlashadi."
    )
