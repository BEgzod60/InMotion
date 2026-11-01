"""Olympiad ranking: each student's best completed attempt per section.

A "section" is a top-level direction (SAT, DTM, Milliy sertifikat…); its
subjects count towards it. Rank is by total score, then by the faster time.
Names are shortened ("Bahodir A.") because the board is visible to everyone.
"""

from typing import Optional

from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import DbSession
from app.core.time import as_aware
from app.models.attempt import Attempt
from app.models.catalog import Category
from app.models.test import Test
from app.models.user import User


class LeaderboardEntry(BaseModel):
    rank: int
    name: str
    score: int
    duration_seconds: Optional[int] = None
    is_me: bool = False


class LeaderboardOut(BaseModel):
    category_slug: Optional[str] = None
    category_name: Optional[str] = None
    participants: int
    entries: list[LeaderboardEntry]
    # The signed-in student's own row, even when they are outside the top.
    me: Optional[LeaderboardEntry] = None


def public_name(name: Optional[str]) -> str:
    parts = (name or "").split()
    if not parts:
        return "Foydalanuvchi"
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[1][0].upper()}."


async def _category_ids(db: DbSession, category: Category) -> list[str]:
    """The category plus everything beneath it (subjects, sub-subjects)."""
    ids = [category.id]
    frontier = [category.id]
    while frontier:
        children = (
            await db.execute(select(Category.id).where(Category.parent_id.in_(frontier)))
        ).scalars().all()
        frontier = [c for c in children if c not in ids]
        ids.extend(frontier)
    return ids


async def build_leaderboard(
    db: DbSession,
    category_slug: Optional[str],
    me: Optional[User],
    limit: int = 20,
) -> LeaderboardOut:
    category: Optional[Category] = None
    stmt = (
        select(Attempt, User.name)
        .join(Test, Test.id == Attempt.test_id)
        .join(User, User.id == Attempt.user_id)
        .where(
            Attempt.status == "completed",
            Attempt.score_rw.is_not(None),
            Attempt.score_math.is_not(None),
        )
    )
    if category_slug:
        category = (
            await db.execute(
                select(Category).where(Category.slug == category_slug, Category.is_active.is_(True))
            )
        ).scalar_one_or_none()
        if category is None:
            return LeaderboardOut(category_slug=category_slug, participants=0, entries=[])
        stmt = stmt.where(Test.category_id.in_(await _category_ids(db, category)))

    # Best attempt per student (higher score wins, ties go to the faster run).
    best: dict[str, tuple[int, int, str]] = {}
    for attempt, name in (await db.execute(stmt)).all():
        total = (attempt.score_rw or 0) + (attempt.score_math or 0)
        seconds = (
            int((as_aware(attempt.finished_at) - as_aware(attempt.started_at)).total_seconds())
            if attempt.finished_at
            else 10**9
        )
        current = best.get(attempt.user_id)
        if current is None or (total, -seconds) > (current[0], -current[1]):
            best[attempt.user_id] = (total, seconds, name or "")

    ranked = sorted(best.items(), key=lambda item: (-item[1][0], item[1][1]))
    rows = [
        LeaderboardEntry(
            rank=i,
            name=public_name(name),
            score=score,
            duration_seconds=None if seconds >= 10**9 else seconds,
            is_me=me is not None and user_id == me.id,
        )
        for i, (user_id, (score, seconds, name)) in enumerate(ranked, start=1)
    ]

    return LeaderboardOut(
        category_slug=category.slug if category else None,
        category_name=category.name if category else None,
        participants=len(rows),
        entries=rows[:limit],
        me=next((r for r in rows if r.is_me), None),
    )
