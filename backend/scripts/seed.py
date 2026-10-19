"""Seeds a small published test so the API is exercisable end-to-end
without a real question bank yet. Question *counts* here are deliberately
small (not the real 27/22-per-module spec) — just enough to smoke-test the
full attempt flow. Run:

    python -m scripts.seed
"""

import asyncio

from sqlalchemy import select

from app.core.database import AsyncSessionLocal, Base, engine
from app.models.test import Module, Question, Test
from app.models.user import AuthIdentity, User

DEV_STAFF = [
    ("admin-dev", "admin", "Admin Dev"),
    ("editor-dev", "content_editor", "Kontent Muharriri"),
]


async def seed_staff(db) -> None:
    for telegram_id, role, name in DEV_STAFF:
        result = await db.execute(
            select(AuthIdentity).where(
                AuthIdentity.provider == "telegram", AuthIdentity.provider_user_id == telegram_id
            )
        )
        if result.scalar_one_or_none() is not None:
            continue
        user = User(name=name, role=role)
        db.add(user)
        await db.flush()
        db.add(AuthIdentity(user_id=user.id, provider="telegram", provider_user_id=telegram_id))
        print(f"Seeded {role}: dev-login telegram_id={telegram_id}")
    await db.commit()


async def seed() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        await seed_staff(db)

        test = Test(name="UPscore Demo Mock #1", status="published", price_type="free")
        db.add(test)
        await db.flush()

        modules = {
            ("rw", 1, "base"): 32 * 60,
            ("rw", 2, "easy"): 32 * 60,
            ("rw", 2, "hard"): 32 * 60,
            ("math", 1, "base"): 35 * 60,
            ("math", 2, "easy"): 35 * 60,
            ("math", 2, "hard"): 35 * 60,
        }

        module_rows: dict[tuple[str, int, str], Module] = {}
        for (section, stage, difficulty), duration in modules.items():
            module = Module(
                test_id=test.id,
                section=section,
                stage=stage,
                difficulty=difficulty,
                duration_seconds=duration,
            )
            db.add(module)
            module_rows[(section, stage, difficulty)] = module
        await db.flush()

        for key, module in module_rows.items():
            section = key[0]
            for i in range(1, 4):  # 3 demo questions per module
                if section == "rw":
                    db.add(
                        Question(
                            module_id=module.id,
                            order=i,
                            type="mcq",
                            passage=f"Demo passage {i} for {key}.",
                            prompt=f"Savol {i}: matnga asosan to'g'ri javobni tanlang.",
                            options={"A": "Variant A", "B": "Variant B", "C": "Variant C", "D": "Variant D"},
                            answer="B",
                            domain="information_and_ideas",
                            difficulty=2,
                            explanation_uz="Demo tushuntirish: B variant matndagi asosiy fikrga mos keladi.",
                        )
                    )
                else:
                    db.add(
                        Question(
                            module_id=module.id,
                            order=i,
                            type="mcq" if i < 3 else "spr",
                            prompt=f"Savol {i}: hisoblang.",
                            options=(
                                {"A": "2", "B": "4", "C": "6", "D": "8"} if i < 3 else {}
                            ),
                            answer="B" if i < 3 else "4",
                            domain="algebra",
                            difficulty=2,
                            explanation_uz="Demo tushuntirish: tenglamani soddalashtiring.",
                        )
                    )

        await db.commit()
        print(f"Seeded test_id={test.id}")


if __name__ == "__main__":
    asyncio.run(seed())
