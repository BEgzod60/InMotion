"""Live mock exams and center announcements."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, select, update

from app.api.deps import CurrentUser, DbSession
from app.api.v1.endpoints.education import _group_names
from app.api.v1.endpoints.education_tests import _question_count, begin_attempt
from app.core.time import as_aware, tashkent_text, utcnow
from app.models.education import (
    CenterAnnouncement,
    CenterAttempt,
    CenterExam,
    CenterGroup,
    CenterTest,
    ExamParticipant,
)
from app.models.user import User
from app.schemas.education import (
    AnnouncementIn,
    AnnouncementOut,
    AttemptOut,
    ExamBoardOut,
    ExamIn,
    ExamOut,
    ExamParticipantOut,
    MyExamOut,
)
from app.services import exams as exam_service
from app.services import entitlements, parent_notifications
from app.services.education import (
    AnyMember,
    ContentAccess,
    StaffAccess,
    StudentAccess,
    audit,
    load_access,
    visible_student_ids,
)
from app.services.notifications import notify
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/education", tags=["education-exams"])


async def _check_groups(db: DbSession, access, group_ids: Optional[list[str]]) -> None:
    """Whole-center targets are for owners; teachers may only use groups they teach."""
    if group_ids is None:
        if not access.is_full_scope:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Butun markaz uchun faqat markaz egasi e'lon qila oladi")
        return
    rows = (
        await db.execute(
            select(CenterGroup.id, CenterGroup.teacher_id).where(
                CenterGroup.center_id == access.center.id, CenterGroup.id.in_(group_ids), CenterGroup.status == "active"
            )
        )
    ).all()
    if len(rows) != len(set(group_ids)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Guruh topilmadi")
    if not access.is_full_scope and any(t != access.user.id for _, t in rows):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat o'z guruhlaringizni tanlay olasiz")


async def _exam_out(db: DbSession, exams: list[CenterExam]) -> list[ExamOut]:
    ids = [e.id for e in exams]
    counts = dict((await db.execute(select(ExamParticipant.exam_id, func.count(ExamParticipant.id)).where(ExamParticipant.exam_id.in_(ids)).group_by(ExamParticipant.exam_id))).all()) if ids else {}
    tests = {t.id: t for t in (await db.execute(select(CenterTest).where(CenterTest.id.in_({e.center_test_id for e in exams})))).scalars()} if exams else {}
    qcount = await _question_count(db, [t.test_id for t in tests.values()])
    now = utcnow()
    return [
        ExamOut(
            id=e.id, center_test_id=e.center_test_id, test_title=tests[e.center_test_id].title, title=e.title,
            start_at=e.start_at, end_at=e.end_at, status=e.status, phase=exam_service.phase_of(e, now),  # type: ignore[arg-type]
            group_ids=e.group_ids, participant_count=counts.get(e.id, 0),
            duration_minutes=tests[e.center_test_id].duration_minutes,
            question_count=qcount.get(tests[e.center_test_id].test_id, 0),
        )
        for e in exams
    ]


async def _load_exam(db: DbSession, access, exam_id: str) -> CenterExam:
    exam = await db.get(CenterExam, exam_id)
    if exam is None or exam.center_id != access.center.id or (not access.is_full_scope and exam.created_by != access.user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imtihon topilmadi")
    return exam


@router.post("/centers/{center_id}/exams", response_model=ExamOut, status_code=status.HTTP_201_CREATED)
async def create_exam(body: ExamIn, access: ContentAccess, db: DbSession) -> ExamOut:
    await entitlements.require_feature(db, access, "live_exams")
    ct = await db.get(CenterTest, body.center_test_id)
    if ct is None or ct.center_id != access.center.id or (not access.is_full_scope and ct.created_by != access.user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")
    if ct.status != "published":
        raise HTTPException(status.HTTP_409_CONFLICT, "Avval testni e'lon qiling")
    if as_aware(body.end_at) <= utcnow():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Tugash vaqti o'tib ketgan")
    await _check_groups(db, access, body.group_ids)
    people = await exam_service.resolve_participants(db, access.center.id, body.group_ids)
    if not people:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Tanlangan guruhlarda o'quvchi yo'q")
    exam = CenterExam(
        center_id=access.center.id, center_test_id=ct.id, title=(body.title or ct.title).strip(),
        start_at=body.start_at, end_at=body.end_at, group_ids=body.group_ids, created_by=access.user.id,
    )
    db.add(exam)
    await db.flush()
    for uid in people:
        db.add(ExamParticipant(exam_id=exam.id, center_id=access.center.id, user_id=uid))
        notify(db, uid, "exam_announced", f"Yangi imtihon: {exam.title}",
               f"{access.center.name} imtihon e'lon qildi.\n\nBoshlanishi: {tashkent_text(exam.start_at)}\nDavomiyligi: {ct.duration_minutes} daqiqa",
               related_type="exam", related_id=exam.id, action_url=f"/education/{access.center.id}",
               params={"title": exam.title, "center": access.center.name, "start": tashkent_text(exam.start_at), "minutes": ct.duration_minutes})
        await parent_notifications.safe_emit(
            db, "exam_scheduled", uid, center_id=access.center.id, object_id=exam.id,
            params={"title": exam.title, "date": tashkent_text(exam.start_at)},
        )
    audit(db, access.user.id, "education.exam.create", "exam", exam.id, participants=len(people))
    await db.commit()
    return (await _exam_out(db, [exam]))[0]


@router.get("/centers/{center_id}/exams", response_model=list[ExamOut])
async def list_exams(access: StaffAccess, db: DbSession, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0)) -> list[ExamOut]:
    where = [CenterExam.center_id == access.center.id]
    if not access.is_full_scope:
        where.append(CenterExam.created_by == access.user.id)
    rows = (await db.execute(select(CenterExam).where(*where).order_by(CenterExam.start_at.desc()).offset(offset).limit(limit))).scalars().all()
    return await _exam_out(db, list(rows))


@router.get("/centers/{center_id}/exams/{exam_id}", response_model=ExamBoardOut)
async def exam_board(exam_id: str, access: StaffAccess, db: DbSession) -> ExamBoardOut:
    exam = await _load_exam(db, access, exam_id)
    if as_aware(exam.end_at) <= utcnow():
        await exam_service.finalize_expired(db, exam)  # results are final without waiting for the worker
    base = (await _exam_out(db, [exam]))[0]
    visible = await visible_student_ids(db, access)
    people = (
        await db.execute(
            select(User).join(ExamParticipant, ExamParticipant.user_id == User.id).where(ExamParticipant.exam_id == exam.id).order_by(User.name)
        )
    ).scalars().all()
    if visible is not None:
        people = [u for u in people if u.id in visible]
    attempts = {
        a.user_id: a
        for a in (await db.execute(select(CenterAttempt).where(CenterAttempt.exam_id == exam.id))).scalars()
    }
    groups = await _group_names(db, access.center.id, [u.id for u in people])
    now = utcnow()
    rows: list[ExamParticipantOut] = []
    for u in people:
        a = attempts.get(u.id)
        if a is None:
            state = "not_started"
        elif a.status == "submitted" or as_aware(a.deadline) <= now:
            state = "finished"
        else:
            state = "in_progress"
        rows.append(ExamParticipantOut(
            user_id=u.id, name=u.name, groups=sorted(groups.get(u.id, [])), state=state,  # type: ignore[arg-type]
            started_at=a.started_at if a else None, submitted_at=a.submitted_at if a else None,
            percentage=a.percentage if a and a.status == "submitted" else None,
            correct=a.correct_count if a and a.status == "submitted" else None,
            total=a.total_questions if a and a.status == "submitted" else None,
        ))
    scores = [r.percentage for r in rows if r.percentage is not None]
    return ExamBoardOut(
        **base.model_dump(),
        not_started=sum(r.state == "not_started" for r in rows),
        in_progress=sum(r.state == "in_progress" for r in rows),
        finished=sum(r.state == "finished" for r in rows),
        average_percentage=round(sum(scores) / len(scores), 1) if scores else None,
        participants=rows, server_now=now,
    )


@router.post("/centers/{center_id}/exams/{exam_id}/cancel", response_model=dict)
async def cancel_exam(exam_id: str, access: ContentAccess, db: DbSession) -> dict:
    exam = await _load_exam(db, access, exam_id)
    if as_aware(exam.end_at) <= utcnow():
        raise HTTPException(status.HTTP_409_CONFLICT, "Yakunlangan imtihonni bekor qilib bo'lmaydi")
    result = await db.execute(update(CenterExam).where(CenterExam.id == exam.id, CenterExam.status == "scheduled").values(status="cancelled"))
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Imtihon allaqachon bekor qilingan")
    for uid in (await db.execute(select(ExamParticipant.user_id).where(ExamParticipant.exam_id == exam.id))).scalars().all():
        notify(db, uid, "exam_cancelled", f"Imtihon bekor qilindi: {exam.title}", "Imtihon markaz tomonidan bekor qilindi.",
               related_type="exam", related_id=exam.id, action_url=f"/education/{access.center.id}",
               params={"title": exam.title})
    audit(db, access.user.id, "education.exam.cancel", "exam", exam.id)
    await db.commit()
    return {"status": "cancelled"}


@router.get("/centers/{center_id}/my-exams", response_model=list[MyExamOut])
async def my_exams(access: StudentAccess, db: DbSession) -> list[MyExamOut]:
    rows = (
        await db.execute(
            select(CenterExam).join(ExamParticipant, ExamParticipant.exam_id == CenterExam.id)
            .where(ExamParticipant.user_id == access.user.id, CenterExam.center_id == access.center.id)
            .order_by(CenterExam.start_at.desc()).limit(50)
        )
    ).scalars().all()
    outs = {o.id: o for o in await _exam_out(db, list(rows))}
    attempts = {
        a.exam_id: a
        for a in (await db.execute(select(CenterAttempt).where(CenterAttempt.user_id == access.user.id, CenterAttempt.exam_id.in_(list(outs) or [""])))).scalars()
    }
    tests = {t.id: t for t in (await db.execute(select(CenterTest).where(CenterTest.id.in_([o.center_test_id for o in outs.values()] or [""])))).scalars()}
    result = []
    for e in rows:
        o, a = outs[e.id], attempts.get(e.id)
        show = a is not None and a.status == "submitted" and tests[e.center_test_id].show_results
        result.append(MyExamOut(
            id=e.id, title=e.title, start_at=e.start_at, end_at=e.end_at, phase=o.phase, duration_minutes=o.duration_minutes,
            question_count=o.question_count, attempt_id=a.id if a else None, attempt_status=a.status if a else None,
            percentage=a.percentage if show else None,
        ))
    return result


@router.post("/exams/{exam_id}/start", response_model=AttemptOut)
async def start_exam(exam_id: str, request: Request, user: CurrentUser, db: DbSession) -> AttemptOut:
    await enforce_rate_limit(request, "edu_exam_start", limit=20, window_seconds=300, key=user.id)
    exam = await db.get(CenterExam, exam_id)
    if exam is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imtihon topilmadi")
    access = await load_access(db, exam.center_id, user)
    member = (
        await db.execute(select(ExamParticipant.id).where(ExamParticipant.exam_id == exam.id, ExamParticipant.user_id == user.id))
    ).first()
    if access.role != "student" or member is None or exam.status != "scheduled":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imtihon topilmadi")
    ct = await db.get(CenterTest, exam.center_test_id)
    if ct is None or ct.status != "published":
        raise HTTPException(status.HTTP_409_CONFLICT, "Test endi mavjud emas")
    return await begin_attempt(db, ct, user, exam=exam)  # type: ignore[arg-type]


# --------------------------------------------------------------------- announcements
@router.post("/centers/{center_id}/announcements", response_model=AnnouncementOut, status_code=status.HTTP_201_CREATED)
async def create_announcement(body: AnnouncementIn, request: Request, access: StaffAccess, db: DbSession) -> AnnouncementOut:
    await enforce_rate_limit(request, "edu_announce", limit=20, window_seconds=600, key=access.user.id)
    await _check_groups(db, access, body.group_ids)
    people = await exam_service.resolve_participants(db, access.center.id, body.group_ids)
    item = CenterAnnouncement(center_id=access.center.id, author_id=access.user.id, title=body.title, body=body.body, group_ids=body.group_ids)
    db.add(item)
    await db.flush()
    for uid in people:
        notify(db, uid, "teacher_announcement", body.title, body.body[:400] or f"{access.center.name} e'lon qildi.",
               related_type="announcement", related_id=item.id, action_url=f"/education/{access.center.id}")
        await parent_notifications.safe_emit(db, "announcement", uid, center_id=access.center.id, object_id=item.id, params={})
    audit(db, access.user.id, "education.announcement.create", "announcement", item.id, recipients=len(people))
    await db.commit()
    return AnnouncementOut(id=item.id, title=item.title, body=item.body, author_name=access.user.name, group_ids=item.group_ids,
                           group_names=await _names(db, item.group_ids), created_at=item.created_at)


async def _names(db: DbSession, group_ids: Optional[list[str]]) -> list[str]:
    if not group_ids:
        return []
    return list((await db.execute(select(CenterGroup.name).where(CenterGroup.id.in_(group_ids)).order_by(CenterGroup.name))).scalars())


@router.get("/centers/{center_id}/announcements", response_model=list[AnnouncementOut])
async def list_announcements(access: AnyMember, db: DbSession, limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0)) -> list[AnnouncementOut]:
    rows = (
        await db.execute(
            select(CenterAnnouncement, User.name).join(User, User.id == CenterAnnouncement.author_id)
            .where(CenterAnnouncement.center_id == access.center.id).order_by(CenterAnnouncement.created_at.desc()).limit(300)
        )
    ).all()
    # Students only see what targets them (whole center, or one of their groups).
    mine: set[str] = set()
    if access.role == "student":
        from app.models.education import GroupStudent

        mine = set((await db.execute(select(GroupStudent.group_id).where(GroupStudent.center_id == access.center.id, GroupStudent.user_id == access.user.id))).scalars())
    teaching: set[str] = set()
    if access.role in ("teacher", "group_manager"):
        teaching = set((await db.execute(select(CenterGroup.id).where(CenterGroup.center_id == access.center.id, CenterGroup.teacher_id == access.user.id))).scalars())
    out = []
    for a, author in rows:
        if a.group_ids is not None:
            if access.role == "student" and not (set(a.group_ids) & mine):
                continue
            if access.role in ("teacher", "group_manager") and a.author_id != access.user.id and not (set(a.group_ids) & teaching):
                continue
        out.append(AnnouncementOut(id=a.id, title=a.title, body=a.body, author_name=author, group_ids=a.group_ids if access.role != "student" else None,
                                   group_names=await _names(db, a.group_ids) if access.role != "student" else [], created_at=a.created_at))
    return out[offset : offset + limit]


@router.delete("/centers/{center_id}/announcements/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_announcement(announcement_id: str, access: StaffAccess, db: DbSession) -> None:
    item = await db.get(CenterAnnouncement, announcement_id)
    if item is None or item.center_id != access.center.id or (not access.is_full_scope and item.author_id != access.user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "E'lon topilmadi")
    await db.delete(item)
    audit(db, access.user.id, "education.announcement.delete", "announcement", item.id)
    await db.commit()


