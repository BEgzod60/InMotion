from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.time import as_aware
from app.models.attempt import Answer, Attempt, ModuleSession
from app.models.test import Module, Question, Test
from app.schemas.attempt import (
    AnswerIn,
    AnswerOut,
    AttemptOut,
    CurrentModuleOut,
    ModuleSessionOut,
    ResultOut,
    SubmitModuleOut,
)
from app.schemas.test import QuestionOut
from app.services import settings_service
from app.services.points import award_points
from app.services.scoring import section_score

router = APIRouter(tags=["attempts"])
settings = get_settings()

# Fixed section order, matching tech spec "Test oqimi": R&W module 1 -> R&W
# module 2 -> (break, handled client-side + /start-next-module) -> Math
# module 1 -> Math module 2 -> submit.
SECTION_ORDER = ["rw", "math"]


async def _get_module(db: DbSession, test_id: str, section: str, stage: int, difficulty: Optional[str] = None):
    stmt = select(Module).where(
        Module.test_id == test_id, Module.section == section, Module.stage == stage
    )
    if difficulty:
        stmt = stmt.where(Module.difficulty == difficulty)
    result = await db.execute(stmt)
    return result.scalars().first()


async def _questions_for(db: DbSession, module_id: str) -> list[Question]:
    result = await db.execute(
        select(Question).where(Question.module_id == module_id).order_by(Question.order)
    )
    return list(result.scalars().all())


async def _start_module_session(db: DbSession, attempt: Attempt, module: Module) -> ModuleSession:
    deadline = datetime.now(timezone.utc) + timedelta(seconds=module.duration_seconds)
    session = ModuleSession(attempt_id=attempt.id, module_id=module.id, deadline=deadline)
    db.add(session)
    attempt.current_module_id = module.id
    await db.commit()
    await db.refresh(session)
    return session


async def _current_session(db: DbSession, attempt_id: str) -> Optional[ModuleSession]:
    result = await db.execute(
        select(ModuleSession)
        .where(ModuleSession.attempt_id == attempt_id, ModuleSession.submitted_at.is_(None))
        .order_by(ModuleSession.started_at.desc())
    )
    return result.scalars().first()


@router.post("/tests/{test_id}/attempts", response_model=CurrentModuleOut, status_code=status.HTTP_201_CREATED)
async def start_attempt(test_id: str, user: CurrentUser, db: DbSession) -> CurrentModuleOut:
    test = await db.get(Test, test_id)
    if test is None or test.status != "published":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")

    first_module = await _get_module(db, test_id, "rw", 1)
    if first_module is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Testda modullar yo'q")

    attempt = Attempt(user_id=user.id, test_id=test_id)
    db.add(attempt)
    await db.flush()

    session = await _start_module_session(db, attempt, first_module)
    return await _build_current_module(db, attempt, session, first_module)


async def _build_current_module(
    db: DbSession, attempt: Attempt, session: ModuleSession, module: Module
) -> CurrentModuleOut:
    questions = await _questions_for(db, module.id)
    result = await db.execute(select(Answer).where(Answer.module_session_id == session.id))
    answers = list(result.scalars().all())

    return CurrentModuleOut(
        attempt=AttemptOut.model_validate(attempt),
        module_session=ModuleSessionOut.model_validate(session),
        section=module.section,
        stage=module.stage,
        questions=[QuestionOut.model_validate(q) for q in questions],
        answers=[AnswerOut.model_validate(a) for a in answers],
    )


