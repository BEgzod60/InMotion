"""Admin CRUD for the database-driven taxonomy and the course catalog.

Authorisation is enforced here, not in the frontend router: every route
depends on AdminOnly / AdminOrEditor, so changing the URL in the browser
gets a 403 from FastAPI. Mutations are written to `audit_log`.
"""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.api.deps import AdminOnly, AdminOrEditor, DbSession
from app.models.attempt import Attempt
from app.models.catalog import Category, Course, CourseEnrollment, CourseModule, Language, Lesson
from app.models.test import Test
from app.models.user import User
from app.schemas.catalog import (
    AdminResultOut,
    AdminUserOut,
    AdminUserRoleUpdate,
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    CourseCardOut,
    CourseCreate,
    CourseModuleCreate,
    CourseModuleOut,
    CourseModuleUpdate,
    CourseUpdate,
    LanguageCreate,
    LanguageOut,
    LanguageUpdate,
    LessonCreate,
    LessonDetailOut,
    LessonUpdate,
)
from app.services import catalog as catalog_service
from app.services import settings_service

router = APIRouter(prefix="/admin", tags=["admin-catalog"])

ALLOWED_ROLES = {"student", "teacher", "content_editor", "admin"}


def _apply(obj, payload) -> None:
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(obj, field, value)


# ---------------------------------------------------------------- categories


@router.get("/categories", response_model=list[CategoryOut])
async def admin_list_categories(user: AdminOrEditor, db: DbSession) -> list[Category]:
    result = await db.execute(select(Category).order_by(Category.order, Category.name))
    return list(result.scalars().all())


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
async def create_category(payload: CategoryCreate, user: AdminOnly, db: DbSession) -> Category:
    category = Category(**payload.model_dump())
    db.add(category)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu slug band")
    await db.refresh(category)
    await settings_service.log_action(
        db, actor_id=user.id, action="category.create", target_type="category",
        target_id=category.id, after={"slug": category.slug, "name": category.name},
    )
    return category


@router.patch("/categories/{category_id}", response_model=CategoryOut)
async def update_category(
    category_id: str, payload: CategoryUpdate, user: AdminOnly, db: DbSession
) -> Category:
    category = await db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kategoriya topilmadi")
    if payload.parent_id == category_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Kategoriya o'ziga bo'ysuna olmaydi")

    before = {"slug": category.slug, "name": category.name, "is_active": category.is_active}
    _apply(category, payload)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu slug band")
    await db.refresh(category)
    await settings_service.log_action(
        db, actor_id=user.id, action="category.update", target_type="category",
        target_id=category.id, before=before,
        after={"slug": category.slug, "name": category.name, "is_active": category.is_active},
    )
    return category


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(category_id: str, user: AdminOnly, db: DbSession) -> None:
    """Refuses while anything still points at the category — disabling
    (`is_active=false`) is the reversible way to take one out of the menu."""
    category = await db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kategoriya topilmadi")

    for model, label in ((Test, "test"), (Course, "kurs"), (Language, "til")):
        used = (
            await db.execute(select(func.count()).select_from(model).where(model.category_id == category_id))
        ).scalar_one()
        if used:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Kategoriyada {used} ta {label} bor — avval ularni ko'chiring yoki kategoriyani o'chirib qo'ying (is_active=false)",
            )
    children = (
        await db.execute(select(func.count()).select_from(Category).where(Category.parent_id == category_id))
    ).scalar_one()
    if children:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ichki kategoriyalari bor")

    await db.delete(category)
    await db.commit()
    await settings_service.log_action(
        db, actor_id=user.id, action="category.delete", target_type="category",
        target_id=category_id, before={"slug": category.slug, "name": category.name},
    )


@router.put("/categories/order", status_code=status.HTTP_204_NO_CONTENT)
async def reorder_categories(ids: list[str], user: AdminOnly, db: DbSession) -> None:
    for position, category_id in enumerate(ids):
        category = await db.get(Category, category_id)
        if category is not None:
            category.order = position
    await db.commit()
    await settings_service.log_action(
        db, actor_id=user.id, action="category.reorder", target_type="category", after={"ids": ids}
    )


# ----------------------------------------------------------------- languages


@router.get("/languages", response_model=list[LanguageOut])
async def admin_list_languages(user: AdminOrEditor, db: DbSession) -> list[Language]:
    result = await db.execute(select(Language).order_by(Language.order, Language.name))
    return list(result.scalars().all())


@router.post("/languages", response_model=LanguageOut, status_code=status.HTTP_201_CREATED)
async def create_language(payload: LanguageCreate, user: AdminOnly, db: DbSession) -> Language:
    language = Language(**payload.model_dump())
    db.add(language)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu til kodi band")
    await db.refresh(language)
    await settings_service.log_action(
        db, actor_id=user.id, action="language.create", target_type="language",
        target_id=language.id, after={"code": language.code, "name": language.name},
    )
    return language


