"""InMotion Education: center tests, assignment, the exam runner, results.

Questions reuse the existing `tests`/`modules`/`questions` tables (one module,
`Test.status == "center"`). Attempts use the lightweight `center_attempts`
table, so the SAT adaptive flow in `attempts.py` is not involved.

Exam safety:
* the deadline is computed on the server (`min(start + duration, end_at)`);
* autosave and submit are rejected / auto-finalised once it has passed;
* finalising is a single `UPDATE ... WHERE status='in_progress'`, so parallel
  submits score exactly once and the loser just reads the stored result;
* a double "start" is stopped by UNIQUE(center_test_id, user_id, attempt_no).
"""

import random
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import case, func, or_, select, update
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.time import as_aware, utcnow
from app.models.education import (
    CenterAttempt,
    CenterExam,
    CenterGroup,
    CenterMember,
    CenterTest,
    GroupStudent,
    TestAssignment,
)
from app.models.test import Module, Question, Test
from app.models.user import User
from app.schemas.education import (
    AnswersIn,
    AssignmentIn,
    AssignmentOut,
    AttemptOut,
    AttemptQuestionOut,
    AttemptResultOut,
    CenterTestDetailOut,
    CenterTestOut,
    CenterTestPage,
    DashboardOut,
    MyTestOut,
    ResultPage,
    ResultQuestionOut,
    ResultRowOut,
    ResultSummary,
    StaffQuestionOut,
    SubmitIn,
    TestCreate,
    TestUpdate,
)
from app.services import entitlements, parent_notifications
from app.services.education import (
    CenterAccess,
    ContentAccess,
    StaffAccess,
    StudentAccess,
    assigned_user_ids,
    audit,
    is_assigned,
    load_access,
    visible_student_ids,
)
from app.services.notifications import notify
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/education", tags=["education"])

SUBMIT_GRACE = timedelta(seconds=5)  # network slack for a submit sent right at the deadline


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
async def _questions(db: DbSession, test_id: str) -> list[Question]:
    rows = await db.execute(
        select(Question)
        .join(Module, Module.id == Question.module_id)
        .where(Module.test_id == test_id)
        .order_by(Question.order)
    )
    return list(rows.scalars().all())


async def _question_count(db: DbSession, test_ids: list[str]) -> dict[str, int]:
    if not test_ids:
        return {}
    rows = await db.execute(
        select(Module.test_id, func.count(Question.id))
        .join(Question, Question.module_id == Module.id)
        .where(Module.test_id.in_(test_ids))
        .group_by(Module.test_id)
    )
    return dict(rows.all())


def _test_out(ct: CenterTest, count: int) -> CenterTestOut:
    return CenterTestOut(
        id=ct.id, title=ct.title, description=ct.description, subject=ct.subject,
        difficulty=ct.difficulty, duration_minutes=ct.duration_minutes,
        passing_score=ct.passing_score, max_attempts=ct.max_attempts,
        start_at=ct.start_at, end_at=ct.end_at, shuffle_questions=ct.shuffle_questions,
        shuffle_answers=ct.shuffle_answers, show_results=ct.show_results,
        review_answers=ct.review_answers, status=ct.status, question_count=count,
        created_by=ct.created_by, created_at=ct.created_at,
    )


async def _load_ct(db: DbSession, access: CenterAccess, ct_id: str) -> CenterTest:
    ct = await db.get(CenterTest, ct_id)
    if ct is None or ct.center_id != access.center.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    if not access.is_full_scope and ct.created_by != access.user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    return ct


def _add_questions(db: DbSession, module_id: str, items) -> None:
    for i, q in enumerate(items, start=1):
        db.add(
            Question(
                module_id=module_id, order=i, type=q.type, passage=q.passage, prompt=q.prompt,
                options=q.options, answer=q.answer.strip(), explanation_uz=q.explanation_uz,
            )
        )


def _norm(value: Optional[str]) -> str:
    return "".join((value or "").split()).lower()


def is_correct(question: Question, value: Optional[str]) -> bool:
    if value is None or value == "":
        return False
    if question.type == "mcq":
        return value == question.answer
    a, b = _norm(value), _norm(question.answer)
    if a == b:
        return True
    try:  # numeric short answers: "0.50" == ".5"
        return abs(float(a.replace(",", ".")) - float(b.replace(",", "."))) < 1e-9
    except ValueError:
        return False


