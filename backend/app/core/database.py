from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.core.config import get_settings

settings = get_settings()

is_sqlite = settings.database_url.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}

# PostgreSQL: drop dead connections (DB restart, idle timeout) instead of
# failing the next request, and recycle before a proxy closes them for us.
pool_options = {} if is_sqlite else {"pool_pre_ping": True, "pool_size": 10, "max_overflow": 10, "pool_recycle": 1800}

# The test suite runs every test on its own event loop; pooled asyncpg
# connections cannot cross loops, so tests on PostgreSQL open one per use.
if settings.environment == "test" and not is_sqlite:
    pool_options = {"poolclass": NullPool}

engine = create_async_engine(settings.database_url, echo=False, connect_args=connect_args, **pool_options)

AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
