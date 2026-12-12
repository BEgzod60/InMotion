"""Public student reviews: anyone reads, a signed-in student writes one."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import AdminOnly, CurrentUser, DbSession
from app.models.review import Review
from app.schemas.review import (
    AdminReviewOut,
    MyReviewOut,
    PublicReviewOut,
    ReviewIn,
    ReviewModerationIn,
)

router = APIRouter(prefix="/reviews", tags=["reviews"])
admin_router = APIRouter(prefix="/admin/reviews", tags=["reviews"])


def display_name(full_name: Optional[str]) -> str:
    """"Madina Karimova" -> "Madina K." — first name plus last initial."""
    parts = (full_name or "").split()
    if not parts:
        return "InMotion o'quvchisi"
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[-1][0]}."


@router.get("", response_model=list[PublicReviewOut])
async def list_reviews(
    db: DbSession, limit: int = Query(12, ge=1, le=30)
) -> list[PublicReviewOut]:
    rows = (
        await db.execute(
            select(Review)
            .options(selectinload(Review.user))
            .where(Review.is_published.is_(True))
            .order_by(Review.created_at.desc())
            .limit(limit)
        )
    ).scalars().all()
    return [
        PublicReviewOut(
            id=r.id,
            name=display_name(r.user.name),
            avatar_url=r.user.avatar_url,
            exam_label=r.exam_label,
            rating=r.rating,
            text=r.text,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/me", response_model=Optional[MyReviewOut])
async def my_review(user: CurrentUser, db: DbSession) -> Optional[Review]:
    return (
        await db.execute(select(Review).where(Review.user_id == user.id))
    ).scalar_one_or_none()


@router.put("/me", response_model=MyReviewOut)
async def save_my_review(body: ReviewIn, user: CurrentUser, db: DbSession) -> Review:
    review = (
        await db.execute(select(Review).where(Review.user_id == user.id))
    ).scalar_one_or_none()
    if review is None:
        review = Review(user_id=user.id)
        db.add(review)
    review.rating = body.rating
    review.text = body.text
    review.exam_label = body.exam_label
    await db.commit()
    await db.refresh(review)
    return review


@router.patch("/{review_id}/moderation", response_model=MyReviewOut)
async def moderate_review(
    review_id: str, body: ReviewModerationIn, _admin: AdminOnly, db: DbSession
) -> Review:
    review = await db.get(Review, review_id)
    if review is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sharh topilmadi")
    review.is_published = body.is_published
    await db.commit()
    await db.refresh(review)
    return review


@admin_router.get("", response_model=list[AdminReviewOut])
async def admin_list_reviews(
    _admin: AdminOnly,
    db: DbSession,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> list[AdminReviewOut]:
    rows = (
        await db.execute(
            select(Review)
            .options(selectinload(Review.user))
            .order_by(Review.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()
    return [
        AdminReviewOut(
            id=r.id,
            user_name=r.user.name,
            user_email=r.user.email,
            exam_label=r.exam_label,
            rating=r.rating,
            text=r.text,
            is_published=r.is_published,
            created_at=r.created_at,
        )
        for r in rows
    ]
