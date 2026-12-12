import os

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./test_inmotion.db")
os.environ.setdefault("ENVIRONMENT", "test")

# Settings reads the repo-root .env as well as backend/.env, so a developer
# with real credentials on disk would otherwise have the suite calling live
# Google/Gemini/Telegram endpoints. Environment variables win over both
# files, so blanking them here isolates the run. Tests that exercise a
# provider set what they need with monkeypatch.
for _secret in (
    "GEMINI_API_KEY",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_BOT_USERNAME",
):
    os.environ[_secret] = ""
os.environ.setdefault("FRONTEND_ORIGIN", "http://localhost:3000")

import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core.database import Base, engine
from app.main import app


@pytest_asyncio.fixture(scope="session", autouse=True)
async def _prepare_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    from app.core.database import AsyncSessionLocal
    from app.services.entitlements import seed_default_plans

    async with AsyncSessionLocal() as db:
        await seed_default_plans(db)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
