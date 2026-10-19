"""Figures and equations are the whole point of a Math question bank — if
the importer drops them the content is unusable, so these lock in that they
either come through or get flagged, never silently vanish."""

import base64
from io import BytesIO

import pytest
from docx import Document
from docx.shared import Inches

from app.services.ai_import import parsing

# 1x1 transparent PNG
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _docx_with_image() -> bytes:
    doc = Document()
    doc.add_paragraph("1. The figure shows a triangle. What is its area?")
    paragraph = doc.add_paragraph()
    paragraph.add_run().add_picture(BytesIO(PNG), width=Inches(1))
    doc.add_paragraph("A) 6")
    doc.add_paragraph("B) 12")
    doc.add_paragraph("C) 18")
    doc.add_paragraph("D) 24")
    doc.add_paragraph("Javob: B")

    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_inline_images_become_placeholders_and_stored_files():
    lines, images = parsing.extract_document(_docx_with_image())

    assert len(images) == 1
    assert images[0].startswith("/api/media/questions/")
    assert any("[IMG_1]" in line for line in lines)

    # the bytes actually landed on disk, so the URL resolves
    from app.services.media import QUESTIONS_DIR

    filename = images[0].rsplit("/", 1)[-1]
    assert (QUESTIONS_DIR / filename).exists()


def test_same_image_is_stored_once():
    """Content-addressed storage: re-importing the same figure must not pile
    up duplicate files."""
    _, first = parsing.extract_document(_docx_with_image())
    _, second = parsing.extract_document(_docx_with_image())
    assert first == second


@pytest.mark.asyncio
async def test_imported_question_carries_its_figure_through_to_the_student(client):
    from app.core.database import AsyncSessionLocal
    from app.models.user import User

    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "media-editor"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    async with AsyncSessionLocal() as db:
        user = await db.get(User, login.json()["user"]["id"])
        user.role = "admin"
        await db.commit()

    test_id = (
        await client.post("/api/v1/admin/tests", headers=headers, json={"name": "Figure test"})
    ).json()["id"]
    module_id = (
        await client.post(
            f"/api/v1/admin/tests/{test_id}/modules",
            headers=headers,
            json={"section": "math", "stage": 1, "difficulty": "base", "duration_seconds": 600},
        )
    ).json()["id"]

    upload = await client.post(
        "/api/v1/admin/imports",
        headers=headers,
        data={"test_id": test_id, "module_id": module_id},
        files={
            "file": (
                "figures.docx",
                _docx_with_image(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert upload.status_code == 201
    draft = upload.json()["drafts"][0]
    assert draft["images"], "figure should be attached to the draft"
    assert "[IMG_1]" in draft["prompt"] or "[IMG_1]" in draft["raw_text"]

    confirm = await client.post(
        f"/api/v1/admin/imports/{upload.json()['id']}/confirm", headers=headers
    )
    assert confirm.status_code == 200

    questions = (
        await client.get(f"/api/v1/admin/modules/{module_id}/questions", headers=headers)
    ).json()
    assert questions[0]["images"], "figure should survive into the question bank"


def test_word_equations_are_flagged_not_dropped():
    """We don't guess at OMML→LaTeX; the question gets flagged so an editor
    types the LaTeX instead of shipping a formula-shaped hole."""
    from app.services.ai_import import extraction, validation

    lines = [
        "1. Solve [FORMULA] for x.",
        "A) 1",
        "B) 2",
        "C) 3",
        "D) 4",
        "Javob: C",
    ]
    block = extraction.split_blocks(lines)[0]
    draft = extraction.extract_question(block)

    flagged, reasons, _ = validation.validate_draft(draft, set())
    assert flagged is True
    assert any("formula" in r.lower() for r in reasons)
