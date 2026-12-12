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
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import KeyboardButton, Message, ReplyKeyboardMarkup
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.time import as_aware
from app.models.link_token import LinkToken
from app.services import telegram_login
from app.services.accounts import clean_person_name, get_or_create_user, save_name, save_phone
from app.core.config import get_settings
from bot.keyboards import open_app_kb, remove_kb, share_contact_kb

router = Router(name="inmotion")


class Registration(StatesGroup):
    """Sign-up conversation: full name first, then the phone number.

    `start_token` (in the FSM data) is the website sign-in request waiting for
    this student; it is approved only once both answers are in.
    """

    name = State()
    phone = State()


WELCOME_NEW = (
    "👋 <b>InMotion'ga xush kelibsiz!</b>\n\n"
    "SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga <b>bitta joyda</b> tayyorlaning:\n\n"
    "🎯 Haqiqiy imtihon formatidagi mock testlar\n"
    "📊 Har bir savol bo'yicha batafsil tahlil\n"
    "🏆 Ball, daraja va yutuqlar\n"
    "🔔 Natijalar va eslatmalar shu yerda\n\n"
    "Boshlashdan oldin tanishib olaylik 🙂"
)

WELCOME_BACK = (
    "🎉 <b>Qaytganingizdan xursandmiz, {name}!</b>\n\n"
    "Bugun yana bir qadam oldinga: yangi test yeching yoki oldingi natijalaringizni ko'rib chiqing.\n\n"
    "👇 Ilovani ochish uchun pastdagi tugmani bosing"
)


async def _ask_name(message: Message, state: FSMContext, start_token: str | None) -> None:
    await state.set_state(Registration.name)
    await state.update_data(start_token=start_token)
    suggestion = " ".join(filter(None, [message.from_user.first_name, message.from_user.last_name]))
    keyboard = (
        ReplyKeyboardMarkup(
            keyboard=[[KeyboardButton(text=suggestion)]],
            resize_keyboard=True,
            one_time_keyboard=True,
            input_field_placeholder="Ism va familiyangiz",
        )
        if suggestion
        else remove_kb
    )
    if start_token is None:
        # Plain /start (not a website sign-in): greet properly before asking anything.
        await message.answer(WELCOME_NEW)
    await message.answer(
        "✍️ Ro'yxatdan o'tish uchun <b>ism va familiyangizni</b> yozing "
        "(yoki pastdagi tugmani bosing).",
        reply_markup=keyboard,
    )


async def _finish_sign_in(message: Message, state: FSMContext, user_name: str | None, user_id: str) -> None:
    """After registration: approve a waiting website sign-in, or just welcome."""
    start_token = (await state.get_data()).get("start_token")
    await state.clear()

    if start_token:
        async with AsyncSessionLocal() as db:
            approved = await telegram_login.approve(db, start_token, user_id)
        if approved:
            await message.answer(
                f"✅ Saytga kirish tasdiqlandi, {user_name or 'do‘stim'}! "
                "Brauzerga qayting — sahifa o'zi ochiladi.",
                reply_markup=remove_kb,
            )
        else:
            await message.answer(
                "⚠️ Kirish havolasi muddati o'tgan (5 daqiqa). Saytda «Telegram orqali davom "
                "etish» tugmasini qayta bosing — ma'lumotlaringiz saqlandi.",
                reply_markup=remove_kb,
            )
        return

    await message.answer(
        "✅ <b>Tayyor!</b> Ma'lumotlaringiz saqlandi.\n\n"
        "Endi InMotion ilovasida birinchi mock testingizni boshlashingiz mumkin. Omad! 🍀",
        reply_markup=remove_kb,
    )
    app_kb = open_app_kb(get_settings().telegram_webapp_url)
    if app_kb:
        await message.answer("🚀 Ilovani ochish uchun tugmani bosing 👇", reply_markup=app_kb)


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
async def start_handler(message: Message, command: CommandObject, state: FSMContext) -> None:
    await state.clear()
    profile = _profile_from_message(message)
    payload = (command.args or "").strip()

    async with AsyncSessionLocal() as db:
        if payload.startswith("link_"):
            linked = await _consume_link_token(db, payload.removeprefix("link_"), profile)
            if linked:
                await message.answer(
                    "✅ Telegram akkauntingiz muvaffaqiyatli bog'landi. InMotion'dagi "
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
            start_token = payload.removeprefix("login_")
            if not user.phone_verified:
                # First sign-in: collect full name and phone before approving.
                await _ask_name(message, state, start_token)
                return
            approved = await telegram_login.approve(db, start_token, user.id)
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
                WELCOME_BACK.format(name=user.name or "do‘stim"),
                reply_markup=open_app_kb(get_settings().telegram_webapp_url) or remove_kb,
            )
        else:
            await _ask_name(message, state, None)


