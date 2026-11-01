"""Shared "find or create a user from an auth provider profile" logic.

Used by both the HTTP API (`app.api.v1.endpoints.auth`) and the Telegram
bot (`bot.handlers`) so registration behaves identically whether the
student signs up through the mini app or by talking to the bot directly.
"""

from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import AuthIdentity, User


async def get_or_create_user(
    db: AsyncSession, provider: str, provider_user_id: str, profile: dict
) -> User:
    result = await db.execute(
        select(AuthIdentity).where(
            AuthIdentity.provider == provider,
            AuthIdentity.provider_user_id == provider_user_id,
        )
    )
    identity = result.scalar_one_or_none()
    if identity:
        user = await db.get(User, identity.user_id)
        assert user is not None
        # Keep the provider photo fresh (it is only stored at sign-up otherwise,
        # so accounts created before photos were saved would stay initial-only).
        photo = profile.get("photo_url")
        if photo and user.avatar_url != photo:
            user.avatar_url = photo
            await db.commit()
            await db.refresh(user)
        return user

    user = User(
        name=" ".join(filter(None, [profile.get("first_name"), profile.get("last_name")])) or None,
        language=profile.get("language_code", "uz"),
        avatar_url=profile.get("photo_url"),
    )
    db.add(user)
    await db.flush()

    db.add(
        AuthIdentity(
            user_id=user.id,
            provider=provider,
            provider_user_id=provider_user_id,
            username=profile.get("username"),
            raw_profile=profile,
        )
    )
    await db.commit()
    await db.refresh(user)
    return user


def clean_person_name(text: Optional[str]) -> Optional[str]:
    """A usable "Ism Familiya" from free text, or None if it is not one."""
    name = " ".join((text or "").split())
    if not 2 <= len(name) <= 80 or name.startswith("/"):
        return None
    if not any(ch.isalpha() for ch in name):
        return None
    return name


async def save_name(db: AsyncSession, user: User, name: str) -> User:
    user.name = name
    await db.commit()
    await db.refresh(user)
    return user


async def save_phone(db: AsyncSession, user: User, phone: str) -> User:
    user.phone = phone
    user.phone_verified = True
    await db.commit()
    await db.refresh(user)
    return user
