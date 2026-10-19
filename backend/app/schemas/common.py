from datetime import datetime, timezone
from typing import Annotated, Any

from pydantic import BeforeValidator


def _ensure_utc(value: Any) -> Any:
    """SQLite hands back naive datetimes even though we store UTC, and a
    naive ISO string is parsed as *local* time by browsers — which silently
    shifts every deadline by the client's UTC offset. Tagging naive values
    as UTC here keeps the API contract unambiguous.
    """
    if isinstance(value, datetime) and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


UtcDatetime = Annotated[datetime, BeforeValidator(_ensure_utc)]
