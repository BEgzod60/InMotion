"""Center tools: bulk invites (CSV/XLSX), test import (PDF/DOCX/AI), the
platform question bank, analytics and Excel/PDF export."""

import csv
import io
import re
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, select

from app.api.deps import DbSession
from app.api.v1.endpoints.education import _check_invite_scope, send_invitations
from app.api.v1.endpoints.education_tests import list_results
from app.core.time import utcnow
from app.models.education import CenterAttempt, CenterGroup, CenterTest, GroupStudent
from app.models.test import Module, Question, Test
from app.models.user import User
from app.schemas.education import (
    AnalyticsOut,
    BankPage,
    BankQuestionOut,
    BulkInviteOut,
    GenerateIn,
    ImportDraftOut,
    QuestionIn,
)
from app.services.ai_import import extraction, parsing, validation
from app.services.ai_import.ai_client import get_ai_client
from app.services.ai_import.service import _ai_extract_all
from app.services import demo as demo_service
from app.services import entitlements
from app.services.education import ContentAccess, StaffAccess, assigned_user_ids, audit, visible_student_ids
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/education", tags=["education-tools"])

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
MAX_UPLOAD = 2 * 1024 * 1024
MAX_IMPORT = 10 * 1024 * 1024
MAX_BULK = 500
MAX_QUESTIONS = 200


async def _read_limited(file: UploadFile, limit: int) -> bytes:
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Fayl {limit // (1024 * 1024)} MB dan oshmasligi kerak")
    if not data:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Fayl bo'sh")
    return data


# --------------------------------------------------------------- bulk invite
def extract_emails(filename: str, data: bytes) -> list[str]:
    """First e-mail address found on each row of a CSV or XLSX file."""
    name = filename.lower()
    rows: list[list[str]]
    if name.endswith(".csv") or name.endswith(".txt"):
        text = data.decode("utf-8-sig", errors="replace")
        rows = [[c for c in r] for r in csv.reader(io.StringIO(text))]
    elif name.endswith(".xlsx"):
        from openpyxl import load_workbook

        try:
            wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            sheet = wb.worksheets[0]
            rows = []
            for i, row in enumerate(sheet.iter_rows(values_only=True)):
                if i > MAX_BULK * 4:
                    break
                rows.append([str(c) for c in row if c is not None])
        except Exception as exc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "XLSX faylni o'qib bo'lmadi") from exc
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Faqat .csv yoki .xlsx fayl yuklang")
    found: list[str] = []
    for row in rows:
        for cell in row:
            m = EMAIL_RE.search(cell)
            if m:
                found.append(m.group(0).lower())
                break
    return list(dict.fromkeys(found))


@router.post("/centers/{center_id}/invitations/bulk", response_model=BulkInviteOut, status_code=status.HTTP_201_CREATED)
async def bulk_invite(
    request: Request, access: StaffAccess, db: DbSession,
    file: UploadFile = File(...),
    role: str = Form("student", pattern="^(student|teacher)$"),
    group_id: Optional[str] = Form(None),
    expires_in_days: int = Form(7, ge=1, le=60),
) -> BulkInviteOut:
    await entitlements.require_writable(db, access)
    await demo_service.forbid_demo(db, access.user)
    await enforce_rate_limit(request, "edu_bulk", limit=5, window_seconds=600, key=access.user.id)
    group = await _check_invite_scope(db, access, role, group_id or None)
    emails = extract_emails(file.filename or "", await _read_limited(file, MAX_UPLOAD))
    if not emails:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Faylda email manzillar topilmadi")
    if len(emails) > MAX_BULK:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Bir martada {MAX_BULK} tagacha email yuklash mumkin")
    users = (await db.execute(select(User.id, func.lower(User.email)).where(func.lower(User.email).in_(emails)))).all()
    by_email = {e: uid for uid, e in users}
    result = await send_invitations(db, access, list(by_email.values()), role, group, expires_in_days)
    return BulkInviteOut(
        created=result.created, skipped=result.skipped, total_rows=len(emails),
        not_found=[e for e in emails if e not in by_email][:100],  # these people have no InMotion account yet
    )


