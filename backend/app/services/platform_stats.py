"""Public headline numbers for the landing page, all counted from the
database — nothing here is a hard-coded marketing figure."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.attempt import Attempt
from app.models.catalog import Course, CourseModule, Lesson
from app.models.review import Review
from app.models.test import Module, Question, Test
from app.models.user import Session, User
from app.schemas.catalog import PlatformStatsOut

# A student counts as "active" if their session was seen in this window.
ACTIVE_WINDOW_DAYS = 30


async def platform_stats(db: AsyncSession) -> PlatformStatsOut:
    since = datetime.now(timezone.utc) - timedelta(days=ACTIVE_WINDOW_DAYS)

    active_students = await db.scalar(
        select(func.count(distinct(Session.user_id)))
        .join(User, User.id == Session.user_id)
        .where(User.role == "student", Session.last_active_at >= since)
    )
    published_tests = await db.scalar(
        select(func.count(Test.id)).where(Test.status == "published")
    )
    questions = await db.scalar(
        select(func.count(Question.id))
        .join(Module, Module.id == Question.module_id)
        .join(Test, Test.id == Module.test_id)
        .where(Test.status == "published")
    )
    completed_attempts = await db.scalar(
        select(func.count(Attempt.id)).where(Attempt.status == "completed")
    )

    published_courses = await db.scalar(
        select(func.count(Course.id)).where(Course.is_published.is_(True))
    )
    # "Mavzular" are the lessons of published courses.
    lessons = await db.scalar(
        select(func.count(Lesson.id))
        .join(CourseModule, CourseModule.id == Lesson.module_id)
        .join(Course, Course.id == CourseModule.course_id)
        .where(Course.is_published.is_(True))
    )

    review_total = await db.scalar(
        select(func.count(Review.id)).where(Review.is_published.is_(True))
    )
    review_happy = await db.scalar(
        select(func.count(Review.id)).where(
            Review.is_published.is_(True), Review.rating >= 4
        )
    )
    # No reviews yet means "unknown", not 0% — the frontend shows a dash.
    satisfaction = round(100 * (review_happy or 0) / review_total) if review_total else None

    return PlatformStatsOut(
        active_students=active_students or 0,
        tests=published_tests or 0,
        questions=questions or 0,
        completed_attempts=completed_attempts or 0,
        courses=published_courses or 0,
        lessons=lessons or 0,
        satisfaction_percent=satisfaction,
    )
