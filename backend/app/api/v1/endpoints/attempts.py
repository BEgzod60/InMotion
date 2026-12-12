from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.time import as_aware
from app.models.attempt import Answer, Attempt, ModuleSession
from app.models.test import Module, Question, Test
from app.schemas.attempt import (
    AnswerIn,
    AnswerOut,
    AttemptListItem,
    AttemptOut,
    CurrentModuleOut,
    ModuleSessionOut,
    PacingHintOut,
    ResultOut,
    ResultQuestionOut,
    ServerTimeOut,
    SubmitModuleOut,
)
from app.schemas.test import QuestionOut
from app.services import payments as payment_service
from app.services import settings_service
from app.services.exam_tools import calculator_mode
from app.services.points import award_points
from app.services.scoring import section_score

router = APIRouter(tags=["attempts"])
settings = get_settings()

# Fixed section order, matching tech spec "Test oqimi": R&W module 1 -> R&W
# module 2 -> (break, handled client-side + /start-next-module) -> Math
# module 1 -> Math module 2 -> submit.
SECTION_ORDER = ["rw", "math"]

# Section-level pacing norms used until a question has enough samples for a
# real median (tech spec: "R&W ≈ 71 s, Math ≈ 95 s").
SECTION_NORM_MS = {"rw": 71_000, "math": 95_000}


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
async def start_attempt(
    test_id: str, response: Response, user: CurrentUser, db: DbSession
) -> CurrentModuleOut:
    test = await db.get(Test, test_id)
    if test is None or test.status != "published":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")

    # Paid tests need an active subscription (staff may open them to review).
    if (
        test.price_type == "paid"
        and user.role not in ("admin", "content_editor")
        and await payment_service.active_subscription(db, user.id) is None
    ):
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "Pullik test: obuna bo'ling")

    first_module = await _get_module(db, test_id, "rw", 1)
    if first_module is None:
        first_module = (
            await db.execute(
                select(Module).where(Module.test_id == test_id).order_by(Module.stage)
            )
        ).scalars().first()
    if first_module is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ushbu testda hali savollar yoki modullar mavjud emas")

    # Pressing "start" again on a test that is still running must resume it,
    # not pile up an empty second attempt next to the first. Only a session
    # whose timer is still running qualifies; an abandoned, expired one does
    # not block a fresh start.
    running = (
        await db.execute(
            select(Attempt, ModuleSession)
            .join(ModuleSession, ModuleSession.attempt_id == Attempt.id)
            .where(
                Attempt.user_id == user.id,
                Attempt.test_id == test_id,
                Attempt.status != "completed",
                ModuleSession.submitted_at.is_(None),
            )
            .order_by(Attempt.started_at.desc())
        )
    ).all()
    now = datetime.now(timezone.utc)
    for existing, open_session in running:
        if as_aware(open_session.deadline) > now:
            module = await db.get(Module, open_session.module_id)
            response.status_code = status.HTTP_200_OK
            return await _build_current_module(db, existing, open_session, module)  # type: ignore[arg-type]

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
        calculator=calculator_mode(module),
        questions=[QuestionOut.model_validate(q) for q in questions],
        answers=[AnswerOut.model_validate(a) for a in answers],
        server_now=datetime.now(timezone.utc),
    )


@router.get("/time", response_model=ServerTimeOut, tags=["attempts"])
async def server_time() -> ServerTimeOut:
    """Timer re-sync source — the client recomputes `deadline - server_now`
    every 30s so a changed device clock can't buy extra time."""
    return ServerTimeOut(server_now=datetime.now(timezone.utc))


@router.get("/attempts", response_model=list[AttemptListItem])
async def list_my_attempts(user: CurrentUser, db: DbSession) -> list[AttemptListItem]:
    result = await db.execute(
        select(Attempt, Test)
        .join(Test, Test.id == Attempt.test_id)
        .where(Attempt.user_id == user.id)
        .order_by(Attempt.started_at.desc())
    )

    items = []
    for attempt, test in result.all():
        awaiting_break = False
        if attempt.status != "completed" and attempt.current_module_id is None:
            awaiting_break = True
        items.append(
            AttemptListItem(
                **AttemptOut.model_validate(attempt).model_dump(),
                test_name=test.name,
                awaiting_break=awaiting_break,
            )
        )
    return items