@router.patch("/languages/{language_id}", response_model=LanguageOut)
async def update_language(
    language_id: str, payload: LanguageUpdate, user: AdminOnly, db: DbSession
) -> Language:
    language = await db.get(Language, language_id)
    if language is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Til topilmadi")

    before = {"code": language.code, "name": language.name, "is_active": language.is_active}
    _apply(language, payload)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu til kodi band")
    await db.refresh(language)
    await settings_service.log_action(
        db, actor_id=user.id, action="language.update", target_type="language",
        target_id=language.id, before=before,
        after={"code": language.code, "name": language.name, "is_active": language.is_active},
    )
    return language


@router.delete("/languages/{language_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_language(language_id: str, user: AdminOnly, db: DbSession) -> None:
    language = await db.get(Language, language_id)
    if language is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Til topilmadi")

    for model, label in ((Test, "test"), (Course, "kurs")):
        used = (
            await db.execute(select(func.count()).select_from(model).where(model.language_id == language_id))
        ).scalar_one()
        if used:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Tilga bog'langan {used} ta {label} bor — avval ularni ajrating",
            )

    await db.delete(language)
    await db.commit()
    await settings_service.log_action(
        db, actor_id=user.id, action="language.delete", target_type="language",
        target_id=language_id, before={"code": language.code, "name": language.name},
    )


# ------------------------------------------------------------------- courses


@router.get("/courses", response_model=list[CourseCardOut])
async def admin_list_courses(user: AdminOrEditor, db: DbSession) -> list[CourseCardOut]:
    return await catalog_service.course_cards(db, limit=200, include_unpublished=True)


@router.post("/courses", response_model=CourseCardOut, status_code=status.HTTP_201_CREATED)
async def create_course(payload: CourseCreate, user: AdminOrEditor, db: DbSession) -> CourseCardOut:
    course = Course(**payload.model_dump())
    db.add(course)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu slug band")
    await db.refresh(course)
    await settings_service.log_action(
        db, actor_id=user.id, action="course.create", target_type="course",
        target_id=course.id, after={"slug": course.slug, "title": course.title},
    )
    cards = await catalog_service.course_cards(db, limit=200, include_unpublished=True)
    return next(card for card in cards if card.id == course.id)


@router.patch("/courses/{course_id}", response_model=CourseCardOut)
async def update_course(
    course_id: str, payload: CourseUpdate, user: AdminOrEditor, db: DbSession
) -> CourseCardOut:
    course = await db.get(Course, course_id)
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kurs topilmadi")

    before = {"title": course.title, "is_published": course.is_published}
    _apply(course, payload)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu slug band")
    await db.refresh(course)
    await settings_service.log_action(
        db, actor_id=user.id, action="course.update", target_type="course",
        target_id=course.id, before=before,
        after={"title": course.title, "is_published": course.is_published},
    )
    cards = await catalog_service.course_cards(db, limit=200, include_unpublished=True)
    return next(card for card in cards if card.id == course.id)


@router.get("/courses/{course_id}/modules", response_model=list[CourseModuleOut])
async def admin_list_course_modules(
    course_id: str, user: AdminOrEditor, db: DbSession
) -> list[CourseModule]:
    result = await db.execute(
        select(CourseModule)
        .where(CourseModule.course_id == course_id)
        .options(selectinload(CourseModule.lessons))
        .order_by(CourseModule.order)
    )
    return list(result.scalars().all())


