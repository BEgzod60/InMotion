"""Orchestrates the AI-import pipeline end to end — tech spec "Oqim":

1. Yuklash — file hash computed; a re-upload of the same bytes returns
   the cached `QuestionImport` instead of re-parsing.
2. Lokal parsing (AI'siz) — `parsing.extract_lines`.
3. Qoidaga asoslangan ajratish (AI'siz) — `extraction.split_blocks` +
   `extraction.extract_question`.
4. AI bilan tuzish — only for blocks the rule pass couldn't finish
   (`extraction.needs_ai_assist`), via the pluggable `AIClient`.
5. Avtomatik tekshiruv — `validation.validate_draft`; failures flag the
   draft instead of blocking the upload.
6. (Ko'rib chiqish ekrani and Bazaga yozish are the API layer —
   `app/api/v1/endpoints/admin_imports.py`.)
"""

import hashlib
import re
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.question_import import ImportDraftQuestion, QuestionImport
from app.models.test import Module, Question
from app.services.ai_import import extraction, parsing, validation
from app.services.ai_import.ai_client import NullAIClient, get_ai_client

IMG_PLACEHOLDER = re.compile(r"\[IMG_(\d+)\]")

# Supported image extensions for AI vision import
IMAGE_EXTS = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif")
MIME_MAP = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp",
    ".heic": "image/heic", ".heif": "image/heif",
}


def _is_image_file(filename: str) -> bool:
    return filename.lower().endswith(IMAGE_EXTS)


def _image_mime(filename: str) -> str:
    ext = "." + filename.rsplit(".", 1)[-1].lower()
    return MIME_MAP.get(ext, "image/jpeg")


async def _ai_extract_from_image(ai_client, image_bytes: bytes, mime_type: str) -> list:
    """Draft dicts read by the AI from an image (photo, screenshot, scanned PDF)."""
    items = await ai_client.extract_questions_from_image(image_bytes, mime_type)
    drafts: list = []
    for item in items or []:
        prompt = str(item.get("prompt") or "").strip()
        if not prompt:
            continue
        options = {k: str(v).strip() for k, v in (item.get("options") or {}).items() if k in "ABCD" and v}
        answer = str(item.get("answer") or "").strip()
        is_mcq = item.get("type") == "mcq" and len(options) >= 2
        drafts.append(
            {
                "source_lines": [],
                "raw_text": prompt,
                "type": "mcq" if is_mcq else "spr",
                "prompt": prompt,
                "passage": (item.get("passage") or None),
                "options": options if is_mcq else {},
                "answer": answer.upper() if is_mcq else answer,
                "domain": item.get("domain") or None,
                "source": "ai_vision",
            }
        )
    return drafts


def _localize_images(draft: dict, document_images: list) -> dict:
    """Rewrites document-wide `[IMG_n]` placeholders to per-question numbering
    and attaches just that question's figure URLs, so a question is portable
    on its own."""
    fields = ["prompt", "passage", "raw_text"]
    referenced: list = []

    for field in fields:
        for match in IMG_PLACEHOLDER.finditer(draft.get(field) or ""):
            index = int(match.group(1))
            if 1 <= index <= len(document_images) and index not in referenced:
                referenced.append(index)

    if not referenced:
        return {**draft, "images": []}

    renumber = {old: new for new, old in enumerate(referenced, start=1)}
    updated = dict(draft)
    for field in fields:
        value = updated.get(field)
        if value:
            updated[field] = IMG_PLACEHOLDER.sub(
                lambda m: f"[IMG_{renumber.get(int(m.group(1)), m.group(1))}]", value
            )
    updated["images"] = [document_images[i - 1] for i in referenced]
    return updated


async def _existing_content_hashes(db: AsyncSession, test_id: str) -> set:
    result = await db.execute(
        select(Question.prompt).join(Module, Module.id == Question.module_id).where(
            Module.test_id == test_id
        )
    )
    return {validation.content_hash(prompt) for prompt in result.scalars().all() if prompt}


