"""Telegram bot entrypoint (aiogram 3, long polling). Run with:

    python -m bot.main

Shares `app.core.config.Settings` and the database with the FastAPI
backend — point both at the same `.env`. Do NOT also register a webhook
for the same TELEGRAM_BOT_TOKEN while this poller is running: Telegram
only delivers updates through one transport at a time, and running both
means updates randomly go missing.
"""

import asyncio
import logging
import sys

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.types import MenuButtonWebApp, WebAppInfo

from app.core.config import get_settings
from bot.handlers import router

logging.basicConfig(level=logging.INFO, stream=sys.stdout)
logger = logging.getLogger("upscore.bot")


async def main() -> None:
    settings = get_settings()
    if not settings.telegram_bot_token:
        raise SystemExit("TELEGRAM_BOT_TOKEN .env da o'rnatilmagan — botni ishga tushirib bo'lmaydi")

    bot = Bot(
        token=settings.telegram_bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    dp = Dispatcher()
    dp.include_router(router)

    if settings.telegram_webapp_url:
        # The blue button next to the message field opens the Mini App.
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="UPscore", web_app=WebAppInfo(url=settings.telegram_webapp_url))
        )

    await bot.delete_webhook(drop_pending_updates=False)
    logger.info("UPscore bot polling boshlandi")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
