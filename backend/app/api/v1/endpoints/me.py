"""Student dashboard: statistics, "Davom eting" and course enrolment.

Every number here is derived from real attempt/answer rows — there is no
placeholder data path.
"""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession
from app.core.time import as_aware
from app.models.attempt import Answer, Attempt, ModuleSession
from app.models.catalog import Category, Course, CourseEnrollment, CourseModule, Lesson
from app.models.test import Question, Test
from app.schemas.catalog import (
    ContinueCourseOut,
    ContinueExamOut,
    ContinueOut,
    CourseCardOut,
    DashboardStatsOut,
    LessonProgressIn,
)
from app.services import catalog as catalog_service

router = APIRouter(prefix="/me", tags=["me"])


@router.get("/stats", response_model=DashboardStatsOut)
async def my_stats(user: CurrentUser, db: DbSession) -> DashboardStatsOut:
    attempts = (
        await db.execute(select(Attempt).where(Attempt.user_id == user.id))
    ).scalars().all()
    completed = [a for a in attempts if a.status == "completed"]

    scored = [
        ((a.score_rw or 0) + (a.score_math or 0), a)
        for a in completed
        if a.score_rw is not None and a.score_math is not None
    ]
    totals = [total for total, _ in scored]
    average = round(sum(totals) / len(totals)) if totals else None
    best_total, best_attempt = max(scored, key=lambda pair: pair[0]) if scored else (None, None)
    best = best_total

    best_test_name = best_category_name = None
    if best_attempt is not None:
        row = (
            await db.execute(
                select(Test.name, Category.name)
                .outerjoin(Category, Category.id == Test.category_id)
                .where(Test.id == best_attempt.test_id)
            )
        ).first()
        if row is not None:
            best_test_name, best_category_name = row

    attempt_ids = [a.id for a in attempts]
    total_seconds = 0
    questions_answered = 0
    correct = 0
    if attempt_ids:
        sessions = (
            await db.execute(
                select(ModuleSession).where(ModuleSession.attempt_id.in_(attempt_ids))
            )
        ).scalars().all()
        for s in sessions:
            end = s.submitted_at or s.started_at
            total_seconds += max(0, int((as_aware(end) - as_aware(s.started_at)).total_seconds()))

        session_ids = [s.id for s in sessions]
        if session_ids:
            rows = (
                await db.execute(
                    select(Answer.value, Question.answer)
                    .join(Question, Question.id == Answer.question_id)
                    .where(
                        Answer.module_session_id.in_(session_ids),
                        Answer.value.is_not(None),
                    )
                )
            ).all()
            questions_answered = len(rows)
            correct = sum(1 for value, expected in rows if value == expected)

    # Streak: consecutive days (ending today or yesterday) with an attempt.
    days = sorted({as_aware(a.started_at).date() for a in attempts}, reverse=True)
    streak = 0
    today = datetime.now(timezone.utc).date()
    if days and (today - days[0]).days <= 1:
        cursor = days[0]
        for day in days:
            if day == cursor:
                streak += 1
                cursor = cursor - timedelta(days=1)
            elif day < cursor:
                break

    return DashboardStatsOut(
        completed_exams=len(completed),
        average_score=average,
        best_score=best,
        best_score_test=best_test_name,
        best_score_category=best_category_name,
        total_test_seconds=total_seconds,
        questions_answered=questions_answered,
        accuracy_percent=round(correct / questions_answered * 100) if questions_answered else None,
        points=user.points,
        streak_days=streak,
    )


