from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings

settings = get_settings()

is_sqlite = settings.database_url.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}

# PostgreSQL: drop dead connections (DB restart, idle timeout) instead of
# failing the next request, and recycle before a proxy closes them for us.
pool_options = {} if is_sqlite else {"pool_pre_ping": True, "pool_size": 10, "max_overflow": 10, "pool_recycle": 1800}

engine = create_async_engine(settings.database_url, echo=False, connect_args=connect_args, **pool_options)

AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