# ----------------------------------------------------------------- test import
def _draft_to_question(draft: dict) -> tuple[Optional[QuestionIn], list[str]]:
    _flagged, reasons, _ = validation.validate_draft(draft, set())
    prompt = (draft.get("prompt") or "").strip()
    if not prompt:
        return None, reasons
    options = {k: v for k, v in (draft.get("options") or {}).items() if v}
    answer = (draft.get("answer") or "").strip()
    if draft["type"] == "mcq" and len(options) >= 2:
        if answer not in options:
            answer = next(iter(options))  # placeholder, flagged below so the editor fixes it
            reasons.append("To'g'ri javobni belgilang")
        return QuestionIn(type="mcq", prompt=prompt[:5000], passage=(draft.get("passage") or None), options=options, answer=answer), reasons
    if not answer:
        reasons.append("To'g'ri javobni kiriting")
        answer = "?"
    return QuestionIn(type="spr", prompt=prompt[:5000], passage=(draft.get("passage") or None), answer=answer[:255]), reasons


def _vision_to_drafts(items: Optional[list]) -> list[dict]:
    """Convert AI vision output to draft dicts."""
    drafts: list[dict] = []
    for item in items or []:
        prompt = str(item.get("prompt") or "").strip()
        if not prompt:
            continue
        options = {k: str(v).strip() for k, v in (item.get("options") or {}).items() if k in "ABCD" and v}
        answer = str(item.get("answer") or "").strip()
        is_mcq = item.get("type") == "mcq" and len(options) >= 2
        drafts.append({
            "source_lines": [],
            "raw_text": prompt,
            "type": "mcq" if is_mcq else "spr",
            "prompt": prompt,
            "passage": (item.get("passage") or None),
            "options": options if is_mcq else {},
            "answer": answer.upper() if is_mcq else answer,
            "domain": item.get("domain") or None,
            "source": "ai_vision",
        })
    return drafts


@router.post("/centers/{center_id}/tests/import", response_model=ImportDraftOut)
async def import_test_file(request: Request, access: ContentAccess, db: DbSession, file: UploadFile = File(...)) -> ImportDraftOut:
    """Reads a PDF/DOCX/TXT/image into question drafts for the test builder.
    Nothing is saved: the editor reviews the drafts and creates the test as usual."""
    await entitlements.require_feature(db, access, "ai_import")
    await enforce_rate_limit(request, "edu_import", limit=10, window_seconds=3600, key=access.user.id)
    name = (file.filename or "").lower()
    image_exts = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif")
    allowed_exts = (".pdf", ".docx", ".txt", ".md") + image_exts
    if not name.endswith(allowed_exts):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Qabul qilinadigan formatlar: PDF, Word, TXT, rasm (JPG, PNG, WebP)"
        )
    data = await _read_limited(file, MAX_IMPORT)

    is_image = name.endswith(image_exts)
    lines: list[str] = []
    if is_image:
        # Images go straight to AI vision
        pass
    else:
        try:
            if name.endswith(".pdf"):
                lines = (await run_in_threadpool(parsing.extract_pdf, data))[0]
            elif name.endswith((".txt", ".md")):
                lines = (await run_in_threadpool(parsing.extract_text_file, data))[0]
            else:
                lines = (await run_in_threadpool(parsing.extract_document, data))[0]
        except ValueError as exc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Faylni o'qib bo'lmadi") from exc

    client = get_ai_client()
    blocks = extraction.split_blocks(lines) if lines else []
    drafts: list[dict] = []
    if blocks:
        for block in blocks[:MAX_QUESTIONS]:
            d = extraction.extract_question(block)
            if extraction.needs_ai_assist(d):
                ai = await client.structure_block(parsing.numbered_text(lines, [n for n, _ in block["lines"]]))
                if ai:
                    d = extraction.apply_ai_result(d, ai)
            drafts.append(d)
    else:
        # Text-based AI extraction
        if lines:
            drafts = (await _ai_extract_all(client, lines))[:MAX_QUESTIONS]
        # Image / scanned PDF fallback: AI vision
        if not drafts and is_image:
            mime_ext = "." + name.rsplit(".", 1)[-1]
            mime_map = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
                        ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp"}
            mime = mime_map.get(mime_ext, "image/jpeg")
            vision_items = await client.extract_questions_from_image(data, mime)
            drafts = _vision_to_drafts(vision_items)[:MAX_QUESTIONS]
        if not drafts and name.endswith(".pdf") and not lines:
            vision_items = await client.extract_questions_from_image(data, "application/pdf")
            drafts = _vision_to_drafts(vision_items)[:MAX_QUESTIONS]

    if not drafts:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Fayldan savol topilmadi. Savollar «1.» yoki «1)» bilan raqamlanishi, "
            "variantlar «A)» ko'rinishida bo'lishi kerak. "
            "Rasm yuklagan bo'lsangiz, rasmda savollar aniq ko'rinishi kerak.",
        )
    questions: list[QuestionIn] = []
    flagged: list[dict] = []
    seen: set[str] = set()
    for d in drafts:
        q, reasons = _draft_to_question(d)
        if q is None:
            continue
        h = validation.content_hash(q.prompt)
        if h in seen:
            reasons.append("Takroriy savol")
        seen.add(h)
        if reasons:
            flagged.append({"index": len(questions), "reasons": sorted(set(reasons))})
        questions.append(q)
    audit(db, access.user.id, "education.test.import", "center", access.center.id, questions=len(questions))
    await db.commit()
    return ImportDraftOut(questions=questions, flagged=flagged, filename=file.filename or "")


