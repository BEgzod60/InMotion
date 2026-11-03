"""Public, read-only catalog: navigation, categories, languages, exams,
courses. Everything here is database-driven so an admin can add a category
or a language without a frontend deploy.
"""

from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import DbSession, OptionalUser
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
from app.schemas.catalog import (
    CategoryDetailOut,
    CategoryOut,
    CategoryWithCounts,
    CourseCardOut,
    CourseDetailOut,
    CourseModuleOut,
    DemoTestOut,
    ExamCardOut,
    ExamPartOut,
    LanguageOut,
    NavigationOut,
    PlatformStatsOut,
)
from app.services import catalog as catalog_service
from app.services.leaderboard import LeaderboardOut, build_leaderboard
from app.services.platform_stats import platform_stats

router = APIRouter(prefix="/catalog", tags=["catalog"])

# The catalog is public, but a signed-in student also gets their own course
# progress on the same payload.


@router.get("/demo-test", response_model=DemoTestOut)
async def get_demo_test(db: DbSession) -> DemoTestOut:
    """The free demo every account can open (see scripts/seed_demo_test.py)."""
    test = (
        await db.execute(
            select(Test)
            .where(Test.name.like("UPscore Demo%"), Test.status == "published", Test.price_type == "free")
            # the short seeded "UPscore Demo Test" wins over older, longer demo mocks
            .order_by(Test.name != "UPscore Demo Test", Test.created_at)
            .limit(1)
        )
    ).scalar_one_or_none()
    if test is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demo test yo'q")
    modules = (await db.execute(select(Module).where(Module.test_id == test.id))).scalars().all()
    # One path through the adaptive test: base + easy modules.
    path = [m for m in modules if m.difficulty in ("base", "easy")]
    counts = dict(
        (
            await db.execute(
                select(Question.module_id, func.count(Question.id))
                .where(Question.module_id.in_([m.id for m in path] or [""]))
                .group_by(Question.module_id)
            )
        ).all()
    )
    return DemoTestOut(
        id=test.id,
        name=test.name,
        description=test.description,
        question_count=sum(counts.get(m.id, 0) for m in path),
        minutes=round(sum(m.duration_seconds for m in path) / 60),
    )


@router.get("/navigation", response_model=NavigationOut)
async def get_navigation(db: DbSession) -> NavigationOut:
    return await catalog_service.build_navigation(db)


@router.get("/stats", response_model=PlatformStatsOut)
async def get_platform_stats(db: DbSession) -> PlatformStatsOut:
    return await platform_stats(db)


@router.get("/leaderboard", response_model=LeaderboardOut)
async def get_leaderboard(
    db: DbSession,
    user: OptionalUser,
    category: Optional[str] = Query(None, description="Direction slug; omit for all sections"),
    limit: int = Query(20, ge=1, le=100),
) -> LeaderboardOut:
    """Olympiad ranking by best completed attempt — public, with the caller's own row when signed in."""
    return await build_leaderboard(db, category, user, limit)


@router.get("/categories", response_model=list[CategoryWithCounts])
async def list_categories(
    db: DbSession,
    include_inactive: bool = Query(False),
) -> list[CategoryWithCounts]:
    stmt = select(Category).order_by(Category.order, Category.name)
    if not include_inactive:
        stmt = stmt.where(Category.is_active.is_(True))
    cats = (await db.execute(stmt)).scalars().all()

    exam_counts = dict(
        (
            await db.execute(
                select(Test.category_id, func.count(Test.id))
                .where(Test.status == "published", Test.category_id.is_not(None))
                .group_by(Test.category_id)
            )
        ).all()
    )
    course_counts = dict(
        (
            await db.execute(
                select(Course.category_id, func.count(Course.id))
                .where(Course.is_published.is_(True), Course.category_id.is_not(None))
                .group_by(Course.category_id)
            )
        ).all()
    )

    # CategoryOut, not CategoryWithCounts: validating the ORM row against a
    # model that declares `children` would lazy-load the relationship, which
    # a greenlet-less async context cannot do.
    nodes = {
        cat.id: CategoryWithCounts(
            **CategoryOut.model_validate(cat).model_dump(),
            exam_count=exam_counts.get(cat.id, 0),
            course_count=course_counts.get(cat.id, 0),
            children=[],
        )
        for cat in cats
    }

    roots: list[CategoryWithCounts] = []
    for cat in cats:
        node = nodes[cat.id]
        parent = nodes.get(cat.parent_id) if cat.parent_id else None
        if parent is not None:
            parent.children.append(node)
        else:
            roots.append(node)
    return roots


