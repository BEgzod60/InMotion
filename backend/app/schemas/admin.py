from typing import Any, Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.common import UtcDatetime


class DashboardOut(BaseModel):
    users_total: int
    signups_today: int
    mocks_started_today: int
    mocks_completed_today: int
    attempts_total: int
    tests_published: int


class TestCreate(BaseModel):
    name: str
    price_type: str = "free"
    category_id: Optional[str] = None
    language_id: Optional[str] = None
    description: Optional[str] = None
    instructions: Optional[str] = None
    level: str = "medium"  # easy | medium | hard
    cover_image_url: Optional[str] = None


class TestAdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    status: str
    price_type: str
    category_id: Optional[str] = None
    language_id: Optional[str] = None
    description: Optional[str] = None
    instructions: Optional[str] = None
    level: str = "medium"
    cover_image_url: Optional[str] = None
    created_at: UtcDatetime


class TestUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None  # draft -> review -> published
    category_id: Optional[str] = None
    language_id: Optional[str] = None
    description: Optional[str] = None
    instructions: Optional[str] = None
    level: Optional[str] = None
    cover_image_url: Optional[str] = None


class ModuleCreate(BaseModel):
    section: str  # rw | math
    stage: int  # 1 | 2
    difficulty: str = "base"  # base | easy | hard
    duration_seconds: int


class ModuleAdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    test_id: str
    section: str
    stage: int
    difficulty: str
    duration_seconds: int


class QuestionCreate(BaseModel):
    order: int
    type: str  # mcq | spr
    passage: Optional[str] = None
    prompt: str
    options: dict = {}
    images: list = []
    answer: str
    domain: Optional[str] = None
    difficulty: Optional[int] = None
    explanation_uz: Optional[str] = None


class QuestionUpdate(BaseModel):
    order: Optional[int] = None
    type: Optional[str] = None
    passage: Optional[str] = None
    prompt: Optional[str] = None
    options: Optional[dict] = None
    images: Optional[list] = None
    answer: Optional[str] = None
    domain: Optional[str] = None
    difficulty: Optional[int] = None
    explanation_uz: Optional[str] = None


class QuestionAdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    module_id: str
    order: int
    type: str
    passage: Optional[str]
    prompt: str
    options: dict
    images: list = []
    answer: str
    domain: Optional[str]
    difficulty: Optional[int]
    explanation_uz: Optional[str]
    correct_rate: Optional[float] = None
    median_time_ms: Optional[int] = None
    attempts_count: int = 0


class SettingsOut(BaseModel):
    values: dict[str, Any]


class SettingsUpdate(BaseModel):
    values: dict[str, Any]


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    actor_id: str
    action: str
    target_type: Optional[str]
    target_id: Optional[str]
    before: dict
    after: dict
    created_at: UtcDatetime