# --------------------------------------------------------------------------
# test management (owner: all tests; teacher: own tests)
# --------------------------------------------------------------------------
@router.post("/centers/{center_id}/tests", response_model=CenterTestDetailOut, status_code=status.HTTP_201_CREATED)
async def create_test(body: TestCreate, access: ContentAccess, db: DbSession) -> CenterTestDetailOut:
    await entitlements.require_feature(db, access, "custom_tests")
    cfg = body.model_dump(exclude={"questions"})
    test = Test(name=body.title, status="center", description=body.description, level=body.difficulty)
    db.add(test)
    await db.flush()
    module = Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=body.duration_minutes * 60)
    db.add(module)
    await db.flush()
    _add_questions(db, module.id, body.questions)
    ct = CenterTest(center_id=access.center.id, test_id=test.id, created_by=access.user.id, status="draft", **cfg)
    db.add(ct)
    await db.flush()
    audit(db, access.user.id, "education.test.create", "center_test", ct.id, title=ct.title)
    await db.commit()
    return await _detail(db, ct)


async def _detail(db: DbSession, ct: CenterTest) -> CenterTestDetailOut:
    qs = await _questions(db, ct.test_id)
    return CenterTestDetailOut(
        **_test_out(ct, len(qs)).model_dump(),
        questions=[
            StaffQuestionOut(id=q.id, type=q.type, prompt=q.prompt, passage=q.passage,
                             options=q.options or {}, answer=q.answer, explanation_uz=q.explanation_uz)
            for q in qs
        ],
    )


@router.get("/centers/{center_id}/tests", response_model=CenterTestPage)
async def list_tests(
    access: StaffAccess, db: DbSession,
    status_filter: Optional[str] = Query(None, alias="status", pattern="^(draft|published|archived)$"),
    q: Optional[str] = Query(None, max_length=100),
    limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0),
) -> CenterTestPage:
    where = [CenterTest.center_id == access.center.id]
    if not access.is_full_scope:
        where.append(CenterTest.created_by == access.user.id)
    if status_filter:
        where.append(CenterTest.status == status_filter)
    if q:
        where.append(func.lower(CenterTest.title).like(f"%{q.strip().lower()}%"))
    total = (await db.execute(select(func.count(CenterTest.id)).where(*where))).scalar_one()
    rows = (
        await db.execute(select(CenterTest).where(*where).order_by(CenterTest.created_at.desc()).offset(offset).limit(limit))
    ).scalars().all()
    counts = await _question_count(db, [r.test_id for r in rows])
    return CenterTestPage(total=total, limit=limit, offset=offset, items=[_test_out(r, counts.get(r.test_id, 0)) for r in rows])


@router.get("/centers/{center_id}/tests/{ct_id}", response_model=CenterTestDetailOut)
async def get_test(ct_id: str, access: StaffAccess, db: DbSession) -> CenterTestDetailOut:
    return await _detail(db, await _load_ct(db, access, ct_id))


@router.patch("/centers/{center_id}/tests/{ct_id}", response_model=CenterTestDetailOut)
async def update_test(ct_id: str, body: TestUpdate, access: ContentAccess, db: DbSession) -> CenterTestDetailOut:
    ct = await _load_ct(db, access, ct_id)
    data = body.model_dump(exclude_unset=True, exclude={"questions"})
    started = (await db.execute(select(CenterAttempt.id).where(CenterAttempt.center_test_id == ct.id).limit(1))).first()
    if started and ("duration_minutes" in data or body.questions is not None):
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinishlar boshlangan testning savollari va davomiyligini o'zgartirib bo'lmaydi")
    for k, v in data.items():
        setattr(ct, k, v)
    if ct.start_at and ct.end_at and as_aware(ct.end_at) <= as_aware(ct.start_at):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Tugash vaqti boshlanishdan keyin bo'lishi kerak")
    test = await db.get(Test, ct.test_id)
    module = (await db.execute(select(Module).where(Module.test_id == ct.test_id))).scalars().first()
    if "title" in data:
        test.name = ct.title
    if "duration_minutes" in data:
        module.duration_seconds = ct.duration_minutes * 60
    if body.questions is not None:
        await db.execute(Question.__table__.delete().where(Question.module_id == module.id))
        _add_questions(db, module.id, body.questions)
    audit(db, access.user.id, "education.test.update", "center_test", ct.id, fields=list(data))
    await db.commit()
    return await _detail(db, ct)