@router.get("/attempts/{attempt_id}/current", response_model=CurrentModuleOut)
async def get_current_module(attempt_id: str, user: CurrentUser, db: DbSession) -> CurrentModuleOut:
    attempt = await db.get(Attempt, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")

    if attempt.status == "completed":
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinish allaqachon yakunlangan")

    session = await _current_session(db, attempt_id)
    if session is None:
        all_modules = (
            await db.execute(select(Module).where(Module.test_id == attempt.test_id))
        ).scalars().all()
        if not all_modules:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Testda savollar yoki modullar mavjud emas")

        done_module_ids = set(
            (await db.execute(select(ModuleSession.module_id).where(ModuleSession.attempt_id == attempt_id))).scalars().all()
        )
        has_remaining = any(m.id not in done_module_ids for m in all_modules)
        if not has_remaining:
            await _finalize_attempt(db, attempt)
            await db.commit()
            raise HTTPException(status.HTTP_409_CONFLICT, "Urinish yakunlangan")

        raise HTTPException(status.HTTP_409_CONFLICT, "Faol modul yo'q — test tugagan yoki tanaffusda")

    module = await db.get(Module, session.module_id)
    return await _build_current_module(db, attempt, session, module)  # type: ignore[arg-type]


async def _get_or_create_answer(db: DbSession, session_id: str, question_id: str):
    """Returns (answer, is_new). Autosave sends a write per interaction, so two
    writes for the same question can arrive at once; the unique constraint on
    (module_session_id, question_id) turns the loser into an IntegrityError,
    which we recover from by re-reading the row the winner inserted.
    """

    async def fetch():
        result = await db.execute(
            select(Answer).where(
                Answer.module_session_id == session_id, Answer.question_id == question_id
            )
        )
        return result.scalar_one_or_none()

    existing = await fetch()
    if existing is not None:
        return existing, False

    # `default=` on a column only applies at INSERT time, and we mutate the
    # object before flushing — so seed the counters explicitly.
    answer = Answer(
        module_session_id=session_id,
        question_id=question_id,
        time_spent_ms=0,
        visits=0,
        answer_changes=0,
        eliminated_options=[],
        highlights=[],
    )
    db.add(answer)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raced = await fetch()
        if raced is None:  # not the constraint we expected — let it surface
            raise
        return raced, False
    return answer, True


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

    answer, is_new = await _get_or_create_answer(db, session_id, payload.question_id)

    # Which fields the client actually sent — an explicitly null `value` means
    # "clear my selection", which is different from "field omitted".
    sent = payload.model_fields_set

    if "value" in sent and payload.value != answer.value:
        if answer.value is not None:
            answer.answer_changes += 1
        if payload.value is not None and answer.first_answered_ms is None:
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
        else:
            # Single-stage module: check if test has a subsequent section (e.g. math stage 1)
            next_sec = await _get_module(db, attempt.test_id, "math", 1, "all") if module.section == "rw" else None
            if next_sec:
                awaiting_break = True
                next_section = "math"
                attempt.current_module_id = None
            else:
                await _finalize_attempt(db, attempt)
                attempt_status = attempt.status
    elif module.section == "rw":  # type: ignore[union-attr]
        next_sec = await _get_module(db, attempt.test_id, "math", 1, "all")
        if next_sec:
            awaiting_break = True
            next_section = "math"
            attempt.current_module_id = None
        else:
            await _finalize_attempt(db, attempt)
            attempt_status = attempt.status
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
    attempt = await db.get(Attempt, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")
    if attempt.status == "completed":
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinish allaqachon yakunlangan")

    current_sess = await _current_session(db, attempt_id)
    if current_sess is not None:
        module = await db.get(Module, current_sess.module_id)
        return await _build_current_module(db, attempt, current_sess, module)  # type: ignore[arg-type]

    all_modules = (
        await db.execute(
            select(Module)
            .where(Module.test_id == attempt.test_id)
            .order_by(Module.section.desc(), Module.stage)
        )
    ).scalars().all()

    if not all_modules:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Testda savollar yoki modullar mavjud emas")

    done_module_ids = set(
        (await db.execute(
            select(ModuleSession.module_id).where(ModuleSession.attempt_id == attempt_id)
        )).scalars().all()
    )

    next_module = next((m for m in all_modules if m.id not in done_module_ids), None)

    if next_module is None:
        await _finalize_attempt(db, attempt)
        await db.commit()
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinish yakunlangan")

    session = await _start_module_session(db, attempt, next_module)
    return await _build_current_module(db, attempt, session, next_module)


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
    # An admin may open any student's result (the admin "Natijalar" list links
    # here); everyone else only their own. Both get the same 404 otherwise, so
    # the response never reveals whether someone else's attempt exists.
    if attempt is None or (attempt.user_id != user.id and user.role != "admin"):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")
    if attempt.status != "completed":
        raise HTTPException(status.HTTP_409_CONFLICT, "Test hali yakunlanmagan")

    test = await db.get(Test, attempt.test_id)

    rows = (
        await db.execute(
            select(ModuleSession, Module)
            .join(Module, Module.id == ModuleSession.module_id)
            .where(ModuleSession.attempt_id == attempt_id)
            .order_by(Module.section.desc(), Module.stage)  # rw before math
        )
    ).all()

    questions_out: list[ResultQuestionOut] = []
    for session, module in rows:
        module_questions = await _questions_for(db, module.id)
        answers = {
            a.question_id: a
            for a in (
                await db.execute(select(Answer).where(Answer.module_session_id == session.id))
            ).scalars().all()
        }
        for question in module_questions:
            answer = answers.get(question.id)
            questions_out.append(
                ResultQuestionOut(
                    question_id=question.id,
                    order=question.order,
                    section=module.section,
                    stage=module.stage,
                    type=question.type,
                    prompt=question.prompt,
                    options=question.options or {},
                    images=question.images or [],
                    correct_answer=question.answer,
                    student_answer=answer.value if answer else None,
                    correct=bool(answer and answer.value == question.answer),
                    marked=bool(answer and answer.marked),
                    time_spent_ms=answer.time_spent_ms if answer else 0,
                    median_time_ms=question.median_time_ms
                    or SECTION_NORM_MS.get(module.section),
                    explanation_uz=question.explanation_uz,
                )
            )

    total = None
    if attempt.score_rw is not None and attempt.score_math is not None:
        total = attempt.score_rw + attempt.score_math
    elif attempt.score_rw is not None:
        total = attempt.score_rw
    elif attempt.score_math is not None:
        total = attempt.score_math

    return ResultOut(
        attempt=AttemptOut.model_validate(attempt),
        test_name=test.name if test else "",
        total_score=total,
        questions=questions_out,
        pacing=_build_pacing(questions_out),
    )


def _build_pacing(questions: list[ResultQuestionOut]) -> PacingHintOut:
    slow = [
        q
        for q in questions
        if q.time_spent_ms > 0
        and (
            (q.median_time_ms and q.time_spent_ms > 2 * q.median_time_ms)
            or q.time_spent_ms > 120_000
        )
    ]
    slow.sort(key=lambda q: q.time_spent_ms, reverse=True)
    slow = slow[:5]

    rushed = [q for q in questions if 0 < q.time_spent_ms < 20_000 and not q.correct]

    advice = None
    if slow:
        total_slow_ms = sum(q.time_spent_ms for q in slow)
        section = slow[0].section.upper().replace("RW", "R&W")
        advice = (
            f"{section}'da {len(slow)} ta savolga {round(total_slow_ms / 60_000)} daqiqa ketgan. "
            "2 daqiqadan oshsa, belgilab qo'ying va keyin qayting."
        )
    elif rushed:
        advice = (
            f"{len(rushed)} ta savolga 20 soniyadan kam vaqt sarflab, xato qilgansiz. "
            "Savolni oxirigacha o'qib chiqing."
        )

    return PacingHintOut(slow_questions=slow, rushed_questions=rushed, advice=advice)
