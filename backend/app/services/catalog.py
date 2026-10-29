"""Read helpers shared by the public catalog and the student dashboard.

Exam "cards" are a view over the existing Test/Module/Question tables —
duration and question count are derived, never stored twice.
"""

from typing import Optional

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.attempt import Attempt
from app.models.catalog import (
    Category,
    Course,
    CourseEnrollment,
    CourseModule,
    ExamPart,
    Language,
    Lesson,
)
from app.models.test import Module, Question, Test
from app.schemas.catalog import CourseCardOut, ExamCardOut, NavigationOut, NavItem, part_slug

# Rows that are part of the product shell rather than the exam taxonomy.
# They sit around the database-driven categories in the sidebar.
STATIC_NAV_TOP = [
    NavItem(key="home", label="Bosh sahifa", icon="Home", kind="static", slug="app"),
]
STATIC_NAV_BOTTOM = [
    NavItem(key="tests", label="Testlar", icon="ClipboardList", kind="static", slug="tests"),
    NavItem(key="courses", label="Kurslar", icon="GraduationCap", kind="static", slug="courses"),
    NavItem(key="live", label="Jonli darslar", icon="Video", kind="static", slug="live", badge="Tez orada"),
    NavItem(key="bank", label="Savollar banki", icon="Library", kind="static", slug="bank", badge="Tez orada"),
    NavItem(key="results", label="Mening natijalarim", icon="TrendingUp", kind="static", slug="results"),
    NavItem(key="certificates", label="Sertifikatlar", icon="Award", kind="static", slug="certificates", badge="Tez orada"),
    NavItem(key="payments", label="To'lovlar", icon="CreditCard", kind="static", slug="payments", badge="Tez orada"),
    NavItem(key="settings", label="Sozlamalar", icon="Settings", kind="static", slug="settings"),
]


async def build_navigation(db: AsyncSession) -> NavigationOut:
    cats = (
        await db.execute(
            select(Category)
            .where(Category.is_active.is_(True), Category.show_in_nav.is_(True))
            .order_by(Category.order, Category.name)
        )
    ).scalars().all()

    langs = (
        await db.execute(
            select(Language).where(Language.is_active.is_(True)).order_by(Language.order, Language.name)
        )
    ).scalars().all()

    parts = (await db.execute(select(ExamPart).order_by(ExamPart.order))).scalars().all()
    parts_by_cat: dict[str, list[ExamPart]] = {}
    for part in parts:
        parts_by_cat.setdefault(part.category_id, []).append(part)

    by_parent: dict[Optional[str], list[Category]] = {}
    for cat in cats:
        by_parent.setdefault(cat.parent_id, []).append(cat)

    langs_by_cat: dict[Optional[str], list[Language]] = {}
    for lang in langs:
        langs_by_cat.setdefault(lang.category_id, []).append(lang)

    def to_item(cat: Category) -> NavItem:
        children = [to_item(child) for child in by_parent.get(cat.id, [])]
        children += [
            NavItem(
                key=f"lang:{lang.code}",
                label=f"{lang.flag + ' ' if lang.flag else ''}{lang.name}",
                icon="Languages",
                kind="language",
                slug=lang.code,
            )
            for lang in langs_by_cat.get(cat.id, [])
        ]
        # An exam's own sections (SAT: Reading & Writing, Mathematics, ...)
        # become separate entries under it.
        children += [
            NavItem(
                key=f"part:{cat.slug}:{part_slug(part.title)}",
                label=part.title,
                icon=part.icon,
                kind="part",
                slug=f"{cat.slug}/{part_slug(part.title)}",
            )
            for part in parts_by_cat.get(cat.id, [])
        ]
        return NavItem(
            key=f"cat:{cat.slug}",
            label=cat.name,
            icon=cat.icon,
            kind="category",
            slug=cat.slug,
            accent=cat.accent,
            children=children,
        )

    dynamic = [to_item(cat) for cat in by_parent.get(None, [])]
    return NavigationOut(items=[*STATIC_NAV_TOP, *dynamic, *STATIC_NAV_BOTTOM])


def _published_exam_stmt() -> Select:
    return (
        select(
            Test,
            Category.name.label("category_name"),
            Category.slug.label("category_slug"),
            Language.name.label("language_name"),
        )
        .outerjoin(Category, Category.id == Test.category_id)
        .outerjoin(Language, Language.id == Test.language_id)
        .where(Test.status == "published")
    )