@router.post("/centers/{center_id}/tests/generate", response_model=ImportDraftOut)
async def generate_questions(body: GenerateIn, request: Request, access: ContentAccess, db: DbSession) -> ImportDraftOut:
    """AI-written draft questions for the builder. Always flagged for review."""
    await entitlements.require_feature(db, access, "ai_import")
    await enforce_rate_limit(request, "edu_generate", limit=10, window_seconds=3600, key=access.user.id)
    items = await get_ai_client().generate_questions(body.topic, body.count, body.difficulty)
    if not items:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "AI hozir mavjud emas (kalit sozlanmagan yoki xizmat javob bermadi)")
    questions: list[QuestionIn] = []
    for it in items[: body.count]:
        options = {k: str(v).strip() for k, v in (it.get("options") or {}).items() if k in "ABCD" and str(v).strip()}
        answer = str(it.get("answer") or "").strip().upper()
        prompt = str(it.get("prompt") or "").strip()
        if not prompt or len(options) < 2 or answer not in options:
            continue  # malformed AI output is dropped, never guessed at
        questions.append(QuestionIn(type="mcq", prompt=prompt[:5000], options=options, answer=answer,
                                    explanation_uz=(str(it.get("explanation") or "")[:4000] or None)))
    if not questions:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "AI yaroqli savol qaytarmadi, qayta urinib ko'ring")
    audit(db, access.user.id, "education.test.ai_generate", "center", access.center.id, questions=len(questions))
    await db.commit()
    return ImportDraftOut(questions=questions, flagged=[{"index": i, "reasons": ["AI yozgan: to'g'riligini tekshiring"]} for i in range(len(questions))], filename="")


# ----------------------------------------------------------------- question bank
@router.get("/centers/{center_id}/question-bank", response_model=BankPage)
async def question_bank(
    access: StaffAccess, db: DbSession,
    q: Optional[str] = Query(None, max_length=100), domain: Optional[str] = Query(None, max_length=64),
    limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0),
) -> BankPage:
    """Questions of the platform's *free* published tests. Paid content and other
    centers' tests are never listed."""
    where = [Test.status == "published", Test.price_type == "free"]
    if q:
        where.append(func.lower(Question.prompt).like(f"%{q.strip().lower()}%"))
    if domain:
        where.append(Question.domain == domain)
    join = (Question.module_id == Module.id)
    base = select(Question).join(Module, join).join(Test, Test.id == Module.test_id).where(*where)
    total = (await db.execute(select(func.count()).select_from(base.subquery()))).scalar_one()
    rows = (await db.execute(base.order_by(Question.id).offset(offset).limit(limit))).scalars().all()
    return BankPage(
        total=total, limit=limit, offset=offset,
        items=[BankQuestionOut(id=r.id, type=r.type, prompt=r.prompt, passage=r.passage, options=r.options or {}, answer=r.answer, domain=r.domain, explanation_uz=r.explanation_uz) for r in rows],
    )


# --------------------------------------------------------------------- analytics
def _avg(values: list[float]) -> Optional[float]:
    return round(sum(values) / len(values), 1) if values else None


