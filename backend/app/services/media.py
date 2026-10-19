"""Question figure storage.

Tech spec puts these in S3 under a `questions/` prefix, served to students
through short-lived presigned URLs. Until AWS credentials exist this writes
to a local `media/questions/` directory served by the API, which keeps the
import pipeline and the exam screen working end to end. `store_image` is the
single seam to swap for S3 — nothing else knows where bytes live.
"""

import hashlib
import mimetypes
from pathlib import Path
from typing import Optional

MEDIA_ROOT = Path(__file__).resolve().parents[2] / "media"
QUESTIONS_DIR = MEDIA_ROOT / "questions"

ALLOWED_SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".webp"}


def store_image(data: bytes, original_name: str) -> Optional[str]:
    """Writes the image and returns the URL path to serve it from.

    Content-addressed, so re-importing the same file doesn't pile up copies.
    """
    suffix = Path(original_name).suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        guessed = mimetypes.guess_extension(
            mimetypes.guess_type(original_name)[0] or ""
        )
        suffix = guessed if guessed in ALLOWED_SUFFIXES else None
    if not suffix:
        return None

    digest = hashlib.sha256(data).hexdigest()[:32]
    filename = f"{digest}{suffix}"

    QUESTIONS_DIR.mkdir(parents=True, exist_ok=True)
    path = QUESTIONS_DIR / filename
    if not path.exists():
        path.write_bytes(data)

    return f"/api/media/questions/{filename}"