@router.message(Registration.name, F.text)
async def name_handler(message: Message, state: FSMContext) -> None:
    name = clean_person_name(message.text)
    if name is None:
        await message.answer("Iltimos, ism va familiyangizni matn bilan yozing (masalan: Begzod Mavlonov).")
        return

    profile = _profile_from_message(message)
    async with AsyncSessionLocal() as db:
        user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
        await save_name(db, user, name)

    await state.set_state(Registration.phone)
    await message.answer(
        f"Rahmat, <b>{name}</b>! 🙌\nEndi pastdagi tugma orqali <b>telefon raqamingizni</b> ulashing.",
        reply_markup=share_contact_kb,
    )


@router.message(F.contact)
async def contact_handler(message: Message, state: FSMContext) -> None:
    contact = message.contact
    if contact is None or contact.user_id != message.from_user.id:
        await message.answer("Faqat o'zingizning kontaktingizni ulashing.")
        return

    profile = _profile_from_message(message)
    async with AsyncSessionLocal() as db:
        user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
        await save_phone(db, user, contact.phone_number)
        user_id, user_name = user.id, user.name

    await _finish_sign_in(message, state, user_name, user_id)


@router.message(Registration.phone)
async def phone_reminder_handler(message: Message) -> None:
    await message.answer(
        "Telefon raqamingizni pastdagi «📱 Raqamni ulashish» tugmasi orqali yuboring.",
        reply_markup=share_contact_kb,
    )


@router.message(Command("app"))
async def app_handler(message: Message) -> None:
    app_kb = open_app_kb(get_settings().telegram_webapp_url)
    if app_kb is None:
        await message.answer("Mini App manzili hali sozlanmagan.")
        return
    await message.answer("InMotion ilovasi 👇", reply_markup=app_kb)


@router.message(Command("parent_off"))
async def parent_off_handler(message: Message) -> None:
    """Opt-out for guardian notifications, straight from the chat."""
    from app.services.parent_notifications import opt_out_by_chat

    async with AsyncSessionLocal() as db:
        done = await opt_out_by_chat(db, str(message.from_user.id))
    await message.answer(
        "✅ Ota-ona xabarlari o'chirildi. Qayta yoqish: InMotion → Ota-ona kabineti → Sozlamalar."
        if done else "Bu Telegram InMotion akkauntiga ulanmagan."
    )


@router.message(Command("help"))
async def help_handler(message: Message) -> None:
    await message.answer(
        "InMotion bot buyruqlari:\n"
        "/start — ro'yxatdan o'tish\n"
        "/app — Mini App'ni ochish\n"
        "/parent_off — ota-ona xabarlarini o'chirish\n"
        "Raqam ulashish — profilni to'ldirish uchun\n\n"
        "Google orqali ro'yxatdan o'tgan bo'lsangiz, profilda 'Telegram'ni ulash' "
        "tugmasini bosib, ochilgan havolani shu botda oching — akkauntlar birlashadi."
    )