# Roughly one prompt's worth of text; large files are sent in pieces.
AI_CHUNK_CHARS = 12000


async def _ai_extract_all(ai_client, lines: list) -> list:
    """Draft dicts (same shape as `extraction.extract_question`) read by the AI
    from the whole file. Empty when no AI is configured or it found nothing."""
    chunks: list = []
    current, size = [], 0
    for line in lines:
        if size + len(line) > AI_CHUNK_CHARS and current:
            chunks.append("\n".join(current))
            current, size = [], 0
        current.append(line)
        size += len(line) + 1
    if current:
        chunks.append("\n".join(current))

    drafts: list = []
    for chunk in chunks:
        items = await ai_client.extract_questions(chunk)
        for item in items or []:
            prompt = str(item.get("prompt") or "").strip()
            if not prompt:
                continue
            options = {k: str(v).strip() for k, v in (item.get("options") or {}).items() if k in "ABCD" and v}
            answer = str(item.get("answer") or "").strip()
            is_mcq = item.get("type") == "mcq" and len(options) >= 2
            drafts.append(
                {
                    "source_lines": [],
                    "raw_text": prompt,
                    "type": "mcq" if is_mcq else "spr",
                    "prompt": prompt,
                    "passage": (item.get("passage") or None),
                    "options": options if is_mcq else {},
                    "answer": answer.upper() if is_mcq else answer,
                    "domain": item.get("domain") or None,
                    "source": "ai",
                }
            )
    return drafts


async def import_docx(
    db: AsyncSession,
    *,
    test_id: str,
    module_id: Optional[str],
    uploaded_by: str,
    filename: str,
    file_bytes: bytes,
) -> QuestionImport:
    file_hash = hashlib.sha256(file_bytes).hexdigest()

    cached = (
        await db.execute(select(QuestionImport).where(QuestionImport.file_hash == file_hash))
    ).scalar_one_or_none()
    cached_has_drafts = False
    if cached is not None:
        cached_has_drafts = (
            await db.execute(
                select(ImportDraftQuestion.id).where(ImportDraftQuestion.import_id == cached.id).limit(1)
            )
        ).first() is not None

    # An earlier upload that produced nothing (unreadable layout) must not be
    # served from cache forever: re-run it on the same record.
    if cached is not None and cached_has_drafts:
        # Re-upload hit the cache (tech spec: same file → no re-parse), but
        # the caller may be binding it to a module for the first time —
        # e.g. it was uploaded once without picking a module yet. Don't
        # silently ignore that.
        if module_id and not cached.module_id and cached.status != "confirmed":
            cached.module_id = module_id
            await db.commit()
            await db.refresh(cached)
        return cached

    if filename.lower().endswith(".pdf"):
        lines, document_images = parsing.extract_pdf(file_bytes)
    elif filename.lower().endswith(".txt") or filename.lower().endswith(".md"):
        lines, document_images = parsing.extract_text_file(file_bytes)
    elif _is_image_file(filename):
        # Images go straight to AI vision — no text extraction
        lines, document_images = [], []
    else:
        lines, document_images = parsing.extract_document(file_bytes)
    blocks = extraction.split_blocks(lines) if lines else []
    ai_client = get_ai_client()

    # The numbering rules found nothing: let the AI read the whole file.
    ai_drafts: list = []
    if not blocks:
        # First try text-based AI extraction if we have lines
        if lines:
            ai_drafts = await _ai_extract_all(ai_client, lines)
        # If still nothing and it's an image — use AI vision
        if not ai_drafts and _is_image_file(filename):
            mime = _image_mime(filename)
            ai_drafts = await _ai_extract_from_image(ai_client, file_bytes, mime)
        # Scanned PDF fallback: no text found, try sending PDF page as image
        if not ai_drafts and filename.lower().endswith(".pdf") and not lines:
            ai_drafts = await _ai_extract_from_image(ai_client, file_bytes, "application/pdf")
        if not ai_drafts:
            preview = " | ".join(lines[:3])[:160] if lines else "(rasm fayl)"
            raise ValueError(
                "Fayldan savol topilmadi. Savollar «1.» yoki «1)» bilan raqamlanishi, "
                "variantlar «A)» ko'rinishida bo'lishi kerak"
                + ("" if not isinstance(ai_client, NullAIClient) else " (AI ulanmagan)")
                + f". Fayl boshi: «{preview}»"
            )

    existing_hashes = await _existing_content_hashes(db, test_id)
    seen_in_file: set = set()

    if cached is not None:
        question_import = cached
        question_import.test_id = test_id
        question_import.module_id = module_id
    else:
        question_import = QuestionImport(
            test_id=test_id,
            module_id=module_id,
            original_filename=filename,
            file_hash=file_hash,
            uploaded_by=uploaded_by,
            status="parsed",
        )
        db.add(question_import)
    await db.flush()

    prepared = [(order, extraction.extract_question(block), block) for order, block in enumerate(blocks, start=1)]
    prepared += [(order, draft, None) for order, draft in enumerate(ai_drafts, start=1)]

    for order, draft, block in prepared:
        if block is not None and extraction.needs_ai_assist(draft):
            line_numbers = [n for n, _ in block["lines"]]
            ai_result = await ai_client.structure_block(parsing.numbered_text(lines, line_numbers))
            if ai_result:
                draft = extraction.apply_ai_result(draft, ai_result)

        draft = _localize_images(draft, document_images)

        flagged, reasons, chash = validation.validate_draft(
            draft, existing_hashes | seen_in_file
        )
        if chash:
            seen_in_file.add(chash)

        db.add(
            ImportDraftQuestion(
                import_id=question_import.id,
                order=order,
                source_lines=draft["source_lines"],
                raw_text=draft["raw_text"],
                type=draft["type"],
                prompt=draft["prompt"],
                passage=draft.get("passage"),
                options=draft["options"],
                images=draft.get("images", []),
                answer=draft["answer"],
                domain=draft.get("domain"),
                difficulty=draft.get("difficulty"),
                flagged=flagged,
                flag_reasons=reasons,
                source=draft.get("source", "rule"),
            )
        )

    await db.commit()
    await db.refresh(question_import)
    return question_import


