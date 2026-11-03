from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.api.deps import AdminOnly, AdminOrEditor, DbSession
from app.models.attempt import Answer, Attempt
from app.models.audit_log import AuditLog
from app.models.test import Module, Question, Test
from app.models.user import User
from app.schemas.admin import (
    AiImproveIn,
    AiImproveOut,
    AuditLogOut,
    DashboardOut,
    ModuleAdminOut,
    ModuleCreate,
    QuestionAdminOut,
    QuestionCreate,
    QuestionUpdate,
    SettingsOut,
    SettingsUpdate,
    TestAdminOut,
    TestCreate,
    TestListItemOut,
    TestUpdate,
)
from app.services import settings_service
from app.services.ai_import.ai_client import get_ai_client, NullAIClient

router = APIRouter(prefix="/admin", tags=["admin"])

VALID_TRANSITIONS = {
    "draft": {"review"},
    "review": {"draft", "published"},
    # tech spec: "published test faqat nusxa orqali o'zgartiriladi". The one
    # thing an admin may do to a live test is take it off the student site
    # (archive) and later put it back — its content never changes.
    "published": {"archived"},
    "archived": {"published"},
}


@router.get("/dashboard", response_model=DashboardOut)
async def dashboard(user: AdminOnly, db: DbSession) -> DashboardOut:
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    users_total = (await db.execute(select(func.count(User.id)))).scalar_one()
    signups_today = (
        await db.execute(select(func.count(User.id)).where(User.created_at >= today_start))
    ).scalar_one()
    mocks_started_today = (
        await db.execute(select(func.count(Attempt.id)).where(Attempt.started_at >= today_start))
    ).scalar_one()
    mocks_completed_today = (
        await db.execute(
            select(func.count(Attempt.id)).where(
                Attempt.status == "completed", Attempt.finished_at >= today_start
            )
        )
    ).scalar_one()
    attempts_total = (await db.execute(select(func.count(Attempt.id)))).scalar_one()
    tests_published = (
        await db.execute(select(func.count(Test.id)).where(Test.status == "published"))
    ).scalar_one()
    tests_draft = (
        await db.execute(select(func.count(Test.id)).where(Test.status == "draft"))
    ).scalar_one()
    tests_review = (
        await db.execute(select(func.count(Test.id)).where(Test.status == "review"))
    ).scalar_one()

    return DashboardOut(
        users_total=users_total,
        signups_today=signups_today,
        mocks_started_today=mocks_started_today,
        mocks_completed_today=mocks_completed_today,
        attempts_total=attempts_total,
        tests_published=tests_published,
        tests_draft=tests_draft,
        tests_review=tests_review,
    )


@router.get("/tests", response_model=list[TestListItemOut])
async def list_tests(user: AdminOrEditor, db: DbSession) -> list[TestListItemOut]:
    tests = list((await db.execute(select(Test).where(Test.status != "center").order_by(Test.created_at.desc()))).scalars().all())
    if not tests:
        return []

    ids = [t.id for t in tests]
    # One query per number, grouped by test — not one query per row.
    questions = dict(
        (
            await db.execute(
                select(Module.test_id, func.count(Question.id))
                .join(Question, Question.module_id == Module.id)
                .where(Module.test_id.in_(ids))
                .group_by(Module.test_id)
            )
        ).all()
    )
    attempts = dict(
        (
            await db.execute(
                select(Attempt.test_id, func.count(Attempt.id))
                .where(Attempt.test_id.in_(ids))
                .group_by(Attempt.test_id)
            )
        ).all()
    )
    return [
        TestListItemOut(
            **TestAdminOut.model_validate(t).model_dump(),
            question_count=questions.get(t.id, 0),
            attempts_count=attempts.get(t.id, 0),
        )
        for t in tests
    ]


@router.post("/tests", response_model=TestAdminOut, status_code=status.HTTP_201_CREATED)
async def create_test(payload: TestCreate, user: AdminOrEditor, db: DbSession) -> Test:
    test = Test(**payload.model_dump(), status="draft")
    db.add(test)
    await db.commit()
    await db.refresh(test)
    await settings_service.log_action(
        db, actor_id=user.id, action="test.create", target_type="test", target_id=test.id,
        after={"name": test.name},
    )
    return test


@router.get("/tests/{test_id}", response_model=TestAdminOut)
async def get_test(test_id: str, user: AdminOrEditor, db: DbSession) -> Test:
    test = await db.get(Test, test_id)
    if test is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    return test


@router.patch("/tests/{test_id}", response_model=TestAdminOut)
async def update_test(test_id: str, payload: TestUpdate, user: AdminOrEditor, db: DbSession) -> Test:
    test = await db.get(Test, test_id)
    if test is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")

    before = {"name": test.name, "status": test.status}

    for field, value in payload.model_dump(exclude_unset=True, exclude={"status"}).items():
        setattr(test, field, value)

    if payload.status is not None and payload.status != test.status:
        if payload.status not in VALID_TRANSITIONS.get(test.status, set()):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"'{test.status}' holatidan '{payload.status}'ga o'tib bo'lmaydi",
            )
        test.status = payload.status

    await db.commit()
    await db.refresh(test)
    await settings_service.log_action(
        db, actor_id=user.id, action="test.update", target_type="test", target_id=test.id,
        before=before, after={"name": test.name, "status": test.status},
    )
    return test


