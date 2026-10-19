from io import BytesIO

import pytest
from docx import Document

from app.services.ai_import import extraction, validation


def _make_docx(paragraphs: list) -> bytes:
    doc = Document()
    for text in paragraphs:
        doc.add_paragraph(text)
    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()


SAMPLE_PARAGRAPHS = [
    "1. What is 2 + 2?",
    "A) 1",
    "B) 2",
    "C) 4",
    "D) 8",
    "Javob: C",
    "2. Fill in the blank: the capital of France is ____.",
    "A) London",
    "B) Paris",
    "C) Rome",
    "D) Berlin",
    "Javob: B",
    "3. What is half of 8?",
    "Javob: 4",
    "4. This question has only two options and no answer key.",
    "A) one",
    "B) two",
]


def test_extraction_parses_clean_mcq_and_spr_questions():
    blocks = extraction.split_blocks(SAMPLE_PARAGRAPHS)
    assert len(blocks) == 4

    q1 = extraction.extract_question(blocks[0])
    assert q1["type"] == "mcq"
    assert q1["options"] == {"A": "1", "B": "2", "C": "4", "D": "8"}
    assert q1["answer"] == "C"
    assert not extraction.needs_ai_assist(q1)

    q3 = extraction.extract_question(blocks[2])
    assert q3["type"] == "spr"
    assert q3["answer"] == "4"
    assert not extraction.needs_ai_assist(q3)

    q4 = extraction.extract_question(blocks[3])
    assert extraction.needs_ai_assist(q4)  # no answer key found


def test_validation_flags_missing_answer_and_duplicate():
    blocks = extraction.split_blocks(SAMPLE_PARAGRAPHS)
    drafts = [extraction.extract_question(b) for b in blocks]

    seen: set = set()
    results = []
    for d in drafts:
        flagged, reasons, chash = validation.validate_draft(d, seen)
        if chash:
            seen.add(chash)
        results.append((flagged, reasons))

    assert results[0][0] is False  # clean MCQ
    assert results[2][0] is False  # clean SPR
    assert results[3][0] is True  # missing answer key
    assert "Javob kaliti topilmadi" in results[3][1]

    # a duplicate of question 1's prompt should be flagged as a repeat
    dup_flagged, dup_reasons, _ = validation.validate_draft(drafts[0], seen)
    assert dup_flagged is True
    assert any("Takroriy" in r for r in dup_reasons)


@pytest.mark.asyncio
async def test_upload_review_and_confirm_flow(client):
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "import-editor"})
    token = login.json()["access_token"]
    from app.core.database import AsyncSessionLocal
    from app.models.user import User

    async with AsyncSessionLocal() as db:
        user = await db.get(User, login.json()["user"]["id"])
        user.role = "content_editor"
        await db.commit()

    headers = {"Authorization": f"Bearer {token}"}

    test_resp = await client.post(
        "/api/v1/admin/tests", headers=headers, json={"name": "Import Test"}
    )
    test_id = test_resp.json()["id"]
    module_resp = await client.post(
        f"/api/v1/admin/tests/{test_id}/modules",
        headers=headers,
        json={"section": "math", "stage": 1, "difficulty": "base", "duration_seconds": 600},
    )
    module_id = module_resp.json()["id"]

    docx_bytes = _make_docx(SAMPLE_PARAGRAPHS)
    upload = await client.post(
        "/api/v1/admin/imports",
        headers=headers,
        data={"test_id": test_id, "module_id": module_id},
        files={"file": ("questions.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert upload.status_code == 201
    body = upload.json()
    assert body["status"] == "parsed"
    assert len(body["drafts"]) == 4
    # flagged drafts sort first
    assert body["drafts"][0]["flagged"] is True
    import_id = body["id"]
    flagged_draft = body["drafts"][0]

    # re-uploading the identical file is a cache hit, not a re-parse
    upload_again = await client.post(
        "/api/v1/admin/imports",
        headers=headers,
        data={"test_id": test_id, "module_id": module_id},
        files={"file": ("questions.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert upload_again.json()["id"] == import_id

    # fix the flagged draft manually
    fixed = await client.patch(
        f"/api/v1/admin/imports/{import_id}/drafts/{flagged_draft['id']}",
        headers=headers,
        json={"type": "spr", "answer": "5"},
    )
    assert fixed.status_code == 200
    assert fixed.json()["flagged"] is False
    assert fixed.json()["source"] == "manual"

    # reject one of the clean questions instead of importing it
    clean_draft = next(d for d in body["drafts"] if not d["flagged"])
    rejected = await client.post(
        f"/api/v1/admin/imports/{import_id}/drafts/{clean_draft['id']}/reject", headers=headers
    )
    assert rejected.json()["status"] == "rejected"

    confirm = await client.post(f"/api/v1/admin/imports/{import_id}/confirm", headers=headers)
    assert confirm.status_code == 200
    created_ids = confirm.json()["created_question_ids"]
    assert len(created_ids) == 3  # 4 drafts minus the 1 rejected

    # confirming twice is rejected
    again = await client.post(f"/api/v1/admin/imports/{import_id}/confirm", headers=headers)
    assert again.status_code == 409

    # explanations were generated (inline fallback — no Redis in this test env)
    modules_resp = await client.get(f"/api/v1/admin/tests/{test_id}/modules", headers=headers)
    assert any(m["id"] == module_id for m in modules_resp.json())

    questions_resp = await client.get(
        f"/api/v1/admin/modules/{module_id}/questions", headers=headers
    )
    questions = questions_resp.json()
    assert len(questions) == 3
    for q in questions:
        assert q["answer"]  # every confirmed question kept a real answer
        # the explanation worker job ran inline (no Redis in this test env)
        assert q["explanation_uz"] and "AI ulanmagan" in q["explanation_uz"]