@router.post("/centers/{center_id}/tests/{ct_id}/publish", response_model=CenterTestOut)
async def publish_test(ct_id: str, access: ContentAccess, db: DbSession) -> CenterTestOut:
    ct = await _load_ct(db, access, ct_id)
    count = (await _question_count(db, [ct.test_id])).get(ct.test_id, 0)
    if count == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Testda savollar yo'q")
    ct.status = "published"
    audit(db, access.user.id, "education.test.publish", "center_test", ct.id)
    await db.commit()
    return _test_out(ct, count)


@router.post("/centers/{center_id}/tests/{ct_id}/archive", response_model=CenterTestOut)
async def archive_test(ct_id: str, access: ContentAccess, db: DbSession) -> CenterTestOut:
    ct = await _load_ct(db, access, ct_id)
    ct.status = "archived"
    audit(db, access.user.id, "education.test.archive", "center_test", ct.id)
    await db.commit()
    return _test_out(ct, (await _question_count(db, [ct.test_id])).get(ct.test_id, 0))


# --------------------------------------------------------------------------
# assignments
# --------------------------------------------------------------------------
@router.post("/centers/{center_id}/tests/{ct_id}/assignments", response_model=dict, status_code=status.HTTP_201_CREATED)
async def assign_test(ct_id: str, body: AssignmentIn, access: ContentAccess, db: DbSession) -> dict:
    await entitlements.require_writable(db, access)
    ct = await _load_ct(db, access, ct_id)
    if ct.status != "published":
        raise HTTPException(status.HTTP_409_CONFLICT, "Avval testni e'lon qiling")
    cid = access.center.id

    if body.target_type == "center":
        if not access.is_full_scope:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Butun markazga faqat markaz egasi tayinlay oladi")
        target_ids = [cid]
    else:
        target_ids = list(dict.fromkeys(body.target_ids))
        if body.target_type == "group":
            found = (
                await db.execute(
                    select(CenterGroup.id, CenterGroup.teacher_id).where(
                        CenterGroup.center_id == cid, CenterGroup.id.in_(target_ids), CenterGroup.status == "active"
                    )
                )
            ).all()
            if len(found) != len(target_ids):
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Guruh topilmadi")
            if not access.is_full_scope and any(t != access.user.id for _, t in found):
                raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat o'z guruhlaringizga tayinlay olasiz")
        else:
            valid = set(
                (
                    await db.execute(
                        select(CenterMember.user_id).where(
                            CenterMember.center_id == cid, CenterMember.role == "student",
                            CenterMember.status == "active", CenterMember.user_id.in_(target_ids),
                        )
                    )
                ).scalars()
            )
            if valid != set(target_ids):
                raise HTTPException(status.HTTP_404_NOT_FOUND, "O'quvchi topilmadi")
            visible = await visible_student_ids(db, access)
            if visible is not None and not set(target_ids) <= visible:
                raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat o'z o'quvchilaringizga tayinlay olasiz")

    before = await assigned_user_ids(db, ct)
    existing = set(
        (
            await db.execute(
                select(TestAssignment.target_id).where(
                    TestAssignment.center_test_id == ct.id, TestAssignment.target_type == body.target_type
                )
            )
        ).scalars()
    )
    created = 0
    for tid in target_ids:
        if tid not in existing:
            db.add(TestAssignment(center_id=cid, center_test_id=ct.id, target_type=body.target_type,
                                  target_id=tid, assigned_by=access.user.id))
            created += 1
    await db.flush()
    new_users = (await assigned_user_ids(db, ct)) - before
    count = (await _question_count(db, [ct.test_id])).get(ct.test_id, 0)
    for uid in new_users:
        notify(
            db, uid, "test_assigned", f"Yangi test: {ct.title}",
            f"{access.center.name} sizga {ct.title} testini tayinladi.\n\nSavollar: {count} ta\nDavomiyligi: {ct.duration_minutes} daqiqa",
            related_type="center_test", related_id=ct.id, action_url=f"/education/{cid}",
            params={"title": ct.title, "center": access.center.name, "questions": count, "minutes": ct.duration_minutes},
        )
    audit(db, access.user.id, "education.test.assign", "center_test", ct.id, created=created, notified=len(new_users))
    await db.commit()
    return {"created": created, "notified": len(new_users)}


