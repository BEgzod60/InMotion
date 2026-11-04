"""In-app notifications. Callers pass their own session and commit with the
rest of their unit of work, so a notification can never exist for a change
that was rolled back."""

from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification


def notify(
    db: AsyncSession,
    user_id: str,
    type: str,
    title: str,
    message: str = "",
    *,
    related_type: Optional[str] = None,
    related_id: Optional[str] = None,
    action_url: Optional[str] = None,
    params: Optional[dict] = None,
) -> Notification:
    item = Notification(
        user_id=user_id,
        type=type,
        title=title[:255],
        message=message,
        related_type=related_type,
        related_id=related_id,
        action_url=action_url,
        params=params,
    )
    db.add(item)
    return item
