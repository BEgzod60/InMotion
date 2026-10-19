from typing import Any, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.app_setting import AppSetting
from app.models.audit_log import AuditLog

env_settings = get_settings()

# Keys an admin is allowed to override at runtime, and the env fallback
# each one reads from when no DB row exists yet.
TUNABLE_DEFAULTS: dict[str, Any] = {
    "rw_hard_threshold": env_settings.rw_hard_threshold,
    "math_hard_threshold": env_settings.math_hard_threshold,
    "ai_model_name": "gemini-2.5-flash-lite",
}


async def get_all(db: AsyncSession) -> dict[str, Any]:
    rows = (await db.execute(AppSetting.__table__.select())).all()
    overrides = {row.key: row.value for row in rows}
    return {**TUNABLE_DEFAULTS, **overrides}


async def get_value(db: AsyncSession, key: str) -> Any:
    row = await db.get(AppSetting, key)
    if row is not None:
        return row.value
    return TUNABLE_DEFAULTS.get(key)


async def set_values(db: AsyncSession, values: dict[str, Any], actor_id: str) -> dict[str, Any]:
    before = await get_all(db)
    for key, value in values.items():
        if key not in TUNABLE_DEFAULTS:
            continue
        row = await db.get(AppSetting, key)
        if row is None:
            row = AppSetting(key=key, value=value, updated_by=actor_id)
            db.add(row)
        else:
            row.value = value
            row.updated_by = actor_id
    after = {**before, **values}

    db.add(
        AuditLog(
            actor_id=actor_id,
            action="settings.update",
            target_type="app_settings",
            target_id=None,
            before=before,
            after=after,
        )
    )
    await db.commit()
    return await get_all(db)


async def log_action(
    db: AsyncSession,
    *,
    actor_id: str,
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    before: Optional[dict] = None,
    after: Optional[dict] = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            before=before or {},
            after=after or {},
        )
    )
    await db.commit()
