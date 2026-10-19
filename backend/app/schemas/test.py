from typing import Optional

from pydantic import BaseModel, ConfigDict


class TestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    status: str
    price_type: str


class QuestionOut(BaseModel):
    """Student-facing view — never includes `answer` or `explanation_uz`."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    order: int
    type: str
    passage: Optional[str]
    prompt: str
    options: dict
    images: list = []


class QuestionCreate(BaseModel):
    order: int
    type: str
    passage: Optional[str] = None
    prompt: str
    options: dict = {}
    images: list = []
    answer: str
    domain: Optional[str] = None
    difficulty: Optional[int] = None
    explanation_uz: Optional[str] = None


class ModuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    section: str
    stage: int
    difficulty: str
    duration_seconds: int
