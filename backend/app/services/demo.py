"""Ready-made demo accounts: a student, a teacher and a study-center owner.

They exist so the product can be shown and tried without signing up. Rules:

* sign-in is one click (`POST /auth/demo-login`), no password, so the accounts
  hold **no privilege**: plain `student` role, never an admin, and they live
  inside one fictional center ("Demo Academy");
* data is created lazily and idempotently on first use;
* demo users cannot reach real people or money: user search, invitations,
  center applications, logo upload and payments all refuse them (`forbid_demo`).
"""

import random
from datetime import timedelta
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import as_aware, utcnow
from app.models.education import (
    CenterAnnouncement,
    CenterAttempt,
    CenterGroup,
    CenterMember,
    CenterTest,
    EducationCenter,
    GroupStudent,
    TestAssignment,
)
from app.models.payment import Subscription
from app.models.test import Module, Question, Test
from app.models.user import AuthIdentity, User
from app.services.accounts import get_or_create_user
from app.services.notifications import notify

PROVIDER = "demo"
ROLES = {
    "student": ("acct-demo-student", "Demo", "O'quvchi", "Guruhga tayinlangan testni ishlab ko'ring"),
    "teacher": ("acct-demo-teacher", "Demo", "O'qituvchi", "Guruh, test va natijalarni boshqaring"),
    "owner": ("acct-demo-owner", "Demo", "Markaz egasi", "Butun o'quv markaz paneli"),
}
EXTRA_STUDENTS = ["Aziza Karimova", "Jasur Rahmonov", "Madina Yusupova", "Bobur Aliyev", "Nilufar Saidova", "Sardor Toshev"]
CENTER_NAME = "Demo Academy"

QUESTIONS = [
    ("12 + 15 nechaga teng?", ["25", "27", "29", "31"], 1),
    ("8 × 7 = ?", ["54", "56", "58", "64"], 1),
    ("x + 9 = 20 bo'lsa, x = ?", ["9", "10", "11", "12"], 2),
    ("100 ning 15 foizi nechaga teng?", ["10", "12", "15", "20"], 2),
    ("Kvadratning tomoni 6 bo'lsa, yuzi?", ["12", "24", "36", "42"], 2),
    ("Eng kichik tub son qaysi?", ["0", "1", "2", "3"], 2),
    ("3x = 21 bo'lsa, x = ?", ["6", "7", "8", "9"], 1),
    ("√144 = ?", ["10", "11", "12", "14"], 2),
    ("2³ nechaga teng?", ["6", "8", "9", "16"], 1),
    ("Uchburchak burchaklari yig'indisi?", ["90°", "180°", "270°", "360°"], 1),
]


def demo_enabled() -> bool:
    from app.core.config import get_settings

    return get_settings().demo_accounts_on


async def is_demo_user(db: AsyncSession, user_id: str) -> bool:
    return (
        await db.execute(
            select(AuthIdentity.id).where(AuthIdentity.user_id == user_id, AuthIdentity.provider == PROVIDER).limit(1)
        )
    ).first() is not None