async def confirm_import(db: AsyncSession, import_id: str) -> list:
    """"Hammasini tasdiqlash" bosilgach, savollar bitta tranzaksiyada
    questions jadvaliga modulga biriktirib yoziladi" — rejected drafts
    are skipped; everything else (including still-flagged drafts the
    editor chose to confirm anyway) gets written.
    """
    question_import = await db.get(QuestionImport, import_id)
    if question_import is None:
        raise ValueError("Import topilmadi")
    if question_import.status == "confirmed":
        raise ValueError("Import allaqachon tasdiqlangan")
    if question_import.module_id is None:
        raise ValueError("Import hali modulga biriktirilmagan")

    drafts = (
        await db.execute(
            select(ImportDraftQuestion)
            .where(
                ImportDraftQuestion.import_id == import_id,
                ImportDraftQuestion.status != "rejected",
            )
            .order_by(ImportDraftQuestion.order)
        )
    ).scalars().all()

    max_order = (
        await db.execute(
            select(Question.order)
            .where(Question.module_id == question_import.module_id)
            .order_by(Question.order.desc())
            .limit(1)
        )
    ).scalar_one_or_none() or 0

    created_ids = []
    for offset, draft in enumerate(drafts, start=1):
        question = Question(
            module_id=question_import.module_id,
            order=max_order + offset,
            type=draft.type,
            passage=draft.passage,
            prompt=draft.prompt,
            options=draft.options,
            images=draft.images or [],
            answer=draft.answer,
            domain=draft.domain,
            difficulty=draft.difficulty,
        )
        db.add(question)
        await db.flush()
        draft.status = "confirmed"
        created_ids.append(question.id)

    question_import.status = "confirmed"
    await db.commit()
    return created_ids
