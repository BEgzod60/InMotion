"""Automatic validation — tech spec: "JSON sxema: MCQ'da aynan 4 variant,
javob A-D ichida, SPR javobi son, takroriy savol yo'q (matn xeshi).
Muammoli savollar sariq belgi oladi."
"""

import hashlib
import re

SPR_ANSWER_RE = re.compile(r"^-?\d{1,5}(\.\d+)?$|^-?\d+/\d+$")


def content_hash(prompt: str) -> str:
    normalized = re.sub(r"\s+", " ", prompt.strip().lower())
    return hashlib.sha256(normalized.encode()).hexdigest()


def validate_draft(draft: dict, seen_hashes: set) -> tuple:
    """Returns (flagged: bool, reasons: list[str], content_hash: str)."""
    reasons: list[str] = []

    if not draft["prompt"]:
        reasons.append("Savol matni topilmadi")

    # Word equations aren't converted automatically — flag rather than ship a
    # question whose formula silently vanished.
    if "[FORMULA]" in (draft.get("prompt") or "") or "[FORMULA]" in (draft.get("passage") or ""):
        reasons.append("Word formulasi bor — LaTeX ko'rinishida qo'lda kiriting ($...$)")

    if draft["type"] == "mcq":
        if len(draft["options"]) != 4:
            reasons.append("4 ta variant topilmadi")
        if draft["answer"] not in {"A", "B", "C", "D"}:
            reasons.append("Javob kaliti A-D oralig'ida emas")
    else:
        if not draft["answer"]:
            reasons.append("Javob kaliti topilmadi")
        elif not SPR_ANSWER_RE.match(draft["answer"]):
            reasons.append("SPR javobi son/kasr formatida emas")
        if len(draft["answer"]) > 6:
            reasons.append("Javob 6 belgidan uzun")

    chash = content_hash(draft["prompt"]) if draft["prompt"] else ""
    if chash and chash in seen_hashes:
        reasons.append("Takroriy savol (bazada yoki shu faylda allaqachon bor)")

    return bool(reasons), reasons, chash