@router.post(
    "/tests/{test_id}/duplicate", response_model=TestAdminOut, status_code=status.HTTP_201_CREATED
)
async def duplicate_test(test_id: str, user: AdminOrEditor, db: DbSession) -> Test:
    """A published test's content is frozen (students may be mid-attempt
    against it) — editing happens on a draft copy instead."""
    source = await db.get(Test, test_id)
    if source is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")

    result = await db.execute(select(Module).where(Module.test_id == test_id))
    source_modules = list(result.scalars().all())

    new_test = Test(
        name=f"{source.name} (nusxa)",
        price_type=source.price_type,
        status="draft",
        category_id=source.category_id,
        language_id=source.language_id,
        description=source.description,
        instructions=source.instructions,
        level=source.level,
        cover_image_url=source.cover_image_url,
    )
    db.add(new_test)
    await db.flush()

    for module in source_modules:
        new_module = Module(
            test_id=new_test.id,
            section=module.section,
            stage=module.stage,
            difficulty=module.difficulty,
            duration_seconds=module.duration_seconds,
        )
        db.add(new_module)
        await db.flush()

        q_result = await db.execute(select(Question).where(Question.module_id == module.id))
        for q in q_result.scalars().all():
            db.add(
                Question(
                    module_id=new_module.id,
                    order=q.order,
                    type=q.type,
                    passage=q.passage,
                    prompt=q.prompt,
                    options=q.options,
                    answer=q.answer,
                    images=q.images,
                    domain=q.domain,
                    difficulty=q.difficulty,
                    explanation_uz=q.explanation_uz,
                )
            )

    await db.commit()
    await db.refresh(new_test)
    await settings_service.log_action(
        db, actor_id=user.id, action="test.duplicate", target_type="test", target_id=new_test.id,
        before={"source_test_id": test_id},
    )
    return new_test


def _assert_editable(test: Test) -> None:
    if test.status in ("published", "archived"):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Nashr qilingan yoki arxivdagi testni to'g'ridan-to'g'ri o'zgartirib bo'lmaydi — /duplicate orqali nusxa oling",
        )


@router.post(
    "/tests/{test_id}/modules", response_model=ModuleAdminOut, status_code=status.HTTP_201_CREATED
)
async def create_module(
    test_id: str, payload: ModuleCreate, user: AdminOrEditor, db: DbSession
) -> Module:
    test = await db.get(Test, test_id)
    if test is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    _assert_editable(test)

    module = Module(
        test_id=test_id,
        section=payload.section,
        stage=payload.stage,
        difficulty=payload.difficulty,
        duration_seconds=payload.duration_seconds,
    )
    db.add(module)
    await db.commit()
    await db.refresh(module)
    return module


@router.get("/tests/{test_id}/modules", response_model=list[ModuleAdminOut])
async def list_modules(test_id: str, user: AdminOrEditor, db: DbSession) -> list[Module]:
    result = await db.execute(select(Module).where(Module.test_id == test_id))
    return list(result.scalars().all())


