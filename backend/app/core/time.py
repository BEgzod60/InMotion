from datetime import datetime, timedelta, timezone


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_aware(dt: datetime) -> datetime:
    """SQLite drops tzinfo on round-trip, so a `deadline` read back from the
    DB can come back naive even though it was stored as UTC. Postgres keeps
    it aware. Normalize before comparing/subtracting."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


# Uzbekistan has no daylight saving, so a fixed offset is exact and needs no tz database.
TASHKENT = timezone(timedelta(hours=5))


def tashkent_text(dt: datetime) -> str:
    """'03.11.2026 14:30' in Tashkent time, for notification texts."""
    return as_aware(dt).astimezone(TASHKENT).strftime("%d.%m.%Y %H:%M")