async def forbid_demo(db: AsyncSession, user: User) -> None:
    """Call at the top of anything that touches real users or money."""
    if await is_demo_user(db, user.id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Demo akkauntda bu amal mavjud emas. O'z akkauntingiz bilan kiring.")


async def _user(db: AsyncSession, key: str, first: str, last: str) -> User:
    return await get_or_create_user(db, PROVIDER, key, {"first_name": first, "last_name": last})


async def ensure_demo_data(db: AsyncSession) -> dict[str, User]:
    """Creates the three accounts and the Demo Academy around them (once)."""
    users = {role: await _user(db, key, first, last) for role, (key, first, last, _) in ROLES.items()}
    owner, teacher, student = users["owner"], users["teacher"], users["student"]

    have_center = (
        await db.execute(select(CenterMember.id).where(CenterMember.user_id == owner.id, CenterMember.role == "owner").limit(1))
    ).first()
    if have_center is None:
        await _build_center(db, owner, teacher, student)

    # The demo student always has an active plan, so paid tests and the plan badge can be shown.
    sub = await db.get(Subscription, student.id)
    horizon = utcnow() + timedelta(days=30)
    if sub is None:
        db.add(Subscription(user_id=student.id, plan_slug="premium", expires_at=horizon))
    elif as_aware(sub.expires_at) < horizon:
        sub.plan_slug, sub.expires_at = "premium", horizon
    await db.commit()
    return users


async def _build_center(db: AsyncSession, owner: User, teacher: User, student: User) -> None:
    center = EducationCenter(
        name=CENTER_NAME,
        description="InMotion Education imkoniyatlarini ko'rsatish uchun namunaviy o'quv markaz. Ma'lumotlar xayoliy.",
        status="active",
    )
    db.add(center)
    await db.flush()
    db.add(CenterMember(center_id=center.id, user_id=owner.id, role="owner"))
    db.add(CenterMember(center_id=center.id, user_id=teacher.id, role="teacher"))
    group = CenterGroup(center_id=center.id, name="Matematika B1", subject="Matematika", teacher_id=teacher.id,
                        description="Demo guruh")
    db.add(group)
    await db.flush()

    people = [student]
    for i, name in enumerate(EXTRA_STUDENTS):
        first, last = name.split(" ", 1)
        people.append(await _user(db, f"acct-demo-s{i + 1}", first, last))
    for u in people:
        db.add(CenterMember(center_id=center.id, user_id=u.id, role="student"))
        db.add(GroupStudent(center_id=center.id, group_id=group.id, user_id=u.id))

    # a published 10-question test, assigned to the group
    test = Test(name="Demo mock: Matematika", status="center", level="easy")
    db.add(test)
    await db.flush()
    module = Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=20 * 60)
    db.add(module)
    await db.flush()
    qs = []
    for order, (prompt, options, answer_index) in enumerate(QUESTIONS, start=1):
        q = Question(module_id=module.id, order=order, type="mcq", prompt=prompt,
                     options=dict(zip("ABCD", options)), answer="ABCD"[answer_index])
        db.add(q)
        qs.append(q)
    ct = CenterTest(center_id=center.id, test_id=test.id, created_by=teacher.id, title="Demo mock: Matematika",
                    description="10 savol, 20 daqiqa", subject="Matematika", duration_minutes=20, passing_score=60,
                    max_attempts=3, status="published")
    db.add(ct)
    await db.flush()
    db.add(TestAssignment(center_id=center.id, center_test_id=ct.id, target_type="group", target_id=group.id,
                          assigned_by=teacher.id))

    # finished attempts of the made-up classmates, so results and analytics are not empty
    rng = random.Random(7)
    order = [q.id for q in qs]
    for i, u in enumerate(people[1:]):
        correct = [10, 8, 7, 9, 5, 6][i % 6]
        answers = {q.id: (q.answer if n < correct else next(k for k in "ABCD" if k != q.answer)) for n, q in enumerate(qs)}
        when = utcnow() - timedelta(days=i % 5, hours=rng.randint(1, 8))
        db.add(CenterAttempt(
            center_id=center.id, center_test_id=ct.id, user_id=u.id, attempt_no=1, status="submitted",
            started_at=when - timedelta(minutes=14), deadline=when + timedelta(minutes=6), submitted_at=when,
            answers=answers, question_order=order, correct_count=correct, total_questions=10,
            percentage=correct * 10.0, duration_seconds=rng.randint(600, 1100),
        ))
    db.add(CenterAnnouncement(center_id=center.id, author_id=teacher.id, title="Xush kelibsiz!",
                              body="Bu Demo Academy: barcha imkoniyatlarni sinab ko'rishingiz mumkin.", group_ids=None))
    notify(db, student.id, "test_assigned", "Yangi test: Demo mock: Matematika",
           f"{CENTER_NAME} sizga testni tayinladi.\n\nSavollar: 10 ta\nDavomiyligi: 20 daqiqa",
           related_type="center_test", related_id=ct.id, action_url=f"/education/{center.id}",
           params={"title": "Demo mock: Matematika", "center": CENTER_NAME, "questions": 10, "minutes": 20})


async def demo_center_id(db: AsyncSession) -> Optional[str]:
    return (await db.execute(select(EducationCenter.id).where(EducationCenter.name == CENTER_NAME).limit(1))).scalar_one_or_none()