async def _question_stats(db: DbSession, question: Question) -> dict:
    result = await db.execute(select(Answer).where(Answer.question_id == question.id))
    answers = [a for a in result.scalars().all() if a.value is not None]
    if not answers:
        return {"correct_rate": None, "median_time_ms": None, "attempts_count": 0}

    correct = sum(1 for a in answers if a.value == question.answer)
    times = sorted(a.time_spent_ms for a in answers if a.time_spent_ms > 0)
    median = times[len(times) // 2] if times else None

    return {
        "correct_rate": round(correct / len(answers), 3),
        "median_time_ms": median,
        "attempts_count": len(answers),
    }


@router.post(
    "/modules/{module_id}/questions",
    response_model=QuestionAdminOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_question(
    module_id: str, payload: QuestionCreate, user: AdminOrEditor, db: DbSession
) -> Question:
    module = await db.get(Module, module_id)
    if module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul topilmadi")
    test = await db.get(Test, module.test_id)
    _assert_editable(test)  # type: ignore[arg-type]

    question = Question(module_id=module_id, **payload.model_dump())
    db.add(question)
    await db.commit()
    await db.refresh(question)
    return question


@router.get("/modules/{module_id}/questions", response_model=list[QuestionAdminOut])
async def list_questions_for_module(
    module_id: str, user: AdminOrEditor, db: DbSession
) -> list[QuestionAdminOut]:
    result = await db.execute(
        select(Question).where(Question.module_id == module_id).order_by(Question.order)
    )
    out = []
    for q in result.scalars().all():
        stats = await _question_stats(db, q)
        out.append(QuestionAdminOut(**{**QuestionAdminOut.model_validate(q).model_dump(), **stats}))
    return out


@router.patch("/questions/{question_id}", response_model=QuestionAdminOut)
async def update_question(
    question_id: str, payload: QuestionUpdate, user: AdminOrEditor, db: DbSession
) -> QuestionAdminOut:
    question = await db.get(Question, question_id)
    if question is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Savol topilmadi")
    module = await db.get(Module, question.module_id)
    test = await db.get(Test, module.test_id)  # type: ignore[union-attr]
    _assert_editable(test)  # type: ignore[arg-type]

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(question, field, value)

    await db.commit()
    await db.refresh(question)
    stats = await _question_stats(db, question)
    return QuestionAdminOut(**{**QuestionAdminOut.model_validate(question).model_dump(), **stats})


@router.delete("/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(question_id: str, user: AdminOrEditor, db: DbSession) -> None:
    question = await db.get(Question, question_id)
    if question is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Savol topilmadi")
    module = await db.get(Module, question.module_id)
    test = await db.get(Test, module.test_id)  # type: ignore[union-attr]
    _assert_editable(test)  # type: ignore[arg-type]

    await db.delete(question)
    await db.commit()


@router.post("/questions/ai-improve", response_model=AiImproveOut)
async def ai_improve_question(payload: AiImproveIn, user: AdminOrEditor) -> AiImproveOut:
    """Suggest a better version of the question in the editor form (or write a
    whole one from a topic). Nothing is saved: the editor reviews the
    suggestion in the form and decides."""
    if payload.mode not in ("improve", "draft"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Noma'lum rejim")
    if not payload.prompt.strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Avval savol matnini (yoki mavzuni) yozing")

    client = get_ai_client()
    if isinstance(client, NullAIClient):
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "AI ulanmagan: backend/.env da GEMINI_API_KEY sozlanmagan",
        )
    result = await client.improve_question(payload.model_dump(exclude={"mode"}), payload.mode)
    if not result or not result.get("prompt"):
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "AI javob bermadi, qayta urinib ko'ring")

    options = {k: str(v) for k, v in (result.get("options") or {}).items() if k in "ABCD" and v}
    return AiImproveOut(
        passage=result.get("passage") or payload.passage,
        prompt=result["prompt"],
        options=options if payload.type == "mcq" else {},
        answer=str(result.get("answer") or payload.answer),
        domain=result.get("domain") or payload.domain,
        explanation_uz=result.get("explanation_uz"),
    )


@router.get("/questions", response_model=list[QuestionAdminOut])
async def search_question_bank(
    user: AdminOrEditor,
    db: DbSession,
    section: Optional[str] = Query(None),
    domain: Optional[str] = Query(None),
    difficulty: Optional[int] = Query(None),
    type: Optional[str] = Query(None),
    q: Optional[str] = Query(None, description="prompt matnidan qidirish"),
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
) -> list[QuestionAdminOut]:
    stmt = (
        select(Question, Module, Test)
        .join(Module, Module.id == Question.module_id)
        .join(Test, Test.id == Module.test_id)
    )
    if section:
        stmt = stmt.where(Module.section == section)
    if domain:
        stmt = stmt.where(Question.domain == domain)
    if difficulty is not None:
        stmt = stmt.where(Question.difficulty == difficulty)
    if type:
        stmt = stmt.where(Question.type == type)
    if q:
        stmt = stmt.where(Question.prompt.ilike(f"%{q}%"))

    result = await db.execute(
        stmt.order_by(Test.created_at.desc(), Module.section, Module.stage, Question.order)
        .offset(offset)
        .limit(limit)
    )
    out = []
    for question, _module, test in result.all():
        stats = await _question_stats(db, question)
        out.append(
            QuestionAdminOut(
                **{
                    **QuestionAdminOut.model_validate(question).model_dump(),
                    **stats,
                    "test_id": test.id,
                    "test_name": test.name,
                }
            )
        )
    return out


@router.get("/settings", response_model=SettingsOut)
async def get_settings_values(user: AdminOnly, db: DbSession) -> SettingsOut:
    return SettingsOut(values=await settings_service.get_all(db))


@router.put("/settings", response_model=SettingsOut)
async def update_settings_values(
    payload: SettingsUpdate, user: AdminOnly, db: DbSession
) -> SettingsOut:
    values = await settings_service.set_values(db, payload.values, actor_id=user.id)
    return SettingsOut(values=values)


@router.get("/audit-log", response_model=list[AuditLogOut])
async def list_audit_log(
    user: AdminOnly,
    db: DbSession,
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
) -> list[AuditLogOut]:
    rows = (
        await db.execute(
            select(AuditLog, User.name)
            .outerjoin(User, User.id == AuditLog.actor_id)
            .order_by(AuditLog.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).all()
    return [
        AuditLogOut(**AuditLogOut.model_validate(entry).model_dump(exclude={"actor_name"}), actor_name=name)
        for entry, name in rows
    ]
