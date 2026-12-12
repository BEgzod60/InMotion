"""Parent / guardian access to a child's educational data.

Principles (see the Phase C notes in docs/):
* A person is never a guardian because they know a name, phone or student ID.
  A `GuardianLink` becomes `active` only when the student (child-code path) or
  the center that vouched for the relationship (center-invite path) confirms it.
* The student and the guardian can end the link at any time.
* A guardian sees only what a center teacher would call a progress report:
  center test results the center chose to release, the exam schedule and the
  trend. Never answers, never questions, never the child's personal InMotion
  tests, never other students.
"""

import secrets
from dataclasses import dataclass
from datetime import datetime
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import utcnow
from app.models.education import (
    CenterAttempt,
    CenterExam,
    CenterMember,
    CenterTest,
    EducationCenter,
    ExamParticipant,
    GuardianLink,
)

# No 0/O/1/I/L: the code is read from a screen and typed by hand.
_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
MAX_GUARDIANS_PER_STUDENT = 4
CODE_TTL_HOURS = 24
CENTER_INVITE_TTL_DAYS = 7
RELATIONSHIPS = ("father", "mother", "guardian", "other")
LIVE_STATUSES = ("pending", "verification_required", "active")


def new_code() -> str:
    raw = "".join(secrets.choice(_ALPHABET) for _ in range(8))
    return f"{raw[:4]}-{raw[4:]}"


def normalize_code(raw: str) -> str:
    return "".join(ch for ch in raw.upper() if ch.isalnum())


def code_hash_input(code: str) -> str:
    return normalize_code(code)


@dataclass
class Scope:
    centers: list[EducationCenter]

    @property
    def ids(self) -> list[str]:
        return [c.id for c in self.centers]


async def scope_of(db: AsyncSession, link: GuardianLink) -> Scope:
    """Active centers of the student this link may look into."""
    stmt = (
        select(EducationCenter)
        .join(CenterMember, CenterMember.center_id == EducationCenter.id)
        .where(
            CenterMember.user_id == link.student_id,
            CenterMember.role == "student",
            CenterMember.status == "active",
            EducationCenter.status == "active",
        )
        .order_by(EducationCenter.name)
    )
    if link.center_id:
        stmt = stmt.where(EducationCenter.id == link.center_id)
    return Scope(list((await db.execute(stmt)).scalars().all()))


async def results_of(db: AsyncSession, student_id: str, center_ids: list[str], limit: int = 50) -> list[dict]:
    """Finished center tests. Scores are shown only when the center released
    them (`show_results`); otherwise just the fact that the test was taken."""
    if not center_ids:
        return []
    rows = (
        await db.execute(
            select(CenterAttempt, CenterTest, EducationCenter.name)
            .join(CenterTest, CenterTest.id == CenterAttempt.center_test_id)
            .join(EducationCenter, EducationCenter.id == CenterAttempt.center_id)
            .where(
                CenterAttempt.user_id == student_id,
                CenterAttempt.center_id.in_(center_ids),
                CenterAttempt.status == "submitted",
            )
            .order_by(CenterAttempt.submitted_at.desc())
            .limit(limit)
        )
    ).all()
    out = []
    for attempt, test, center_name in rows:
        released = bool(test.show_results) and attempt.percentage is not None
        out.append(
            {
                "test_title": test.title,
                "subject": test.subject,
                "center_name": center_name,
                "submitted_at": attempt.submitted_at,
                "released": released,
                "percentage": attempt.percentage if released else None,
                "passed": (attempt.percentage >= test.passing_score) if released else None,
            }
        )
    return out


async def upcoming_exams(db: AsyncSession, student_id: str, center_ids: list[str]) -> list[dict]:
    if not center_ids:
        return []
    rows = (
        await db.execute(
            select(CenterExam, EducationCenter.name, CenterTest.duration_minutes)
            .join(ExamParticipant, ExamParticipant.exam_id == CenterExam.id)
            .join(EducationCenter, EducationCenter.id == CenterExam.center_id)
            .join(CenterTest, CenterTest.id == CenterExam.center_test_id)
            .where(
                ExamParticipant.user_id == student_id,
                CenterExam.center_id.in_(center_ids),
                CenterExam.status == "scheduled",
                CenterExam.end_at > utcnow(),
            )
            .order_by(CenterExam.start_at)
            .limit(20)
        )
    ).all()
    return [
        {"title": e.title, "center_name": name, "start_at": e.start_at, "end_at": e.end_at, "duration_minutes": minutes}
        for e, name, minutes in rows
    ]


def trend_of(results: list[dict]) -> list[dict]:
    """Average of released scores per day, oldest first (no invented numbers)."""
    by_day: dict[str, list[float]] = {}
    for r in results:
        if r["released"] and r["submitted_at"]:
            by_day.setdefault(r["submitted_at"].date().isoformat(), []).append(r["percentage"])
    return [
        {"date": day, "average": round(sum(v) / len(v), 1), "attempts": len(v)} for day, v in sorted(by_day.items())
    ]


def average_of(results: list[dict]) -> Optional[float]:
    scores = [r["percentage"] for r in results if r["released"]]
    return round(sum(scores) / len(scores), 1) if scores else None


async def live_guardian_count(db: AsyncSession, student_id: str) -> int:
    return (
        await db.execute(
            select(func.count(GuardianLink.id)).where(
                GuardianLink.student_id == student_id, GuardianLink.status.in_(LIVE_STATUSES)
            )
        )
    ).scalar_one()


def expired(at: datetime) -> bool:
    from app.core.time import as_aware

    return as_aware(at) <= utcnow()


async def live_guardian_links(db: AsyncSession, guardian_id: str) -> list[GuardianLink]:
    """Active links of this guardian."""
    return list(
        (await db.execute(select(GuardianLink).where(GuardianLink.guardian_id == guardian_id, GuardianLink.status == "active"))).scalars().all()
    )
