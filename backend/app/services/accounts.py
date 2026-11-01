"""Shared "find or create a user from an auth provider profile" logic.

Used by both the HTTP API (`app.api.v1.endpoints.auth`) and the Telegram
bot (`bot.handlers`) so registration behaves identically whether the
student signs up through the mini app or by talking to the bot directly.
"""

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


async def save_phone(db: AsyncSession, user: User, phone: str) -> User:
    user.phone = phone
    user.phone_verified = True
    await db.commit()
    await db.refresh(user)
    return user
