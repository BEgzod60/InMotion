"""Copies every row from the dev SQLite database into PostgreSQL.

Usage (from backend/, venv active):

    # 1. empty target: create the schema with the real migrations
    DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/inmotion alembic upgrade head

    # 2. copy the data (source defaults to ./inmotion.db)
    python -m scripts.sqlite_to_postgres \\
        --target postgresql+asyncpg://user:pass@host:5432/inmotion

The source file is only read, never modified. The script refuses to run when
the target already holds rows (so it can never overwrite live data), copies
inside one transaction (all or nothing), and compares row counts per table
at the end.
"""

import argparse
import asyncio
import sys
from datetime import timezone

from sqlalchemy import DateTime, Integer, func, insert, select, text
from sqlalchemy.ext.asyncio import create_async_engine

import app.models  # noqa: F401 — registers every model on Base.metadata
from app.core.database import Base

BATCH = 500

# Tables an Alembic migration fills with default rows. They are expected in a
# freshly migrated target and are replaced by the SQLite copy (same transaction).
SEEDED_BY_MIGRATIONS = {"center_plans"}


def _fix_row(table, row: dict) -> dict:
    """asyncpg rejects naive datetimes for timestamptz; SQLite stores them naive (UTC)."""
    for column in table.columns:
        value = row.get(column.name)
        if value is not None and isinstance(column.type, DateTime) and column.type.timezone:
            if value.tzinfo is None:
                row[column.name] = value.replace(tzinfo=timezone.utc)
    return row


async def _counts(conn, tables) -> dict[str, int]:
    return {t.name: (await conn.execute(select(func.count()).select_from(t))).scalar_one() for t in tables}


async def main(source_url: str, target_url: str) -> int:
    if not target_url.startswith("postgresql"):
        print("Maqsad PostgreSQL bo'lishi kerak (postgresql+asyncpg://...)")
        return 2

    src = create_async_engine(source_url)
    dst = create_async_engine(target_url)
    tables = list(Base.metadata.sorted_tables)  # parents before children

    try:
        async with src.connect() as sconn, dst.begin() as dconn:
            existing = await _counts(dconn, tables)
            filled = {name: n for name, n in existing.items() if n and name not in SEEDED_BY_MIGRATIONS}
            if filled:
                print(f"Maqsad baza bo'sh emas, to'xtatildi: {filled}")
                return 1
            for table in reversed(tables):  # children first
                if table.name in SEEDED_BY_MIGRATIONS and existing[table.name]:
                    await dconn.execute(table.delete())

            for table in tables:
                result = await sconn.stream(select(table))
                copied = 0
                batch: list[dict] = []
                async for row in result.mappings():
                    batch.append(_fix_row(table, dict(row)))
                    if len(batch) >= BATCH:
                        await dconn.execute(insert(table), batch)
                        copied += len(batch)
                        batch = []
                if batch:
                    await dconn.execute(insert(table), batch)
                    copied += len(batch)
                print(f"  {table.name:<28} {copied}")

                # Integer primary keys use sequences: move them past the copied ids.
                pk = list(table.primary_key.columns)
                if len(pk) == 1 and isinstance(pk[0].type, Integer) and copied:
                    await dconn.execute(
                        text(
                            f"SELECT setval(pg_get_serial_sequence('{table.name}', '{pk[0].name}'), "
                            f"(SELECT MAX({pk[0].name}) FROM {table.name}))"
                        )
                    )

            before = await _counts(sconn, tables)
            after = await _counts(dconn, tables)
            if before != after:
                diff = {k: (before[k], after[k]) for k in before if before[k] != after[k]}
                print(f"Qatorlar soni mos kelmadi, hech narsa saqlanmadi: {diff}")
                raise RuntimeError("row count mismatch")  # rolls the transaction back
    except RuntimeError:
        return 1
    finally:
        await src.dispose()
        await dst.dispose()

    print("Tayyor: barcha jadvallar ko'chirildi va qatorlar soni mos keldi.")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", default="sqlite+aiosqlite:///./inmotion.db")
    parser.add_argument("--target", required=True)
    args = parser.parse_args()
    sys.exit(asyncio.run(main(args.source, args.target)))