async def exam_cards(
    db: AsyncSession,
    *,
    category_slug: Optional[str] = None,
    language_code: Optional[str] = None,
    limit: int = 24,
    sort: str = "new",
) -> list[ExamCardOut]:
    stmt = _published_exam_stmt()
    if category_slug:
        stmt = stmt.where(Category.slug == category_slug)
    if language_code:
        stmt = stmt.where(Language.code == language_code)

    if sort == "popular":
        # Most-taken first: every attempt counts, so the exams students
        # actually sit rise to the top; ties fall back to the newest.
        taken = (
            select(func.count(Attempt.id))
            .where(Attempt.test_id == Test.id)
            .correlate(Test)
            .scalar_subquery()
        )
        stmt = stmt.order_by(taken.desc(), Test.created_at.desc())
    else:
        stmt = stmt.order_by(Test.created_at.desc())

    rows = (await db.execute(stmt.limit(limit))).all()
    if not rows:
        return []

    test_ids = [row[0].id for row in rows]

    # Duration and question count come from the modules the exam actually
    # has. A full adaptive SAT stores both stage-2 variants (easy+hard) but a
    # student only ever sits one of them, so counting every module would
    # overstate both numbers — take one module per (section, stage).
    module_rows = (
        await db.execute(
            select(Module.test_id, Module.id, Module.section, Module.stage, Module.duration_seconds)
            .where(Module.test_id.in_(test_ids))
            .order_by(Module.section, Module.stage, Module.difficulty)
        )
    ).all()

    counts = dict(
        (
            await db.execute(
                select(Question.module_id, func.count(Question.id))
                .where(Question.module_id.in_([m.id for m in module_rows]))
                .group_by(Question.module_id)
            )
        ).all()
    )

    seconds: dict[str, int] = {}
    questions: dict[str, int] = {}
    seen: set[tuple[str, str, int]] = set()
    for m in module_rows:
        key = (m.test_id, m.section, m.stage)
        if key in seen:
            continue
        seen.add(key)
        seconds[m.test_id] = seconds.get(m.test_id, 0) + m.duration_seconds
        questions[m.test_id] = questions.get(m.test_id, 0) + counts.get(m.id, 0)

    attempts = dict(
        (
            await db.execute(
                select(Attempt.test_id, func.count(Attempt.id))
                .where(Attempt.test_id.in_(test_ids))
                .group_by(Attempt.test_id)
            )
        ).all()
    )

    return [
        ExamCardOut(
            id=test.id,
            name=test.name,
            description=test.description,
            category_id=test.category_id,
            category_name=category_name,
            category_slug=category_slug_row,
            language_id=test.language_id,
            language_name=language_name,
            level=test.level,
            price_type=test.price_type,
            cover_image_url=test.cover_image_url,
            question_count=questions.get(test.id, 0),
            duration_minutes=round(seconds.get(test.id, 0) / 60),
            attempts_count=attempts.get(test.id, 0),
        )
        for test, category_name, category_slug_row, language_name in rows
    ]


async def _course_lesson_stats(db: AsyncSession, course_ids: list[str]) -> dict[str, tuple[int, int]]:
    if not course_ids:
        return {}
    rows = (
        await db.execute(
            select(
                CourseModule.course_id,
                func.count(Lesson.id),
                func.coalesce(func.sum(Lesson.duration_minutes), 0),
            )
            .join(Lesson, Lesson.module_id == CourseModule.id)
            .where(CourseModule.course_id.in_(course_ids))
            .group_by(CourseModule.course_id)
        )
    ).all()
    return {course_id: (count, int(minutes)) for course_id, count, minutes in rows}


async def course_cards(
    db: AsyncSession,
    *,
    category_slug: Optional[str] = None,
    user_id: Optional[str] = None,
    limit: int = 24,
    include_unpublished: bool = False,
) -> list[CourseCardOut]:
    stmt = (
        select(Course, Category.name, Language.name)
        .outerjoin(Category, Category.id == Course.category_id)
        .outerjoin(Language, Language.id == Course.language_id)
    )
    if not include_unpublished:
        stmt = stmt.where(Course.is_published.is_(True))
    if category_slug:
        stmt = stmt.where(Category.slug == category_slug)

    rows = (await db.execute(stmt.order_by(Course.order, Course.created_at.desc()).limit(limit))).all()
    if not rows:
        return []

    course_ids = [row[0].id for row in rows]
    stats = await _course_lesson_stats(db, course_ids)

    progress: dict[str, int] = {}
    if user_id:
        enrollments = (
            await db.execute(
                select(CourseEnrollment).where(
                    CourseEnrollment.user_id == user_id,
                    CourseEnrollment.course_id.in_(course_ids),
                )
            )
        ).scalars().all()
        for enrollment in enrollments:
            total = stats.get(enrollment.course_id, (0, 0))[0]
            done = len(enrollment.completed_lesson_ids or [])
            progress[enrollment.course_id] = round(done / total * 100) if total else 0

    return [
        CourseCardOut(
            id=course.id,
            slug=course.slug,
            title=course.title,
            description=course.description,
            cover_image_url=course.cover_image_url,
            level=course.level,
            price_type=course.price_type,
            category_id=course.category_id,
            category_name=category_name,
            language_id=course.language_id,
            language_name=language_name,
            lesson_count=stats.get(course.id, (0, 0))[0],
            total_minutes=stats.get(course.id, (0, 0))[1],
            is_published=course.is_published,
            progress_percent=progress.get(course.id),
        )
        for course, category_name, language_name in rows
    ]