@router.get("/centers/{center_id}/analytics", response_model=AnalyticsOut)
async def analytics(access: StaffAccess, db: DbSession, days: int = Query(30, ge=7, le=365)) -> AnalyticsOut:
    await entitlements.require_feature(db, access, "analytics", write=False)
    cid = access.center.id
    since = utcnow() - timedelta(days=days)
    visible = await visible_student_ids(db, access)
    where = [CenterAttempt.center_id == cid, CenterAttempt.status == "submitted", CenterAttempt.submitted_at >= since]
    if visible is not None:
        where.append(CenterAttempt.user_id.in_(visible or {""}))
    rows = (
        await db.execute(select(CenterAttempt, CenterTest).join(CenterTest, CenterTest.id == CenterAttempt.center_test_id).where(*where).order_by(CenterAttempt.submitted_at).limit(5000))
    ).all()

    pcts = [a.percentage or 0.0 for a, _ in rows]
    # groups
    members = defaultdict(set)
    for gid, uid in (await db.execute(select(GroupStudent.group_id, GroupStudent.user_id).where(GroupStudent.center_id == cid))).all():
        members[gid].add(uid)
    gq = select(CenterGroup).where(CenterGroup.center_id == cid, CenterGroup.status == "active")
    if not access.is_full_scope:
        gq = gq.where(CenterGroup.teacher_id == access.user.id)
    group_avgs = []
    for g in (await db.execute(gq)).scalars():
        vals = [a.percentage or 0.0 for a, _ in rows if a.user_id in members[g.id]]
        if vals:
            group_avgs.append({"group": g.name, "average": _avg(vals), "attempts": len(vals)})
    # tests / subjects
    by_test: dict[str, list] = defaultdict(list)
    by_subject: dict[str, list] = defaultdict(list)
    for a, t in rows:
        by_test[t.id].append((a, t))
        by_subject[t.subject or "Fan ko'rsatilmagan"].append(a.percentage or 0.0)
    test_avgs = [
        {"test": items[0][1].title, "average": _avg([a.percentage or 0.0 for a, _ in items]), "attempts": len(items),
         "pass_rate": round(100 * sum((a.percentage or 0) >= t.passing_score for a, t in items) / len(items), 1)}
        for items in by_test.values()
    ]
    test_avgs.sort(key=lambda x: -x["attempts"])
    # trend per day
    per_day: dict[str, list] = defaultdict(list)
    for a, _ in rows:
        per_day[a.submitted_at.date().isoformat()].append(a.percentage or 0.0)
    trend = [{"date": d, "attempts": len(v), "average": _avg(v)} for d, v in sorted(per_day.items())]
    # distribution
    labels = ["0-19", "20-39", "40-59", "60-79", "80-100"]
    counts = [0] * 5
    for p in pcts:
        counts[min(4, int(p // 20))] += 1
    # hardest questions across the most-attempted tests
    hardest: list[dict] = []
    for items in sorted(by_test.values(), key=len, reverse=True)[:10]:
        ct = items[0][1]
        qs = (await db.execute(select(Question).join(Module, Module.id == Question.module_id).where(Module.test_id == ct.test_id))).scalars().all()
        for question in qs:
            given = [(a.answers or {}).get(question.id) for a, _ in items]
            answered = [g for g in given if g not in (None, "")]
            if len(items) >= 3:
                from app.api.v1.endpoints.education_tests import is_correct

                ok = sum(is_correct(question, g) for g in given)
                hardest.append({"test": ct.title, "prompt": question.prompt[:140], "correct_rate": round(100 * ok / len(items), 1), "answered": len(answered)})
    hardest.sort(key=lambda x: x["correct_rate"])
    # completion rate over published tests
    pairs = done = 0
    for ct in (await db.execute(select(CenterTest).where(CenterTest.center_id == cid, CenterTest.status == "published").limit(100))).scalars():
        who = await assigned_user_ids(db, ct)
        if visible is not None:
            who &= visible
        if not who:
            continue
        finished = set((await db.execute(select(CenterAttempt.user_id).where(CenterAttempt.center_test_id == ct.id, CenterAttempt.status == "submitted"))).scalars())
        pairs += len(who)
        done += len(who & finished)
    return AnalyticsOut(
        group_averages=sorted(group_avgs, key=lambda x: -(x["average"] or 0)),
        test_averages=test_avgs[:10],
        subject_performance=sorted(({"subject": s, "average": _avg(v), "attempts": len(v)} for s, v in by_subject.items()), key=lambda x: -(x["average"] or 0)),
        trend=trend, distribution=[{"label": l, "count": c} for l, c in zip(labels, counts)],
        hardest_questions=hardest[:8], completion_rate=round(100 * done / pairs, 1) if pairs else None, center_average=_avg(pcts),
    )


# ------------------------------------------------------------------------ export
def _safe_cell(value):
    """Spreadsheet formula injection guard: a cell starting with = + - @ is text."""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


_FONT = None


def _pdf_font() -> str:
    global _FONT
    if _FONT:
        return _FONT
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf"):
        if Path(path).exists():
            pdfmetrics.registerFont(TTFont("EduSans", path))
            _FONT = "EduSans"
            return _FONT
    _FONT = "Helvetica"
    return _FONT


def _pdf_text(value) -> str:
    return str(value).replace("ʻ", "'").replace("‘", "'").replace("’", "'").replace("ʼ", "'")


@router.get("/centers/{center_id}/results/export")
async def export_results(
    access: StaffAccess, db: DbSession,
    format: str = Query("xlsx", pattern="^(xlsx|pdf)$"),
    group_id: Optional[str] = None, test_id: Optional[str] = None, user_id: Optional[str] = None,
    subject: Optional[str] = Query(None, max_length=64),
    date_from: Optional[datetime] = None, date_to: Optional[datetime] = None,
) -> Response:
    await entitlements.require_feature(db, access, "export", write=False)
    page = await list_results(access, db, group_id=group_id, test_id=test_id, user_id=user_id, subject=subject,
                              date_from=date_from, date_to=date_to, limit=5000, offset=0)
    head = ["O'quvchi", "Guruh", "Test", "Natija (%)", "To'g'ri", "Noto'g'ri", "Jami", "Vaqt (daqiqa)", "Topshirilgan"]
    table = [
        [r.student_name or "", ", ".join(r.groups), r.test_title, r.percentage, r.correct, r.incorrect, r.total,
         round((r.duration_seconds or 0) / 60, 1), r.submitted_at.strftime("%Y-%m-%d %H:%M")]
        for r in page.items
    ]
    audit(db, access.user.id, "education.results.export", "center", access.center.id, format=format, rows=len(table))
    await db.commit()
    fname = re.sub(r"[^A-Za-z0-9_-]+", "_", access.center.name)[:40] or "markaz"
    if format == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Font

        wb = Workbook()
        ws = wb.active
        ws.title = "Natijalar"
        ws.append(head)
        for c in ws[1]:
            c.font = Font(bold=True)
        for row in table:
            ws.append([_safe_cell(v) for v in row])
        s = page.summary
        ws2 = wb.create_sheet("Xulosa")
        for line in (["Urinishlar", s.attempts], ["O'rtacha (%)", s.average_percentage], ["Eng yuqori (%)", s.highest], ["Eng past (%)", s.lowest], ["O'tganlar ulushi (%)", s.pass_rate]):
            ws2.append(line)
        buf = io.BytesIO()
        wb.save(buf)
        return Response(buf.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        headers={"Content-Disposition": f'attachment; filename="{fname}_natijalar.xlsx"'})

    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    font = _pdf_font()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    styles = getSampleStyleSheet()
    title = styles["Title"].clone("t", fontName=font)
    normal = styles["Normal"].clone("n", fontName=font, fontSize=9)
    s = page.summary
    story = [Paragraph(_pdf_text(f"{access.center.name} - natijalar"), title),
             Paragraph(_pdf_text(f"Urinishlar: {s.attempts}  |  O'rtacha: {s.average_percentage}%  |  Eng yuqori: {s.highest}%  |  Eng past: {s.lowest}%"), normal), Spacer(1, 10)]
    data = [[_pdf_text(h) for h in head]] + [[_pdf_text(c) for c in r] for r in table]
    t = Table(data, repeatRows=1)
    t.setStyle(TableStyle([("FONTNAME", (0, 0), (-1, -1), font), ("FONTSIZE", (0, 0), (-1, -1), 8),
                           ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EC4899")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                           ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F6FF")]),
                           ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#CBD5E1")), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    story.append(t)
    doc.build(story)
    return Response(buf.getvalue(), media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{fname}_natijalar.pdf"'})


