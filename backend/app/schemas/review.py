from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import UtcDatetime


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field(min_length=10, max_length=600)
    exam_label: Optional[str] = Field(default=None, max_length=64)

    @field_validator("text", "exam_label")
    @classmethod
    def _strip(cls, value: Optional[str]) -> Optional[str]:
        return value.strip() or None if isinstance(value, str) else value

    @field_validator("text")
    @classmethod
    def _text_not_blank(cls, value: Optional[str]) -> str:
        if not value or len(value) < 10:
            raise ValueError("Sharh kamida 10 belgidan iborat bo'lishi kerak")
        return value


class PublicReviewOut(BaseModel):
    """What the landing page sees. `name` is already shortened — the last
    name is reduced to an initial so a public page never exposes a full name.
    """

    id: str
    name: str
    avatar_url: Optional[str] = None
    exam_label: Optional[str] = None
    rating: int
    text: str
    created_at: UtcDatetime


class MyReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    rating: int
    text: str
    exam_label: Optional[str] = None
    is_published: bool
    created_at: UtcDatetime


class ReviewModerationIn(BaseModel):
    is_published: bool


class AdminReviewOut(BaseModel):
    """A review as the moderator sees it: full name and e-mail, hidden ones too."""

    id: str
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    exam_label: Optional[str] = None
    rating: int
    text: str
    is_published: bool
    created_at: UtcDatetime
