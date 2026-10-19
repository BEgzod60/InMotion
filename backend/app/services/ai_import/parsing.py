"""Local parsing (no AI) — tech spec: ".docx → markdown"-equivalent step
that turns the uploaded file into plain, line-numbered text so the rest
of the pipeline (regex extraction, then optional AI assist) has something
cheap and deterministic to work with.

Uses `python-docx` instead of shelling out to `pandoc`, so this has no
external binary dependency. Word's native equation objects and images
aren't extracted (tech spec's "formulalar LaTeX'ga, rasmlar [IMG_n]"
behaviour) — out of scope for this MVP pass; a docx with an equation or
image in a question falls through to a flagged, manually-reviewed draft
instead of silently losing content.
"""

from io import BytesIO

from docx import Document


def extract_lines(file_bytes: bytes) -> list[str]:
    """Returns non-empty paragraph texts in document order. 1-based index
    into this list is what the rest of the pipeline calls a "line
    number" (matches tech spec's token-optimization scheme: "har qator
    raqamlanadi (L12: ...)").
    """
    document = Document(BytesIO(file_bytes))
    lines = []
    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if text:
            lines.append(text)
    return lines


def numbered_text(lines: list[str], line_numbers: list[int]) -> str:
    """Renders a subset of lines as "L{n}: {text}" — the compact format
    sent to the AI-assist step so the model returns line ranges instead
    of rewriting question text (tech spec: "model faqat qator
    raqamlarini qaytaradi").
    """
    return "\n".join(f"L{n}: {lines[n - 1]}" for n in line_numbers if 1 <= n <= len(lines))