@router.get("/centers/{center_id}/tests/{ct_id}/assignments", response_model=list[AssignmentOut])
async def list_assignments(ct_id: str, access: StaffAccess, db: DbSession) -> list[AssignmentOut]:
    ct = await _load_ct(db, access, ct_id)
    rows = (await db.execute(select(TestAssignment).where(TestAssignment.center_test_id == ct.id).order_by(TestAssignment.created_at))).scalars().all()
    group_ids = [r.target_id for r in rows if r.target_type == "group"]
    user_ids = [r.target_id for r in rows if r.target_type == "user"]
    gnames = dict((await db.execute(select(CenterGroup.id, CenterGroup.name).where(CenterGroup.id.in_(group_ids)))).all()) if group_ids else {}
    unames = dict((await db.execute(select(User.id, User.name).where(User.id.in_(user_ids)))).all()) if user_ids else {}
    return [
        AssignmentOut(
            id=r.id, target_type=r.target_type, target_id=r.target_id, created_at=r.created_at,
            target_name={"group": gnames, "user": unames}.get(r.target_type, {}).get(r.target_id) or ("Butun markaz" if r.target_type == "center" else None),
        )
        for r in rows
    ]


@router.delete("/centers/{center_id}/tests/{ct_id}/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_assignment(ct_id: str, assignment_id: str, access: ContentAccess, db: DbSession) -> None:
    ct = await _load_ct(db, access, ct_id)
    a = await db.get(TestAssignment, assignment_id)
    if a is None or a.center_test_id != ct.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tayinlash topilmadi")
    await db.delete(a)
    audit(db, access.user.id, "education.test.unassign", "center_test", ct.id, target=a.target_id)
    await db.commit()


# --------------------------------------------------------------------------
# student: my tests + exam runner
# --------------------------------------------------------------------------
def _availability(ct: CenterTest, now: datetime) -> str:
    if ct.start_at and now < as_aware(ct.start_at):
        return "upcoming"
    if ct.end_at and now > as_aware(ct.end_at):
        return "closed"
    return "open"


@router.get("/centers/{center_id}/my-tests", response_model=list[MyTestOut])
async def my_tests(access: StudentAccess, db: DbSession) -> list[MyTestOut]:
    cid, uid = access.center.id, access.user.id
    my_groups = select(GroupStudent.group_id).where(GroupStudent.center_id == cid, GroupStudent.user_id == uid)
    assigned = select(TestAssignment.center_test_id).where(
        TestAssignment.center_id == cid,
        or_(
            (TestAssignment.target_type == "user") & (TestAssignment.target_id == uid),
            (TestAssignment.target_type == "center") & (TestAssignment.target_id == cid),
            (TestAssignment.target_type == "group") & TestAssignment.target_id.in_(my_groups),
        ),
    )
    tests = (
        await db.execute(
            select(CenterTest).where(CenterTest.center_id == cid, CenterTest.status == "published", CenterTest.id.in_(assigned))
            .order_by(CenterTest.created_at.desc()).limit(200)
        )
    ).scalars().all()
    attempts = (
        await db.execute(
            select(CenterAttempt).where(CenterAttempt.user_id == uid, CenterAttempt.center_id == cid, CenterAttempt.exam_id.is_(None))
            .order_by(CenterAttempt.attempt_no)
        )
    ).scalars().all()
    by_test: dict[str, list[CenterAttempt]] = {}
    for a in attempts:
        by_test.setdefault(a.center_test_id, []).append(a)
    counts = await _question_count(db, [t.test_id for t in tests])
    now = utcnow()
    out = []
    for t in tests:
        mine = by_test.get(t.id, [])
        running = next((a for a in mine if a.status == "in_progress" and as_aware(a.deadline) > now), None)
        done = [a for a in mine if a.status == "submitted" or (a.status == "in_progress" and as_aware(a.deadline) <= now)]
        last = done[-1] if done and done[-1].status == "submitted" else None
        out.append(MyTestOut(
            id=t.id, title=t.title, description=t.description, subject=t.subject,
            duration_minutes=t.duration_minutes, question_count=counts.get(t.test_id, 0),
            max_attempts=t.max_attempts, attempts_used=len(mine), start_at=t.start_at, end_at=t.end_at,
            availability=_availability(t, now), in_progress_attempt_id=running.id if running else None,
            last_percentage=last.percentage if last and t.show_results else None,
            last_attempt_id=last.id if last else None,
        ))
    return out


async def _finalize(db: DbSession, attempt: CenterAttempt, ct: CenterTest, extra: Optional[dict] = None) -> bool:
    """Scores and closes the attempt exactly once. Returns False if another
    request already closed it (the caller then simply reads the result)."""
    questions = {q.id: q for q in await _questions(db, ct.test_id)}
    answers = {**(attempt.answers or {}), **(extra or {})}
    answers = {k: v for k, v in answers.items() if k in questions}
    correct = sum(1 for qid, q in questions.items() if is_correct(q, answers.get(qid)))
    total = len(questions)
    now = utcnow()
    submitted_at = min(now, as_aware(attempt.deadline))
    result = await db.execute(
        update(CenterAttempt)
        .where(CenterAttempt.id == attempt.id, CenterAttempt.status == "in_progress")
        .values(
            status="submitted", submitted_at=submitted_at, answers=answers, correct_count=correct,
            total_questions=total, percentage=round(100 * correct / total, 1) if total else 0.0,
            duration_seconds=max(0, int((submitted_at - as_aware(attempt.started_at)).total_seconds())),
        )
    )
    if result.rowcount == 1:  # only the request that closed the attempt tells the parents, in the same transaction
        await parent_notifications.emit_attempt_closed(
            db, attempt, ct, round(100 * correct / total, 1) if total else 0.0
        )
    await db.commit()
    return result.rowcount == 1


async def _attempt_payload(db: DbSession, attempt: CenterAttempt, ct: CenterTest) -> AttemptOut:
    by_id = {q.id: q for q in await _questions(db, ct.test_id)}
    questions = []
    for qid in attempt.question_order:
        q = by_id.get(qid)
        if q is None:
            continue
        keys = list((q.options or {}).keys())
        if ct.shuffle_answers:
            random.Random(f"{attempt.id}:{qid}").shuffle(keys)  # stable per attempt, not per request
        questions.append(AttemptQuestionOut(
            id=q.id, type=q.type, prompt=q.prompt, passage=q.passage,
            options=[{"key": k, "text": q.options[k]} for k in keys],
        ))
    return AttemptOut(
        id=attempt.id, center_id=attempt.center_id, center_test_id=ct.id, test_title=ct.title,
        status=attempt.status, started_at=attempt.started_at, deadline=attempt.deadline,
        server_now=utcnow(), questions=questions, answers=attempt.answers or {},
    )


async def begin_attempt(db: DbSession, ct: CenterTest, user: User, *, exam: Optional[CenterExam] = None) -> AttemptOut:
    """Starts or resumes an attempt. Shared by the practice route and live exams.

    A live exam has its own window (`exam.start_at`..`exam.end_at`) and allows
    exactly one attempt; a normal assignment uses the test's window and
    `max_attempts`. The deadline is always computed here, on the server.
    """
    now = utcnow()
    all_mine = (
        await db.execute(
            select(CenterAttempt)
            .where(CenterAttempt.center_test_id == ct.id, CenterAttempt.user_id == user.id)
            .order_by(CenterAttempt.attempt_no)
        )
    ).scalars().all()
    scope = [a for a in all_mine if (a.exam_id == exam.id if exam else a.exam_id is None)]
    for a in scope:
        if a.status == "in_progress":
            if as_aware(a.deadline) > now:
                return await _attempt_payload(db, a, ct)
            await _finalize(db, a, ct)  # abandoned and expired: score what was saved

    if exam:
        if now < as_aware(exam.start_at):
            raise HTTPException(status.HTTP_409_CONFLICT, "Imtihon hali boshlanmagan")
        if now >= as_aware(exam.end_at):
            raise HTTPException(status.HTTP_409_CONFLICT, "Imtihon yakunlangan")
        window_end, allowed = as_aware(exam.end_at), 1
    else:
        window = _availability(ct, now)
        if window == "upcoming":
            raise HTTPException(status.HTTP_409_CONFLICT, "Test hali boshlanmagan")
        if window == "closed":
            raise HTTPException(status.HTTP_409_CONFLICT, "Test yopilgan")
        window_end, allowed = (as_aware(ct.end_at) if ct.end_at else None), ct.max_attempts
    if len(scope) >= allowed:
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinishlar soni tugagan")

    ids = [q.id for q in await _questions(db, ct.test_id)]
    if ct.shuffle_questions:
        random.shuffle(ids)
    deadline = now + timedelta(minutes=ct.duration_minutes)
    if window_end:
        deadline = min(deadline, window_end)
    ct_pk, uid = ct.id, user.id  # rollback() expires ORM objects; keep plain values
    attempt = CenterAttempt(
        center_id=ct.center_id, center_test_id=ct_pk, user_id=uid, attempt_no=len(all_mine) + 1,
        exam_id=exam.id if exam else None, deadline=deadline, question_order=ids, answers={},
    )
    db.add(attempt)
    try:
        await db.commit()
    except IntegrityError:  # double click: the other request created it
        await db.rollback()
        existing = (
            await db.execute(select(CenterAttempt).where(CenterAttempt.center_test_id == ct_pk,
                                                          CenterAttempt.user_id == uid,
                                                          CenterAttempt.status == "in_progress"))
        ).scalars().first()
        if existing is None:
            raise HTTPException(status.HTTP_409_CONFLICT, "Urinishni boshlab bo'lmadi, qayta urinib ko'ring") from None
        attempt = existing
        ct = await db.get(CenterTest, ct_pk)  # type: ignore[assignment]
    await db.refresh(attempt)
    return await _attempt_payload(db, attempt, ct)


@router.post("/tests/{ct_id}/start", response_model=AttemptOut)
async def start_attempt(ct_id: str, request: Request, user: CurrentUser, db: DbSession) -> AttemptOut:
    """Starts (or resumes) an attempt. Never auto-started by accepting an invitation."""
    await enforce_rate_limit(request, "edu_start", limit=20, window_seconds=300, key=user.id)
    ct = await db.get(CenterTest, ct_id)
    if ct is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    access = await load_access(db, ct.center_id, user)  # 404 for non-members
    if access.role != "student" or ct.status != "published" or not await is_assigned(db, ct, user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    return await begin_attempt(db, ct, user)


async def _my_attempt(db: DbSession, attempt_id: str, user: User) -> tuple[CenterAttempt, CenterTest]:
    attempt = await db.get(CenterAttempt, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Urinish topilmadi")
    ct = await db.get(CenterTest, attempt.center_test_id)
    return attempt, ct  # type: ignore[return-value]


@router.get("/attempts/{attempt_id}", response_model=AttemptOut)
async def get_attempt(attempt_id: str, user: CurrentUser, db: DbSession) -> AttemptOut:
    attempt, ct = await _my_attempt(db, attempt_id, user)
    if attempt.status == "in_progress" and as_aware(attempt.deadline) <= utcnow():
        await _finalize(db, attempt, ct)
        await db.refresh(attempt)
    if attempt.status != "in_progress":
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinish yakunlangan")
    return await _attempt_payload(db, attempt, ct)


@router.put("/attempts/{attempt_id}/answers", response_model=dict)
async def save_answers(attempt_id: str, body: AnswersIn, user: CurrentUser, db: DbSession) -> dict:
    """Autosave. Unknown question ids are ignored; after the deadline the
    attempt is closed and the write is refused."""
    attempt, ct = await _my_attempt(db, attempt_id, user)
    if attempt.status != "in_progress":
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinish yakunlangan")
    if as_aware(attempt.deadline) <= utcnow():
        await _finalize(db, attempt, ct)
        raise HTTPException(status.HTTP_409_CONFLICT, "Vaqt tugadi")
    valid = set(attempt.question_order)
    merged = {**(attempt.answers or {}), **{k: v for k, v in body.answers.items() if k in valid}}
    result = await db.execute(
        update(CenterAttempt).where(CenterAttempt.id == attempt.id, CenterAttempt.status == "in_progress")
        .values(answers=merged)
    )
    await db.commit()
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Urinish yakunlangan")
    return {"saved": len(merged)}


@router.post("/attempts/{attempt_id}/submit", response_model=AttemptResultOut)
async def submit_attempt(attempt_id: str, user: CurrentUser, db: DbSession, body: Optional[SubmitIn] = None) -> AttemptResultOut:
    """Idempotent and race-safe: parallel/duplicate submits score once."""
    attempt, ct = await _my_attempt(db, attempt_id, user)
    if attempt.status == "in_progress":
        late = utcnow() > as_aware(attempt.deadline) + SUBMIT_GRACE
        won = await _finalize(db, attempt, ct, extra=None if late or body is None else body.answers)
        await db.refresh(attempt)
        if won:  # only the request that closed the attempt notifies
            notify(
                db, user.id, "result_published", f"Natija: {ct.title}",
                f"{ct.title} testi yakunlandi." + (f" Natija: {attempt.percentage}%" if ct.show_results else ""),
                related_type="center_attempt", related_id=attempt.id,
                action_url=f"/education/{ct.center_id}/result/{attempt.id}",
                params={"title": ct.title, "percentage": attempt.percentage if ct.show_results else None},
            )
            await db.commit()
    return await _result(db, attempt, ct)


async def _result(db: DbSession, attempt: CenterAttempt, ct: CenterTest) -> AttemptResultOut:
    base = dict(attempt_id=attempt.id, test_title=ct.title, status=attempt.status, show_results=ct.show_results,
                submitted_at=attempt.submitted_at, duration_seconds=attempt.duration_seconds)
    if not ct.show_results:
        return AttemptResultOut(**base, correct_count=None, total_questions=None, percentage=None, passed=None)
    questions = None
    if ct.review_answers:
        answers = attempt.answers or {}
        by_id = {q.id: q for q in await _questions(db, ct.test_id)}
        questions = [
            ResultQuestionOut(id=q.id, prompt=q.prompt, options=q.options or {}, student_answer=answers.get(q.id),
                              correct_answer=q.answer, correct=is_correct(q, answers.get(q.id)), explanation_uz=q.explanation_uz)
            for qid in attempt.question_order if (q := by_id.get(qid))
        ]
    return AttemptResultOut(
        **base, correct_count=attempt.correct_count, total_questions=attempt.total_questions,
        percentage=attempt.percentage, passed=(attempt.percentage or 0) >= ct.passing_score, questions=questions,
    )


@router.get("/attempts/{attempt_id}/result", response_model=AttemptResultOut)
async def get_result(attempt_id: str, user: CurrentUser, db: DbSession) -> AttemptResultOut:
    attempt, ct = await _my_attempt(db, attempt_id, user)
    if attempt.status == "in_progress" and as_aware(attempt.deadline) <= utcnow():
        await _finalize(db, attempt, ct)
        await db.refresh(attempt)
    if attempt.status != "submitted":
        raise HTTPException(status.HTTP_409_CONFLICT, "Test hali yakunlanmagan")
    return await _result(db, attempt, ct)


# --------------------------------------------------------------------------
# staff: results + dashboard
# --------------------------------------------------------------------------
@router.get("/centers/{center_id}/results", response_model=ResultPage)
async def list_results(
    access: StaffAccess, db: DbSession,
    group_id: Optional[str] = None, test_id: Optional[str] = None, user_id: Optional[str] = None,
    subject: Optional[str] = Query(None, max_length=64),
    date_from: Optional[datetime] = None, date_to: Optional[datetime] = None,
    limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0),
) -> ResultPage:
    where = [CenterAttempt.center_id == access.center.id, CenterAttempt.status == "submitted"]
    visible = await visible_student_ids(db, access)  # teachers: own groups' students only
    if visible is not None:
        where.append(CenterAttempt.user_id.in_(visible or {""}))
    if group_id:
        where.append(CenterAttempt.user_id.in_(select(GroupStudent.user_id).where(
            GroupStudent.center_id == access.center.id, GroupStudent.group_id == group_id)))
    if test_id:
        where.append(CenterAttempt.center_test_id == test_id)
    if user_id:
        where.append(CenterAttempt.user_id == user_id)
    if subject:
        where.append(CenterTest.subject == subject)
    if date_from:
        where.append(CenterAttempt.submitted_at >= date_from)
    if date_to:
        where.append(CenterAttempt.submitted_at <= date_to)

    join = (CenterTest, CenterTest.id == CenterAttempt.center_test_id)
    agg = (
        await db.execute(
            select(
                func.count(CenterAttempt.id), func.avg(CenterAttempt.percentage),
                func.max(CenterAttempt.percentage), func.min(CenterAttempt.percentage),
                func.sum(case((CenterAttempt.percentage >= CenterTest.passing_score, 1), else_=0)),
            ).join(*join).where(*where)
        )
    ).one()
    n = agg[0]
    summary = ResultSummary(
        attempts=n, average_percentage=round(agg[1], 1) if agg[1] is not None else None,
        highest=agg[2], lowest=agg[3], pass_rate=round(100 * (agg[4] or 0) / n, 1) if n else None,
    )
    rows = (
        await db.execute(
            select(CenterAttempt, CenterTest, User).join(*join).join(User, User.id == CenterAttempt.user_id)
            .where(*where).order_by(CenterAttempt.submitted_at.desc(), CenterAttempt.id).offset(offset).limit(limit)
        )
    ).all()
    from app.api.v1.endpoints.education import _group_names

    groups = await _group_names(db, access.center.id, [u.id for _, _, u in rows])
    return ResultPage(
        total=n, limit=limit, offset=offset, summary=summary,
        items=[
            ResultRowOut(
                attempt_id=a.id, user_id=u.id, student_name=u.name, groups=sorted(groups.get(u.id, [])),
                test_id=ct.id, test_title=ct.title, subject=ct.subject, correct=a.correct_count or 0,
                incorrect=(a.total_questions or 0) - (a.correct_count or 0), total=a.total_questions or 0,
                percentage=a.percentage or 0.0, passed=(a.percentage or 0) >= ct.passing_score,
                duration_seconds=a.duration_seconds, submitted_at=a.submitted_at,
            )
            for a, ct, u in rows
        ],
    )


@router.get("/centers/{center_id}/dashboard", response_model=DashboardOut)
async def dashboard(access: StaffAccess, db: DbSession) -> DashboardOut:
    cid = access.center.id
    visible = await visible_student_ids(db, access)
    student_q = select(func.count(CenterMember.id)).where(
        CenterMember.center_id == cid, CenterMember.role == "student", CenterMember.status == "active")
    if visible is not None:
        student_q = student_q.where(CenterMember.user_id.in_(visible or {""}))
    group_q = select(func.count(CenterGroup.id)).where(CenterGroup.center_id == cid, CenterGroup.status == "active")
    test_q = select(CenterTest).where(CenterTest.center_id == cid, CenterTest.status == "published")
    if not access.is_full_scope:
        group_q = group_q.where(CenterGroup.teacher_id == access.user.id)
        test_q = test_q.where(CenterTest.created_by == access.user.id)
    attempt_where = [CenterAttempt.center_id == cid, CenterAttempt.status == "submitted"]
    if visible is not None:
        attempt_where.append(CenterAttempt.user_id.in_(visible or {""}))
    done, avg = (
        await db.execute(select(func.count(CenterAttempt.id), func.avg(CenterAttempt.percentage)).where(*attempt_where))
    ).one()
    tests = (await db.execute(test_q.limit(200))).scalars().all()

    absent = 0  # (assigned student, published test) pairs with no attempt at all
    for ct in tests:
        who = await assigned_user_ids(db, ct)
        if visible is not None:
            who &= visible
        if not who:
            continue
        started = set((await db.execute(select(CenterAttempt.user_id).where(CenterAttempt.center_test_id == ct.id))).scalars())
        absent += len(who - started)
    return DashboardOut(
        total_students=(await db.execute(student_q)).scalar_one(),
        active_groups=(await db.execute(group_q)).scalar_one(),
        total_tests=len(tests), completed_exams=done,
        average_percentage=round(avg, 1) if avg is not None else None, non_participants=absent,
    )
