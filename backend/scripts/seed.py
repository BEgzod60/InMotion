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
from scripts.content import MATH_QUESTIONS, RW_QUESTIONS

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

        test = Test(name="InMotion Demo Mock #1", status="published", price_type="free")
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

        for (section, _stage, difficulty), module in module_rows.items():
            source = RW_QUESTIONS if section == "rw" else MATH_QUESTIONS
            for i, item in enumerate(source, start=1):
                db.add(
                    Question(
                        module_id=module.id,
                        order=i,
                        type=item.get("type", "mcq"),
                        passage=item.get("passage"),
                        prompt=item["prompt"],
                        options=item.get("options") or {},
                        answer=item["answer"],
                        domain=item.get("domain"),
                        # the "hard" second module is one notch harder
                        difficulty=(item.get("difficulty") or 1) + (1 if difficulty == "hard" else 0),
                        explanation_uz=item.get("explanation_uz"),
                    )
                )

        await db.commit()
        print(f"Seeded test_id={test.id}")
        print(f"  {len(RW_QUESTIONS)} R&W + {len(MATH_QUESTIONS)} Math savol har modulda")


if __name__ == "__main__":
    asyncio.run(seed())
