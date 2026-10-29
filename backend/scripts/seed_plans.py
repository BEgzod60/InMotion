"""Creates one TEST subscription plan so /app/premium has something to show.

The figures are placeholders copied from a reference design, not real
pricing. Replace or hide the plan in the admin panel (/admin/plans) — this
script only ever creates it if its slug is missing, and never overwrites an
admin's edits. Run:

    python -m scripts.seed_plans
"""

import asyncio

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.plan import Plan

TEST_PLAN = dict(
    slug="pro",
    name="PRO",
    price_per_day=2500,
    price_per_month=75000,
    tagline="Eng maqbul tanlov",
    features=[
        "300 ta Full Mock",
        "Javoblar tahlili",
        "30 kunlik tayyorgarlik rejasi",
        "Ustoz bilan suhbat",
        "Shaxsiy natijalar tahlili",
    ],
    cta_label="PRO bilan boshlash",
    is_recommended=True,
    is_active=True,
    order=10,
)


async def seed_plans() -> None:
    async with AsyncSessionLocal() as db:
        existing = (
            await db.execute(select(Plan).where(Plan.slug == TEST_PLAN["slug"]))
        ).scalar_one_or_none()
        if existing is not None:
            print("= PRO tarifi allaqachon bor, tegilmadi")
            return
        db.add(Plan(**TEST_PLAN))
        await db.commit()
        print("+ test tarif: PRO")


if __name__ == "__main__":
    asyncio.run(seed_plans())