@router.get("/continue", response_model=ContinueOut)
async def continue_learning(user: CurrentUser, db: DbSession) -> ContinueOut:
    rows = (
        await db.execute(
            select(Attempt, Test.name)
            .join(Test, Test.id == Attempt.test_id)
            .where(Attempt.user_id == user.id, Attempt.status != "completed")
            .order_by(Attempt.started_at.desc())
        )
    ).all()

    exams: list[ContinueExamOut] = []
    for attempt, test_name in rows:
        sessions = (
            await db.execute(
                select(ModuleSession).where(ModuleSession.attempt_id == attempt.id)
            )
        ).scalars().all()
        open_session = next((s for s in sessions if s.submitted_at is None), None)
        session_ids = [s.id for s in sessions]
        answered = 0
        total = 0
        if session_ids:
            answered = (
                await db.execute(
                    select(func.count(Answer.id)).where(
                        Answer.module_session_id.in_(session_ids), Answer.value.is_not(None)
                    )
                )
            ).scalar_one()
            total = (
                await db.execute(
                    select(func.count(Question.id)).where(
                        Question.module_id.in_([s.module_id for s in sessions])
                    )
                )
            ).scalar_one()

        exams.append(
            ContinueExamOut(
                attempt_id=attempt.id,
                test_id=attempt.test_id,
                test_name=test_name,
                status=attempt.status,
                awaiting_break=open_session is None,
                started_at=attempt.started_at,
                answered=answered,
                total=total,
            )
        )

    # One entry per test: the attempt the student got furthest in, newest on
    # a tie. Older unfinished duplicates of the same test are not listed.
    best: dict[str, ContinueExamOut] = {}
    for item in exams:  # `exams` is newest-first, so `>` keeps the newest on ties
        current = best.get(item.test_id)
        if current is None or item.answered > current.answered:
            best[item.test_id] = item
    # An attempt nobody has answered a single question in has nothing to
    # "continue" — it only shows up as an empty 0% card. Starting the test
    # again resumes it anyway, so it is simply left out of this list.
    started = [e for e in best.values() if e.answered > 0]
    exams = sorted(started, key=lambda e: e.started_at, reverse=True)[:5]

    enrollments = (
        await db.execute(
            select(CourseEnrollment, Course)
            .join(Course, Course.id == CourseEnrollment.course_id)
            .where(CourseEnrollment.user_id == user.id, Course.is_published.is_(True))
            .order_by(CourseEnrollment.updated_at.desc())
            .limit(5)
        )
    ).all()

    courses: list[ContinueCourseOut] = []
    for enrollment, course in enrollments:
        lessons = (
            await db.execute(
                select(Lesson)
                .join(CourseModule, CourseModule.id == Lesson.module_id)
                .where(CourseModule.course_id == course.id)
                .order_by(CourseModule.order, Lesson.order)
            )
        ).scalars().all()
        done = set(enrollment.completed_lesson_ids or [])
        next_lesson = next((lesson for lesson in lessons if lesson.id not in done), None)
        courses.append(
            ContinueCourseOut(
                course_id=course.id,
                slug=course.slug,
                title=course.title,
                cover_image_url=course.cover_image_url,
                progress_percent=round(len(done) / len(lessons) * 100) if lessons else 0,
                next_lesson_id=next_lesson.id if next_lesson else None,
                next_lesson_title=next_lesson.title if next_lesson else None,
            )
        )

    return ContinueOut(exams=exams, courses=courses)


@router.get("/courses", response_model=list[CourseCardOut])
async def my_courses(user: CurrentUser, db: DbSession) -> list[CourseCardOut]:
    enrolled_ids = (
        await db.execute(
            select(CourseEnrollment.course_id).where(CourseEnrollment.user_id == user.id)
        )
    ).scalars().all()
    if not enrolled_ids:
        return []
    cards = await catalog_service.course_cards(db, user_id=user.id, limit=100)
    return [card for card in cards if card.id in set(enrolled_ids)]


@router.post("/courses/{course_id}/enroll", status_code=status.HTTP_201_CREATED)
async def enroll(course_id: str, user: CurrentUser, db: DbSession) -> dict:
    course = await db.get(Course, course_id)
    if course is None or not course.is_published:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kurs topilmadi")

    existing = (
        await db.execute(
            select(CourseEnrollment).where(
                CourseEnrollment.user_id == user.id, CourseEnrollment.course_id == course_id
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        return {"enrolled": True, "already": True}

    db.add(CourseEnrollment(user_id=user.id, course_id=course_id))
    await db.commit()
    return {"enrolled": True, "already": False}


@router.put("/courses/{course_id}/progress")
async def update_progress(
    course_id: str, payload: LessonProgressIn, user: CurrentUser, db: DbSession
) -> dict:
    enrollment = (
        await db.execute(
            select(CourseEnrollment).where(
                CourseEnrollment.user_id == user.id, CourseEnrollment.course_id == course_id
            )
        )
    ).scalar_one_or_none()
    if enrollment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Siz bu kursga yozilmagansiz")

    lesson = await db.get(Lesson, payload.lesson_id)
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dars topilmadi")
    module = await db.get(CourseModule, lesson.module_id)
    if module is None or module.course_id != course_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Dars bu kursga tegishli emas")

    done = list(enrollment.completed_lesson_ids or [])
    if payload.completed and payload.lesson_id not in done:
        done.append(payload.lesson_id)
    elif not payload.completed and payload.lesson_id in done:
        done.remove(payload.lesson_id)

    enrollment.completed_lesson_ids = done
    enrollment.last_lesson_id = payload.lesson_id
    await db.commit()

    total = (
        await db.execute(
            select(func.count(Lesson.id))
            .join(CourseModule, CourseModule.id == Lesson.module_id)
            .where(CourseModule.course_id == course_id)
        )
    ).scalar_one()
    return {
        "completed_lesson_ids": done,
        "progress_percent": round(len(done) / total * 100) if total else 0,
    }
