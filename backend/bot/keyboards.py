from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
    ReplyKeyboardRemove,
    WebAppInfo,
)

share_contact_kb = ReplyKeyboardMarkup(
    keyboard=[[KeyboardButton(text="📱 Raqamni ulashish", request_contact=True)]],
    resize_keyboard=True,
    one_time_keyboard=True,
)

remove_kb = ReplyKeyboardRemove()


def open_app_kb(webapp_url: str) -> InlineKeyboardMarkup | None:
    """Inline button that opens the Mini App; None when no HTTPS URL is set."""
    if not webapp_url:
        return None
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="🚀 InMotion'ni ochish", web_app=WebAppInfo(url=webapp_url))]]
    )
