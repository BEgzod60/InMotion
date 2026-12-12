"""Creates a few DEMO students with reviews, for local development only.

The users are fake: their e-mails end in `@demo.inmotion.invalid`, which is
how `--remove` finds them again. They have no sessions, so they never count
as active students in the landing-page statistics. Never run this against
production. Re-running is safe — existing demo users are left alone.

    python -m scripts.seed_demo_reviews           # add
    python -m scripts.seed_demo_reviews --remove  # delete them again
"""

import asyncio
import sys

from sqlalchemy import delete, select

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.models.review import Review
from app.models.user import User

DEMO_DOMAIN = "@demo.inmotion.invalid"

# email local part, name, exam label, rating, text
DEMOS = [
    ("madina", "Madina Karimova", "SAT Digital", 5,
     "Haqiqiy imtihondagi kabi taymer va kalkulyator bor ekan. 2 oyda ballim 1180 dan 1420 gacha oshdi!"),
    ("jasur", "Jasur Rahmonov", "IELTS", 5,
     "Har bir testdan keyin qaysi mavzuda zaifligimni aniq ko'rsatadi. Writing'dan 6.0 dan 7.0 ga chiqdim."),
    ("sevinch", "Sevinch Abdullayeva", "Matematika", 4,
     "Tushuntirishlar juda tushunarli, savollar xilma-xil. Ko'proq video darslar bo'lsa, a'lo bo'lardi."),
]


async def seed() -> None:
    async with AsyncSessionLocal() as db:
        for local, name, exam, rating, text in DEMOS:
            email = f"{local}{DEMO_DOMAIN}"
            user = (
                await db.execute(select(User).where(User.email == email))
            ).scalar_one_or_none()
            if user is not None:
                continue
            user = User(name=name, email=email, role="student")
            db.add(user)
            await db.flush()
            db.add(Review(user_id=user.id, rating=rating, text=text, exam_label=exam))
            print(f"+ demo foydalanuvchi: {name}")
        await db.commit()


async def remove() -> None:
    async with AsyncSessionLocal() as db:
        ids = (
            await db.execute(select(User.id).where(User.email.like(f"%{DEMO_DOMAIN}")))
        ).scalars().all()
        if ids:
            await db.execute(delete(Review).where(Review.user_id.in_(ids)))
            await db.execute(delete(User).where(User.id.in_(ids)))
            await db.commit()
        print(f"- {len(ids)} ta demo foydalanuvchi o'chirildi")


if __name__ == "__main__":
    if get_settings().environment == "prod":
        sys.exit("Demo ma'lumotlar productionda yaratilmaydi.")
    asyncio.run(remove() if "--remove" in sys.argv else seed())
