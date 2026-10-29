from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

MAX_FEATURES = 12


def _clean_features(value: Optional[list[str]]) -> Optional[list[str]]:
    """Trim each line and drop blanks, so a stray empty row in the admin
    form never becomes an empty bullet on the public card."""
    if value is None:
        return None
    cleaned = [line.strip() for line in value if line and line.strip()]
    if len(cleaned) > MAX_FEATURES:
        raise ValueError(f"Ko'pi bilan {MAX_FEATURES} ta imkoniyat kiritish mumkin")
    if any(len(line) > 120 for line in cleaned):
        raise ValueError("Har bir imkoniyat 120 belgidan oshmasligi kerak")
    return cleaned


class PlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    name: str
    price_per_day: int
    price_per_month: int
    tagline: Optional[str] = None
    features: list[str]
    cta_label: str
    is_recommended: bool
    is_active: bool
    order: int


class PlanCreate(BaseModel):
    slug: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1, max_length=64)
    price_per_day: int = Field(ge=0, le=100_000_000)
    price_per_month: int = Field(ge=0, le=1_000_000_000)
    tagline: Optional[str] = Field(default=None, max_length=255)
    features: list[str] = []
    cta_label: str = Field(default="Tanlash", min_length=1, max_length=64)
    is_recommended: bool = False
    is_active: bool = True
    order: int = 0

    _features = field_validator("features")(_clean_features)


class PlanUpdate(BaseModel):
    slug: Optional[str] = Field(default=None, min_length=1, max_length=64, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: Optional[str] = Field(default=None, min_length=1, max_length=64)
    price_per_day: Optional[int] = Field(default=None, ge=0, le=100_000_000)
    price_per_month: Optional[int] = Field(default=None, ge=0, le=1_000_000_000)
    tagline: Optional[str] = Field(default=None, max_length=255)
    features: Optional[list[str]] = None
    cta_label: Optional[str] = Field(default=None, min_length=1, max_length=64)
    is_recommended: Optional[bool] = None
    is_active: Optional[bool] = None
    order: Optional[int] = None

    _features = field_validator("features")(_clean_features)
