import pytest

from app.api.v1.endpoints import admin as admin_endpoints
from app.services.ai_import import parsing
from app.services.ai_import.ai_client import NullAIClient
from tests.test_admin import _make_admin


def _text_pdf(lines: list[str]) -> bytes:
    """Smallest valid one-page PDF whose text layer holds `lines`."""
    def esc(text: str) -> str:  # parentheses must be escaped inside a PDF string
        return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    body = "BT /F1 12 Tf 72 720 Td 14 TL " + " ".join(f"({esc(line)}) Tj T*" for line in lines) + " ET"
    objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        "/Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(body)} >>\nstream\n{body}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for i, obj in enumerate(objs, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{obj}\nendobj\n".encode()
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{o:010d} 00000 n \n" for o in offsets).encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    return out


def test_extract_pdf_reads_text_layer():
    lines, images = parsing.extract_pdf(_text_pdf(["1. What is 2 + 2?", "A) 3", "B) 4"]))
    assert lines == ["1. What is 2 + 2?", "A) 3", "B) 4"]
    assert images == []


def test_extract_pdf_rejects_garbage():
    with pytest.raises(ValueError):
        parsing.extract_pdf(b"not a pdf")


class _FakeClient:
    async def improve_question(self, question, mode):
        return {
            "prompt": "Improved?",
            "options": {"A": "x", "B": "y", "Z": "ignored"},
            "answer": "A",
            "explanation_uz": "Chunki.",
        }


@pytest.mark.asyncio
async def test_ai_improve_returns_suggestion(client, monkeypatch):
    monkeypatch.setattr(admin_endpoints, "get_ai_client", lambda: _FakeClient())
    headers = await _make_admin("ai-editor", "content_editor", client)
    resp = await client.post(
        "/api/v1/admin/questions/ai-improve", headers=headers, json={"prompt": "bad q", "type": "mcq"}
    )
    assert resp.status_code == 200
    assert resp.json()["prompt"] == "Improved?"
    assert resp.json()["options"] == {"A": "x", "B": "y"}


@pytest.mark.asyncio
async def test_ai_improve_without_key_is_503_and_students_are_refused(client, monkeypatch):
    monkeypatch.setattr(admin_endpoints, "get_ai_client", lambda: NullAIClient())
    headers = await _make_admin("ai-editor-2", "content_editor", client)
    resp = await client.post("/api/v1/admin/questions/ai-improve", headers=headers, json={"prompt": "q"})
    assert resp.status_code == 503

    student = await _make_admin("ai-student", "student", client)
    resp = await client.post("/api/v1/admin/questions/ai-improve", headers=student, json={"prompt": "q"})
    assert resp.status_code == 403


class _ExtractClient(NullAIClient):
    async def extract_questions(self, text):
        return [
            {
                "type": "mcq",
                "prompt": "Pick the verb.",
                "options": {"A": "run", "B": "red", "C": "tree", "D": "blue"},
                "answer": "",
            }
        ]


async def _upload_pdf(client, headers, pdf: bytes):
    test = await client.post("/api/v1/admin/tests", headers=headers, json={"name": "PDF import test"})
    return await client.post(
        "/api/v1/admin/imports",
        headers=headers,
        data={"test_id": test.json()["id"]},
        files={"file": ("bank.pdf", pdf, "application/pdf")},
    )


@pytest.mark.asyncio
async def test_pdf_without_numbering_falls_back_to_ai(client, monkeypatch):
    from app.services.ai_import import service

    monkeypatch.setattr(service, "get_ai_client", lambda: _ExtractClient())
    headers = await _make_admin("pdf-editor", "content_editor", client)
    resp = await _upload_pdf(client, headers, _text_pdf(["Pick the verb", "run red tree blue"]))
    assert resp.status_code == 201
    drafts = resp.json()["drafts"]
    assert len(drafts) == 1
    assert drafts[0]["source"] == "ai"
    assert drafts[0]["flagged"]  # no answer given → must be reviewed


@pytest.mark.asyncio
async def test_pdf_with_no_questions_is_a_clear_error_not_an_empty_import(client, monkeypatch):
    from app.services.ai_import import service

    monkeypatch.setattr(service, "get_ai_client", lambda: NullAIClient())
    headers = await _make_admin("pdf-editor-2", "content_editor", client)
    resp = await _upload_pdf(client, headers, _text_pdf(["Just a paragraph of prose."]))
    assert resp.status_code == 422
    assert "savol topilmadi" in resp.json()["detail"]
