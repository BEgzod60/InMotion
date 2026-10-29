"""Seeds the exam taxonomy the sidebar is built from.

These rows are *configuration*, not sample content: they are the categories
an admin would otherwise have to type in by hand on first run. Re-running is
safe — existing slugs are left alone. Run:

    python -m scripts.seed_catalog
"""

import asyncio

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.catalog import Category, Language
from app.models.test import Test

CATEGORIES = [
    # slug, name, icon, order, description
    ("milliy-sertifikat", "Milliy sertifikat", "ScrollText", 10,
     "Milliy sertifikat imtihonlariga tayyorgarlik."),
    ("tillar", "Tillar", "Languages", 20,
     "Chet tillari bo'yicha testlar va kurslar."),
    ("ielts", "IELTS", "BookOpen", 30,
     "IELTS Academic va General Training."),
    ("sat", "SAT", "BarChart3", 40,
     "Digital SAT adaptiv mock testlari."),
    ("olimpiada", "Olimpiadalar", "Trophy", 50,
     "Fan olimpiadalariga tayyorgarlik."),
]

LANGUAGES = [
    ("en", "Ingliz tili", "English", "🇬🇧", 10),
    ("ru", "Rus tili", "Русский", "🇷🇺", 20),
    ("de", "Nemis tili", "Deutsch", "🇩🇪", 30),
]


async def seed_catalog() -> None:
    async with AsyncSessionLocal() as db:
        by_slug: dict[str, Category] = {}
        for slug, name, icon, order, description in CATEGORIES:
            existing = (
                await db.execute(select(Category).where(Category.slug == slug))
            ).scalar_one_or_none()
            if existing is not None:
                by_slug[slug] = existing
                continue
            category = Category(
                slug=slug, name=name, icon=icon, order=order, description=description
            )
            db.add(category)
            by_slug[slug] = category
            print(f"+ kategoriya: {name}")
        await db.flush()

        languages_parent = by_slug["tillar"]
        for code, name, native, flag, order in LANGUAGES:
            existing = (
                await db.execute(select(Language).where(Language.code == code))
            ).scalar_one_or_none()
            if existing is not None:
                continue
            db.add(
                Language(
                    code=code,
                    name=name,
                    native_name=native,
                    flag=flag,
                    order=order,
                    category_id=languages_parent.id,
                )
            )
            print(f"+ til: {name}")

        # Existing SAT mocks were created before categories existed — file
        # them under SAT so they show up in the new navigation.
        orphans = (
            await db.execute(select(Test).where(Test.category_id.is_(None)))
        ).scalars().all()
        for test in orphans:
            test.category_id = by_slug["sat"].id
            print(f"~ '{test.name}' -> SAT")

        await db.commit()
        print("Katalog tayyor.")


if __name__ == "__main__":
    asyncio.run(seed_catalog())
