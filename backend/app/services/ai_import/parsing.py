"""Local parsing (no AI) — tech spec: ".docx → markdown"-equivalent step
that turns the uploaded file into plain, line-numbered text so the rest of
the pipeline (regex extraction, then optional AI assist) has something cheap
and deterministic to work with.

Uses `python-docx` instead of shelling out to `pandoc`, so there's no
external binary dependency.

Figures and equations: inline images become `[IMG_n]` placeholders with the
bytes stored via `app.services.media`, and Word's native equations (OMML)
become `[FORMULA]` markers. We deliberately do **not** guess at an
OMML→LaTeX conversion — a silently mangled formula is worse than a flagged
one, so any line carrying a formula marks its question for human review
(tech spec: "Muammoli savollar sariq belgi oladi"). The editor then types
the LaTeX, which renders through KaTeX on the student side.
"""

from io import BytesIO
from typing import Optional

from docx import Document
from docx.oxml.ns import qn
from pypdf import PdfReader

from app.services.media import store_image

FORMULA_MARKER = "[FORMULA]"


def _paragraph_text(paragraph, document, images: list) -> str:
    """Paragraph text plus markers for anything python-docx's `.text` drops:
    inline images and OMML equations."""
    parts: list = []

    for child in paragraph._p.iter():
        tag = child.tag

        if tag == qn("w:t"):
            parts.append(child.text or "")

        elif tag in (qn("m:oMath"), qn("m:oMathPara")):
            # Only mark the outermost equation, not every nested node.
            if not any(p is child for p in parts):
                parts.append(FORMULA_MARKER)

        elif tag == qn("a:blip"):
            rel_id = child.get(qn("r:embed"))
            url = _store_related_image(document, rel_id)
            if url:
                images.append(url)
                parts.append(f"[IMG_{len(images)}]")

    # The OMML branch above can append duplicates when equations nest; collapse
    # runs of consecutive markers.
    text = "".join(str(p) for p in parts)
    while FORMULA_MARKER + FORMULA_MARKER in text:
        text = text.replace(FORMULA_MARKER + FORMULA_MARKER, FORMULA_MARKER)
    return text.strip()


def _store_related_image(document, rel_id: Optional[str]) -> Optional[str]:
    if not rel_id:
        return None
    try:
        part = document.part.related_parts[rel_id]
    except KeyError:
        return None
    return store_image(part.blob, part.partname)


def extract_document(file_bytes: bytes) -> tuple:
    """Returns (lines, images).

    1-based index into `lines` is what the rest of the pipeline calls a
    "line number" (tech spec's token-optimization scheme: "har qator
    raqamlanadi (L12: ...)"). `images` is ordered to match the `[IMG_n]`
    placeholders embedded in the text.
    """
    document = Document(BytesIO(file_bytes))
    images: list = []
    lines: list = []

    for paragraph in document.paragraphs:
        text = _paragraph_text(paragraph, document, images)
        if text:
            lines.append(text)

    # Questions laid out in tables are common in question banks.
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                for paragraph in cell.paragraphs:
                    text = _paragraph_text(paragraph, document, images)
                    if text:
                        lines.append(text)

    return lines, images


def extract_pdf(file_bytes: bytes) -> tuple:
    """Returns (lines, images) like `extract_document`, from a text PDF.

    Only the text layer is read; figures are not extracted, so a question
    that depends on a picture is left for the editor to complete in the
    review screen. A scanned PDF has no text layer at all — that case
    returns empty lines so the caller can fall back to AI vision.
    """
    try:
        reader = PdfReader(BytesIO(file_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
    except Exception as exc:  # noqa: BLE001 — pypdf raises many unrelated types on bad files
        raise ValueError("PDF faylni o'qib bo'lmadi (buzilgan yoki parol bilan himoyalangan)") from exc

    lines = [line.strip() for page in pages for line in page.splitlines() if line.strip()]
    # Don't raise on empty — let the caller try AI vision for scanned PDFs
    return lines, []


def extract_pdf_page_images(file_bytes: bytes) -> list:
    """Extract page images from a PDF for AI vision processing.
    Returns a list of (image_bytes, mime_type) tuples — one per page."""
    try:
        reader = PdfReader(BytesIO(file_bytes))
    except Exception:
        return []

    page_images = []
    for page in reader.pages:
        # Try to extract embedded images from the page
        if "/XObject" in (page.get("/Resources") or {}):
            x_objects = page["/Resources"]["/XObject"].get_object()
            for obj_name in x_objects:
                x_obj = x_objects[obj_name].get_object()
                if x_obj.get("/Subtype") == "/Image":
                    try:
                        data = x_obj.get_data()
                        # Determine image format
                        filt = x_obj.get("/Filter", "")
                        if filt == "/DCTDecode":
                            page_images.append((data, "image/jpeg"))
                        elif filt == "/FlateDecode":
                            # Raw pixel data — skip, too complex without PIL
                            pass
                        elif filt == "/JPXDecode":
                            page_images.append((data, "image/jp2"))
                    except Exception:
                        pass
    return page_images


def extract_text_file(file_bytes: bytes) -> tuple:
    """Extract lines from a plain text file (.txt, .md, etc.)."""
    for encoding in ("utf-8", "utf-8-sig", "cp1251", "latin-1"):
        try:
            text = file_bytes.decode(encoding)
            break
        except (UnicodeDecodeError, ValueError):
            continue
    else:
        text = file_bytes.decode("utf-8", errors="replace")

    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return lines, []


def extract_lines(file_bytes: bytes) -> list:
    """Text-only convenience wrapper (figures are dropped)."""
    return extract_document(file_bytes)[0]


def numbered_text(lines: list, line_numbers: list) -> str:
    """Renders a subset of lines as "L{n}: {text}" — the compact format sent
    to the AI-assist step so the model returns line ranges instead of
    rewriting question text (tech spec: "model faqat qator raqamlarini
    qaytaradi")."""
    return "\n".join(f"L{n}: {lines[n - 1]}" for n in line_numbers if 1 <= n <= len(lines))
