from datetime import datetime, timezone


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_aware(dt: datetime) -> datetime:
    """SQLite drops tzinfo on round-trip, so a `deadline` read back from the
    DB can come back naive even though it was stored as UTC. Postgres keeps
    it aware. Normalize before comparing/subtracting."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
