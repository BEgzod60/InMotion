"""Makes sure a free demo test exists that every account can open.

Content, like seed_catalog, is configuration: a short, complete adaptive mock
(both sections, both stages) with the sample questions from scripts/content.py,
so a new user can try the real test flow before subscribing. Re-running is
safe: nothing is created if the published "UPscore Demo Test" already exists.

    python -m scripts.seed_demo_test
"""

import asyncio

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.catalog import Category
from app.models.test import Module, Question, Test
from scripts.content import MATH_QUESTIONS, RW_QUESTIONS

NAME = "UPscore Demo Test"

# Short on purpose: a taster, not a full 2-hour mock.
MODULES = {
    ("rw", 1, "base"): 8 * 60,
    ("rw", 2, "easy"): 8 * 60,
    ("rw", 2, "hard"): 8 * 60,
    ("math", 1, "base"): 10 * 60,
    ("math", 2, "easy"): 10 * 60,
    ("math", 2, "hard"): 10 * 60,
}


async def seed_demo_test() -> None:
    async with AsyncSessionLocal() as db:
        existing = (
            await db.execute(
                select(Test.id).where(Test.name == NAME, Test.status == "published", Test.price_type == "free")
            )
        ).first()
        if existing is not None:
            print("= demo test allaqachon bor")
            return

        sat = (await db.execute(select(Category).where(Category.slug == "sat"))).scalar_one_or_none()
        test = Test(
            name=NAME,
            status="published",
            price_type="free",
            category_id=sat.id if sat else None,
            description="Qisqa bepul demo: haqiqiy test oqimini obunasiz sinab ko'ring.",
            level="easy",
        )
        db.add(test)
        await db.flush()

        for (section, stage, difficulty), duration in MODULES.items():
            module = Module(test_id=test.id, section=section, stage=stage, difficulty=difficulty, duration_seconds=duration)
            db.add(module)
            await db.flush()
            for i, item in enumerate(RW_QUESTIONS if section == "rw" else MATH_QUESTIONS, start=1):
                db.add(
                    Question(
                        module_id=module.id, order=i, type=item.get("type", "mcq"), passage=item.get("passage"),
                        prompt=item["prompt"], options=item.get("options") or {}, answer=item["answer"],
                        domain=item.get("domain"),
                        difficulty=(item.get("difficulty") or 1) + (1 if difficulty == "hard" else 0),
                        explanation_uz=item.get("explanation_uz"),
                    )
                )
        await db.commit()
        print(f"+ demo test: {NAME}")


if __name__ == "__main__":
    asyncio.run(seed_demo_test())
