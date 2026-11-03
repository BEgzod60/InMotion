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


CENTERS_DIR = MEDIA_ROOT / "centers"
MAX_LOGO_BYTES = 2 * 1024 * 1024

# Content sniffing, not the client's filename or Content-Type: the bytes must
# really be a raster image. SVG is refused on purpose (it can carry scripts).
_MAGIC = (
    (b"\x89PNG\r\n\x1a\n", ".png"),
    (b"\xff\xd8\xff", ".jpg"),
    (b"GIF87a", ".gif"),
    (b"GIF89a", ".gif"),
)


def store_center_logo(data: bytes) -> Optional[str]:
    """Validates and stores an education-center logo; None if it is not a
    PNG/JPEG/GIF/WebP image or is too large."""
    if not data or len(data) > MAX_LOGO_BYTES:
        return None
    suffix = next((ext for magic, ext in _MAGIC if data.startswith(magic)), None)
    if suffix is None and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        suffix = ".webp"
    if suffix is None:
        return None

    filename = f"{hashlib.sha256(data).hexdigest()[:32]}{suffix}"
    CENTERS_DIR.mkdir(parents=True, exist_ok=True)
    path = CENTERS_DIR / filename
    if not path.exists():
        path.write_bytes(data)
    return f"/api/media/centers/{filename}"
