from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select

from app.api.deps import AdminOrEditor, DbSession
from app.models.question_import import ImportDraftQuestion, QuestionImport
from app.models.test import Module, Test
from app.schemas.imports import (
    ConfirmImportOut,
    DraftQuestionOut,
    DraftQuestionUpdate,
    QuestionImportDetailOut,
    QuestionImportOut,
)
from app.services import settings_service
from app.services.ai_import import service as ai_import_service
from app.worker.queue import enqueue

router = APIRouter(prefix="/admin/imports", tags=["admin-imports"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB — a question-bank file has no business being bigger


@router.post("", response_model=QuestionImportDetailOut, status_code=status.HTTP_201_CREATED)
async def upload_import(
    user: AdminOrEditor,
    db: DbSession,
    test_id: str = Form(...),
    module_id: Optional[str] = Form(None),
    file: UploadFile = File(...),  # noqa: B008 — required FastAPI pattern for upload params
) -> QuestionImportDetailOut:
    if not file.filename or not file.filename.lower().endswith(
        (".docx", ".pdf", ".txt", ".md", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif")
    ):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Qabul qilinadigan formatlar: PDF, Word, TXT, rasm (JPG, PNG, WebP, GIF, BMP)"
        )

    test = await db.get(Test, test_id)
    if test is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")

    if module_id:
        module = await db.get(Module, module_id)
        if module is None or module.test_id != test_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Modul topilmadi")

    # Read one byte past the limit so an oversized upload is rejected without
    # ever holding the whole body in memory.
    file_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Fayl juda katta")

    try:
        question_import = await ai_import_service.import_docx(
            db,
            test_id=test_id,
            module_id=module_id,
            uploaded_by=user.id,
            filename=file.filename,
            file_bytes=file_bytes,
        )
    except ValueError as exc:  # unreadable / text-less PDF
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    await settings_service.log_action(
        db,
        actor_id=user.id,
        action="import.upload",
        target_type="question_import",
        target_id=question_import.id,
        after={"filename": question_import.original_filename, "status": question_import.status},
    )
    return await _with_drafts(db, question_import.id)


async def _with_drafts(db: DbSession, import_id: str) -> QuestionImportDetailOut:
    question_import = await db.get(QuestionImport, import_id)
    if question_import is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Import topilmadi")
    # Flagged drafts sort first, matching tech spec's review-screen order.
    result = await db.execute(
        select(ImportDraftQuestion)
        .where(ImportDraftQuestion.import_id == import_id)
        .order_by(ImportDraftQuestion.flagged.desc(), ImportDraftQuestion.order)
    )
    drafts = [DraftQuestionOut.model_validate(d) for d in result.scalars().all()]
    return QuestionImportDetailOut(
        **QuestionImportOut.model_validate(question_import).model_dump(), drafts=drafts
    )


@router.get("", response_model=list[QuestionImportOut])
async def list_imports(
    user: AdminOrEditor, db: DbSession, test_id: Optional[str] = None
) -> list[QuestionImport]:
    stmt = select(QuestionImport).order_by(QuestionImport.created_at.desc())
    if test_id:
        stmt = stmt.where(QuestionImport.test_id == test_id)
    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.get("/{import_id}", response_model=QuestionImportDetailOut)
async def get_import(import_id: str, user: AdminOrEditor, db: DbSession) -> QuestionImportDetailOut:
    return await _with_drafts(db, import_id)


@router.patch("/{import_id}/drafts/{draft_id}", response_model=DraftQuestionOut)
async def update_draft(
    import_id: str,
    draft_id: str,
    payload: DraftQuestionUpdate,
    user: AdminOrEditor,
    db: DbSession,
) -> ImportDraftQuestion:
    draft = await db.get(ImportDraftQuestion, draft_id)
    if draft is None or draft.import_id != import_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Qoralama savol topilmadi")
    if draft.status == "confirmed":
        raise HTTPException(status.HTTP_409_CONFLICT, "Tasdiqlangan savolni bu yerda tahrirlab bo'lmaydi")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(draft, field, value)
    draft.source = "manual"

    # Re-validate after a manual fix so a corrected draft loses its flag.
    from app.services.ai_import.validation import validate_draft

    flagged, reasons, _hash = validate_draft(
        {
            "type": draft.type,
            "prompt": draft.prompt,
            "options": draft.options,
            "answer": draft.answer,
        },
        set(),  # duplicate re-check against the rest of the file is skipped on edit
    )
    draft.flagged = flagged
    draft.flag_reasons = reasons

    await db.commit()
    await db.refresh(draft)
    return draft


@router.post("/{import_id}/drafts/{draft_id}/reject", response_model=DraftQuestionOut)
async def reject_draft(
    import_id: str, draft_id: str, user: AdminOrEditor, db: DbSession
) -> ImportDraftQuestion:
    draft = await db.get(ImportDraftQuestion, draft_id)
    if draft is None or draft.import_id != import_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Qoralama savol topilmadi")
    draft.status = "rejected"
    await db.commit()
    await db.refresh(draft)
    return draft


@router.post("/{import_id}/confirm", response_model=ConfirmImportOut)
async def confirm_import(import_id: str, user: AdminOrEditor, db: DbSession) -> ConfirmImportOut:
    try:
        created_ids = await ai_import_service.confirm_import(db, import_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    await settings_service.log_action(
        db,
        actor_id=user.id,
        action="import.confirm",
        target_type="question_import",
        target_id=import_id,
        after={"created_question_ids": created_ids},
    )

    for question_id in created_ids:
        await enqueue("generate_explanation", question_id)

    return ConfirmImportOut(created_question_ids=created_ids)
