"""Fills the exam directions with their real structure:

* Milliy sertifikat -> ten subjects (each lists its topics),
* Tillar            -> the five languages students can pick,
* IELTS and SAT     -> the published exam format (full mock + sections).

These are configuration rows, like `seed_catalog`, not sample content.
Re-running is safe: existing rows are updated in place by slug / code, and
nothing is deleted. Run after `seed_catalog`:

    python -m scripts.seed_directions
"""

import asyncio

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.catalog import Category, ExamPart, Language

# slug, name, topics, icon
SUBJECTS = [
    ("ms-matematika", "Matematika", "Algebra, geometriya", "Calculator"),
    ("ms-fizika", "Fizika", "Mexanika, optika", "Atom"),
    ("ms-ingliz-tili", "Ingliz tili", "Grammar, vocabulary", "Languages"),
    ("ms-tarix", "Tarix", "O'zbekiston, jahon tarixi", "Landmark"),
    ("ms-geografiya", "Geografiya", "Fizik, iqtisodiy", "Globe"),
    ("ms-biologiya", "Biologiya", "Botanika, zoologiya", "Microscope"),
    ("ms-kimyo", "Kimyo", "Anorganik, organik", "FlaskConical"),
    ("ms-ozbek-tili", "O'zbek tili", "Grammatika, adabiyot", "PenTool"),
    ("ms-huquqshunoslik", "Huquqshunoslik", "Davlat va huquq nazariyasi, konstitutsiya", "Scale"),
    ("ms-musiqa", "Musiqa madaniyati", "Musiqa nazariyasi, o'zbek musiqa merosi", "Music"),
]

# code, name, native name, flag
LANGUAGES = [
    ("tr", "Turk tili", "Türkçe", "🇹🇷"),
    ("zh", "Xitoy tili", "中文", "🇨🇳"),
    ("ru", "Rus tili", "Русский", "🇷🇺"),
    ("ko", "Koreys tili", "한국어", "🇰🇷"),
    ("de", "Nemis tili", "Deutsch", "🇩🇪"),
]
# Languages that were seeded earlier but are not in the current list.
RETIRED_LANGUAGE_CODES = {"en", "fr"}

# Directions that stand apart in the menu and on their own page.
ACCENTS = {"olimpiada": "#F5B731"}

# category slug -> [(kind, title, summary, minutes, detail, icon)]
PARTS = {
    "ielts": [
        ("full", "Full Mock Test", "To'liq IELTS imtihoni", 165, "2 soat 45 daqiqa", "Trophy"),
        ("section", "Reading", None, 60, "40 savol", "BookText"),
        ("section", "Listening", None, 30, "40 savol", "Headphones"),
        ("section", "Writing", None, 60, "2 task", "PenLine"),
        ("section", "Speaking", None, 14, "3 part", "Mic"),
    ],
    "sat": [
        ("full", "Full Mock", "To'liq SAT imtihoni", None, None, "Trophy"),
        ("section", "Reading & Writing", None, 64, "54 savol", "BookText"),
        ("section", "Mathematics", None, 70, "44 savol", "Calculator"),
    ],
}


async def seed_directions() -> None:
    async with AsyncSessionLocal() as db:
        by_slug = {
            c.slug: c for c in (await db.execute(select(Category))).scalars().all()
        }
        for needed in ("milliy-sertifikat", "tillar", "ielts", "sat"):
            if needed not in by_slug:
                raise SystemExit(f"'{needed}' kategoriyasi yo'q — avval `python -m scripts.seed_catalog`")

        for slug, accent in ACCENTS.items():
            if slug in by_slug:
                by_slug[slug].accent = accent

        # Subjects live under Milliy sertifikat and show up in its dropdown
        # in the top bar, as well as on the category page's picker.
        parent = by_slug["milliy-sertifikat"]
        for order, (slug, name, topics, icon) in enumerate(SUBJECTS, start=1):
            subject = by_slug.get(slug)
            if subject is None:
                subject = Category(slug=slug, name=name)
                db.add(subject)
                print(f"+ fan: {name}")
            subject.name = name
            subject.description = topics
            subject.icon = icon
            subject.parent_id = parent.id
            subject.order = order * 10
            subject.show_in_nav = True

        tillar = by_slug["tillar"]
        existing = {
            lang.code: lang for lang in (await db.execute(select(Language))).scalars().all()
        }
        for order, (code, name, native, flag) in enumerate(LANGUAGES, start=1):
            lang = existing.get(code)
            if lang is None:
                lang = Language(code=code, name=name)
                db.add(lang)
                print(f"+ til: {name}")
            lang.name, lang.native_name, lang.flag = name, native, flag
            lang.category_id = tillar.id
            lang.order = order * 10
            lang.is_active = True
        for code in RETIRED_LANGUAGE_CODES:
            if code in existing and existing[code].is_active:
                existing[code].is_active = False
                print(f"~ {existing[code].name} ro'yxatdan yashirildi")

        for slug, parts in PARTS.items():
            category = by_slug[slug]
            current = {
                p.title: p
                for p in (
                    await db.execute(select(ExamPart).where(ExamPart.category_id == category.id))
                ).scalars().all()
            }
            for order, (kind, title, summary, minutes, detail, icon) in enumerate(parts, start=1):
                part = current.get(title)
                if part is None:
                    part = ExamPart(category_id=category.id, title=title)
                    db.add(part)
                    print(f"+ {category.name}: {title}")
                part.kind, part.summary, part.duration_minutes = kind, summary, minutes
                part.detail, part.icon, part.order = detail, icon, order

        await db.commit()
        print("Yo'nalishlar tayyor.")


if __name__ == "__main__":
    asyncio.run(seed_directions())