@router.post(
    "/courses/{course_id}/modules", response_model=CourseModuleOut, status_code=status.HTTP_201_CREATED
)
async def create_course_module(
    course_id: str, payload: CourseModuleCreate, user: AdminOrEditor, db: DbSession
) -> CourseModuleOut:
    if await db.get(Course, course_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kurs topilmadi")
    module = CourseModule(course_id=course_id, **payload.model_dump())
    db.add(module)
    await db.commit()
    await db.refresh(module)
    return CourseModuleOut(id=module.id, title=module.title, order=module.order, lessons=[])


@router.patch("/course-modules/{module_id}", response_model=CourseModuleOut)
async def update_course_module(
    module_id: str, payload: CourseModuleUpdate, user: AdminOrEditor, db: DbSession
) -> CourseModule:
    module = await db.get(CourseModule, module_id)
    if module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul topilmadi")
    _apply(module, payload)
    await db.commit()
    result = await db.execute(
        select(CourseModule)
        .where(CourseModule.id == module_id)
        .options(selectinload(CourseModule.lessons))
    )
    return result.scalar_one()


@router.delete("/course-modules/{module_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course_module(module_id: str, user: AdminOrEditor, db: DbSession) -> None:
    module = await db.get(CourseModule, module_id)
    if module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul topilmadi")
    await db.delete(module)
    await db.commit()
    await settings_service.log_action(
        db, actor_id=user.id, action="course_module.delete", target_type="course_module",
        target_id=module_id, before={"title": module.title, "course_id": module.course_id},
    )


@router.post(
    "/course-modules/{module_id}/lessons",
    response_model=LessonDetailOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_lesson(
    module_id: str, payload: LessonCreate, user: AdminOrEditor, db: DbSession
) -> Lesson:
    if await db.get(CourseModule, module_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul topilmadi")
    lesson = Lesson(module_id=module_id, **payload.model_dump())
    db.add(lesson)
    await db.commit()
    await db.refresh(lesson)
    return lesson


@router.patch("/lessons/{lesson_id}", response_model=LessonDetailOut)
async def update_lesson(
    lesson_id: str, payload: LessonUpdate, user: AdminOrEditor, db: DbSession
) -> Lesson:
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dars topilmadi")
    _apply(lesson, payload)
    await db.commit()
    await db.refresh(lesson)
    return lesson


@router.delete("/lessons/{lesson_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lesson(lesson_id: str, user: AdminOrEditor, db: DbSession) -> None:
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dars topilmadi")
    await db.delete(lesson)
    await db.commit()
    await settings_service.log_action(
        db, actor_id=user.id, action="lesson.delete", target_type="lesson",
        target_id=lesson_id, before={"title": lesson.title, "module_id": lesson.module_id},
    )


# --------------------------------------------------------------------- users


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(
    user: AdminOnly,
    db: DbSession,
    q: Optional[str] = Query(None, description="ism yoki email bo'yicha qidirish"),
    role: Optional[str] = Query(None),
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
) -> list[AdminUserOut]:
    stmt = select(User)
    if q:
        stmt = stmt.where(User.name.ilike(f"%{q}%") | User.email.ilike(f"%{q}%"))
    if role:
        stmt = stmt.where(User.role == role)

    users = list(
        (await db.execute(stmt.order_by(User.created_at.desc()).offset(offset).limit(limit)))
        .scalars()
        .all()
    )
    if not users:
        return []

    user_ids = [u.id for u in users]
    attempts = (
        await db.execute(select(Attempt).where(Attempt.user_id.in_(user_ids)))
    ).scalars().all()

    out: list[AdminUserOut] = []
    for row in users:
        mine = [a for a in attempts if a.user_id == row.id]
        completed = [a for a in mine if a.status == "completed"]
        totals = [
            (a.score_rw or 0) + (a.score_math or 0)
            for a in completed
            if a.score_rw is not None and a.score_math is not None
        ]
        out.append(
            AdminUserOut(
                **AdminUserOut.model_validate(row).model_dump(
                    exclude={"attempts_count", "completed_count", "best_score"}
                ),
                attempts_count=len(mine),
                completed_count=len(completed),
                best_score=max(totals) if totals else None,
            )
        )
    return out


@router.patch("/users/{user_id}/role", response_model=AdminUserOut)
async def update_user_role(
    user_id: str, payload: AdminUserRoleUpdate, user: AdminOnly, db: DbSession
) -> AdminUserOut:
    if payload.role not in ALLOWED_ROLES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Noma'lum rol")

    target = await db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Foydalanuvchi topilmadi")
    if target.id == user.id and payload.role != "admin":
        raise HTTPException(status.HTTP_409_CONFLICT, "O'zingizdan admin huquqini olib bo'lmaydi")

    before = {"role": target.role}
    target.role = payload.role
    await db.commit()
    await db.refresh(target)
    await settings_service.log_action(
        db, actor_id=user.id, action="user.role_change", target_type="user",
        target_id=target.id, before=before, after={"role": target.role},
    )
    return AdminUserOut.model_validate(target)


# ------------------------------------------------------------------- results


@router.get("/results", response_model=list[AdminResultOut])
async def list_results(
    user: AdminOnly,
    db: DbSession,
    test_id: Optional[str] = Query(None),
    user_id: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
) -> list[AdminResultOut]:
    stmt = (
        select(Attempt, Test.name, User.name)
        .join(Test, Test.id == Attempt.test_id)
        .join(User, User.id == Attempt.user_id)
    )
    if test_id:
        stmt = stmt.where(Attempt.test_id == test_id)
    if user_id:
        stmt = stmt.where(Attempt.user_id == user_id)
    if status_filter:
        stmt = stmt.where(Attempt.status == status_filter)

    rows = (
        await db.execute(stmt.order_by(Attempt.started_at.desc()).offset(offset).limit(limit))
    ).all()

    return [
        AdminResultOut(
            attempt_id=attempt.id,
            user_id=attempt.user_id,
            user_name=user_name,
            test_id=attempt.test_id,
            test_name=test_name,
            status=attempt.status,
            started_at=attempt.started_at,
            finished_at=attempt.finished_at,
            score_rw=attempt.score_rw,
            score_math=attempt.score_math,
            total_score=(
                (attempt.score_rw + attempt.score_math)
                if attempt.score_rw is not None and attempt.score_math is not None
                else None
            ),
        )
        for attempt, test_name, user_name in rows
    ]


@router.get("/enrollments/{course_id}", response_model=list[AdminUserOut])
async def course_enrollments(course_id: str, user: AdminOnly, db: DbSession) -> list[AdminUserOut]:
    rows = (
        await db.execute(
            select(User)
            .join(CourseEnrollment, CourseEnrollment.user_id == User.id)
            .where(CourseEnrollment.course_id == course_id)
        )
    ).scalars().all()
    return [AdminUserOut.model_validate(row) for row in rows]