@router.get("/attempts/{attempt_id}/current", response_model=CurrentModuleOut)
async def get_current_module(attempt_id: str, user: CurrentUser, db: DbSession) -> CurrentModuleOut:
    attempt = await db.get(Attempt, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")

    session = await _current_session(db, attempt_id)
    if session is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Faol modul yo'q — test tugagan yoki tanaffusda")

    module = await db.get(Module, session.module_id)
    return await _build_current_module(db, attempt, session, module)  # type: ignore[arg-type]


@router.put("/module-sessions/{session_id}/answers", response_model=AnswerOut)
async def save_answer(session_id: str, payload: AnswerIn, user: CurrentUser, db: DbSession) -> Answer:
    session = await db.get(ModuleSession, session_id)
    if session is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul sessiyasi topilmadi")
    attempt = await db.get(Attempt, session.attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul sessiyasi topilmadi")
    if session.submitted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Modul allaqachon topshirilgan")
    if datetime.now(timezone.utc) > as_aware(session.deadline):
        raise HTTPException(status.HTTP_409_CONFLICT, "Vaqt tugagan")

    result = await db.execute(
        select(Answer).where(
            Answer.module_session_id == session_id, Answer.question_id == payload.question_id
        )
    )
    answer = result.scalar_one_or_none()
    is_new = answer is None
    if is_new:
        # `default=` on the column only applies at INSERT flush time, so set
        # these explicitly — we mutate the in-memory object before flushing.
        answer = Answer(
            module_session_id=session_id,
            question_id=payload.question_id,
            time_spent_ms=0,
            visits=0,
            answer_changes=0,
            eliminated_options=[],
            highlights=[],
        )
        db.add(answer)

    if payload.value is not None and payload.value != answer.value:
        if answer.value is not None:
            answer.answer_changes += 1
        if answer.first_answered_ms is None:
            answer.first_answered_ms = answer.time_spent_ms
        answer.value = payload.value
    if payload.marked is not None:
        answer.marked = payload.marked
    if payload.eliminated_options is not None:
        answer.eliminated_options = payload.eliminated_options
    if payload.highlights is not None:
        answer.highlights = payload.highlights

    answer.time_spent_ms += max(0, payload.time_spent_delta_ms)
    if is_new:
        answer.visits = 1
    else:
        answer.visits += 1 if payload.time_spent_delta_ms == 0 else 0

    await db.commit()
    await db.refresh(answer)
    return answer


@router.post("/module-sessions/{session_id}/submit", response_model=SubmitModuleOut)
async def submit_module(session_id: str, user: CurrentUser, db: DbSession) -> SubmitModuleOut:
    session = await db.get(ModuleSession, session_id)
    if session is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul sessiyasi topilmadi")
    attempt = await db.get(Attempt, session.attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul sessiyasi topilmadi")
    if session.submitted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Modul allaqachon topshirilgan")

    module = await db.get(Module, session.module_id)
    questions = await _questions_for(db, module.id)  # type: ignore[arg-type]
    result = await db.execute(select(Answer).where(Answer.module_session_id == session_id))
    answers = {a.question_id: a for a in result.scalars().all()}

    correct_count = sum(
        1 for q in questions if (a := answers.get(q.id)) is not None and a.value == q.answer
    )

    session.submitted_at = datetime.now(timezone.utc)

    answered_ratio = len(answers) / len(questions) if questions else 0
    time_used_ratio = 1 - max(
        0, (as_aware(session.deadline) - datetime.now(timezone.utc)).total_seconds()
    ) / module.duration_seconds  # type: ignore[union-attr]
    points_eligible = time_used_ratio >= 0.4 or answered_ratio >= 0.5
    if points_eligible:
        await award_points(db, user_id=user.id, delta=20, reason="module_complete", ref_id=session.id)

    awaiting_break = False
    next_section: Optional[str] = None
    attempt_status = attempt.status

    if module.stage == 1:  # type: ignore[union-attr]
        passed = await _passes_threshold(db, module.section, correct_count)  # type: ignore[union-attr]
        difficulty = "hard" if passed else "easy"
        next_module = await _get_module(db, attempt.test_id, module.section, 2, difficulty)  # type: ignore[union-attr]
        if next_module:
            await _start_module_session(db, attempt, next_module)
    elif module.section == "rw":  # type: ignore[union-attr]
        awaiting_break = True
        next_section = "math"
        attempt.current_module_id = None
    else:  # math stage 2 -> attempt complete
        await _finalize_attempt(db, attempt)
        attempt_status = attempt.status

    await db.commit()
    await db.refresh(session)

    return SubmitModuleOut(
        module_session=ModuleSessionOut.model_validate(session),
        correct_count=correct_count,
        total_questions=len(questions),
        attempt_status=attempt_status,
        awaiting_break=awaiting_break,
        next_section=next_section,
    )


async def _passes_threshold(db: DbSession, section: str, correct_count: int) -> bool:
    key = "rw_hard_threshold" if section == "rw" else "math_hard_threshold"
    threshold = await settings_service.get_value(db, key)
    return correct_count >= threshold


@router.post("/attempts/{attempt_id}/start-next-module", response_model=CurrentModuleOut)
async def start_next_module(attempt_id: str, user: CurrentUser, db: DbSession) -> CurrentModuleOut:
    """Called after the 10-minute break screen (spec: Math does not
    auto-start — the student presses 'Darhol davom etish' or the break
    timer runs out, and the client calls this explicitly)."""
    attempt = await db.get(Attempt, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")
    if attempt.current_module_id is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Joriy modul allaqachon boshlangan")

    math_stage1 = await _get_module(db, attempt.test_id, "math", 1)
    if math_stage1 is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Math moduli topilmadi")

    session = await _start_module_session(db, attempt, math_stage1)
    return await _build_current_module(db, attempt, session, math_stage1)


async def _finalize_attempt(db: DbSession, attempt: Attempt) -> None:
    rw_stage2 = await _correct_count_for_latest(db, attempt.id, "rw")
    math_stage2 = await _correct_count_for_latest(db, attempt.id, "math")

    if rw_stage2:
        attempt.score_rw = section_score(rw_stage2[0], rw_stage2[1], rw_stage2[2])
    if math_stage2:
        attempt.score_math = section_score(math_stage2[0], math_stage2[1], math_stage2[2])

    attempt.status = "completed"
    attempt.finished_at = datetime.now(timezone.utc)
    attempt.current_module_id = None

    await award_points(db, user_id=attempt.user_id, delta=100, reason="mock_complete", ref_id=attempt.test_id)


async def _correct_count_for_latest(
    db: DbSession, attempt_id: str, section: str
) -> Optional[tuple[str, int, int]]:
    """Returns (difficulty, correct_count, total) for a section's stage-2
    module, by summing stage-1 + stage-2 correct answers (both modules
    contribute to the section score)."""
    result = await db.execute(
        select(ModuleSession, Module)
        .join(Module, Module.id == ModuleSession.module_id)
        .where(ModuleSession.attempt_id == attempt_id, Module.section == section)
    )
    rows = result.all()
    if not rows:
        return None

    total_correct = 0
    total_questions = 0
    difficulty = "base"
    for session, module in rows:
        questions = await _questions_for(db, module.id)
        answers_result = await db.execute(select(Answer).where(Answer.module_session_id == session.id))
        answers = {a.question_id: a for a in answers_result.scalars().all()}
        total_correct += sum(1 for q in questions if (a := answers.get(q.id)) and a.value == q.answer)
        total_questions += len(questions)
        if module.stage == 2:
            difficulty = module.difficulty

    return difficulty, total_correct, total_questions


@router.get("/attempts/{attempt_id}/result", response_model=ResultOut)
async def get_result(attempt_id: str, user: CurrentUser, db: DbSession) -> ResultOut:
    attempt = await db.get(Attempt, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")
    if attempt.status != "completed":
        raise HTTPException(status.HTTP_409_CONFLICT, "Test hali yakunlanmagan")

    result = await db.execute(
        select(ModuleSession).where(ModuleSession.attempt_id == attempt_id)
    )
    sessions = result.scalars().all()
    per_question: list[dict] = []
    for session in sessions:
        answers_result = await db.execute(select(Answer).where(Answer.module_session_id == session.id))
        for a in answers_result.scalars().all():
            question = await db.get(Question, a.question_id)
            per_question.append(
                {
                    "question_id": a.question_id,
                    "correct": question is not None and a.value == question.answer,
                    "time_spent_ms": a.time_spent_ms,
                    "explanation_uz": question.explanation_uz if question else None,
                }
            )

    total = None
    if attempt.score_rw is not None and attempt.score_math is not None:
        total = attempt.score_rw + attempt.score_math

    return ResultOut(
        attempt=AttemptOut.model_validate(attempt),
        total_score=total,
        per_question=per_question,
    )