@router.get("/categories/{slug}", response_model=CategoryDetailOut)
async def get_category(slug: str, db: DbSession) -> CategoryDetailOut:
    """A direction's own page: the subjects under it (Milliy sertifikat), the
    languages attached to it (Tillar) and its published exam format (IELTS, SAT).
    """
    category = (
        await db.execute(
            select(Category).where(Category.slug == slug, Category.is_active.is_(True))
        )
    ).scalar_one_or_none()
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Yo'nalish topilmadi")

    children = (
        await db.execute(
            select(Category)
            .where(Category.parent_id == category.id, Category.is_active.is_(True))
            .order_by(Category.order, Category.name)
        )
    ).scalars().all()
    languages = (
        await db.execute(
            select(Language)
            .where(Language.category_id == category.id, Language.is_active.is_(True))
            .order_by(Language.order, Language.name)
        )
    ).scalars().all()
    parts = (
        await db.execute(
            select(ExamPart).where(ExamPart.category_id == category.id).order_by(ExamPart.order)
        )
    ).scalars().all()
    parent = await db.get(Category, category.parent_id) if category.parent_id else None

    return CategoryDetailOut(
        **CategoryOut.model_validate(category).model_dump(),
        parent_slug=parent.slug if parent else None,
        parent_name=parent.name if parent else None,
        children=[CategoryOut.model_validate(c) for c in children],
        languages=[LanguageOut.model_validate(lang) for lang in languages],
        parts=[ExamPartOut.model_validate(p) for p in parts],
    )


@router.get("/languages", response_model=list[LanguageOut])
async def list_languages(db: DbSession, include_inactive: bool = Query(False)) -> list[Language]:
    stmt = select(Language).order_by(Language.order, Language.name)
    if not include_inactive:
        stmt = stmt.where(Language.is_active.is_(True))
    return list((await db.execute(stmt)).scalars().all())


@router.get("/exams", response_model=list[ExamCardOut])
async def list_exams(
    db: DbSession,
    category: Optional[str] = Query(None, description="kategoriya slug"),
    language: Optional[str] = Query(None, description="til kodi"),
    limit: int = Query(24, le=100),
    sort: Literal["new", "popular"] = Query("new", description="popular = eng ko'p ishlangan"),
) -> list[ExamCardOut]:
    return await catalog_service.exam_cards(
        db, category_slug=category, language_code=language, limit=limit, sort=sort
    )


@router.get("/courses", response_model=list[CourseCardOut])
async def list_courses(
    db: DbSession,
    viewer: OptionalUser,
    category: Optional[str] = Query(None),
    limit: int = Query(24, le=100),
) -> list[CourseCardOut]:
    return await catalog_service.course_cards(
        db, category_slug=category, user_id=viewer.id if viewer else None, limit=limit
    )


@router.get("/courses/{slug}", response_model=CourseDetailOut)
async def get_course(slug: str, db: DbSession, viewer: OptionalUser) -> CourseDetailOut:
    course = (
        await db.execute(select(Course).where(Course.slug == slug))
    ).scalar_one_or_none()
    if course is None or not course.is_published:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kurs topilmadi")

    modules = (
        await db.execute(
            select(CourseModule)
            .where(CourseModule.course_id == course.id)
            .options(selectinload(CourseModule.lessons))
            .order_by(CourseModule.order)
        )
    ).scalars().all()

    category_name = None
    if course.category_id:
        cat = await db.get(Category, course.category_id)
        category_name = cat.name if cat else None
    language_name = None
    if course.language_id:
        lang = await db.get(Language, course.language_id)
        language_name = lang.name if lang else None

    lesson_count = sum(len(m.lessons) for m in modules)
    total_minutes = sum(lesson.duration_minutes for m in modules for lesson in m.lessons)

    completed: list[str] = []
    last_lesson_id = None
    progress = None
    if viewer:
        enrollment = (
            await db.execute(
                select(CourseEnrollment).where(
                    CourseEnrollment.user_id == viewer.id, CourseEnrollment.course_id == course.id
                )
            )
        ).scalar_one_or_none()
        if enrollment is not None:
            completed = list(enrollment.completed_lesson_ids or [])
            last_lesson_id = enrollment.last_lesson_id
            progress = round(len(completed) / lesson_count * 100) if lesson_count else 0

    return CourseDetailOut(
        id=course.id,
        slug=course.slug,
        title=course.title,
        description=course.description,
        cover_image_url=course.cover_image_url,
        level=course.level,
        price_type=course.price_type,
        category_id=course.category_id,
        category_name=category_name,
        language_name=language_name,
        lesson_count=lesson_count,
        total_minutes=total_minutes,
        is_published=course.is_published,
        progress_percent=progress,
        modules=[CourseModuleOut.model_validate(m) for m in modules],
        completed_lesson_ids=completed,
        last_lesson_id=last_lesson_id,
    )


@router.get("/lessons/{lesson_id}")
async def get_lesson(lesson_id: str, db: DbSession, viewer: OptionalUser) -> dict:
    """Lesson body. Paid lessons need an enrollment; free ones are open so a
    visitor can preview a course before signing up."""
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dars topilmadi")

    module = await db.get(CourseModule, lesson.module_id)
    course = await db.get(Course, module.course_id) if module else None
    if course is None or not course.is_published:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dars topilmadi")

    if not lesson.is_free:
        if viewer is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Tizimga kiring")
        enrolled = (
            await db.execute(
                select(CourseEnrollment.id).where(
                    CourseEnrollment.user_id == viewer.id, CourseEnrollment.course_id == course.id
                )
            )
        ).scalar_one_or_none()
        if enrolled is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Avval kursga yoziling")

    return {
        "id": lesson.id,
        "module_id": lesson.module_id,
        "course_slug": course.slug,
        "title": lesson.title,
        "content": lesson.content,
        "video_url": lesson.video_url,
        "duration_minutes": lesson.duration_minutes,
        "order": lesson.order,
        "is_free": lesson.is_free,
    }
