from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.common import UtcDatetime


class DraftQuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    order: int
    source_lines: list
    raw_text: str
    type: str
    prompt: str
    passage: Optional[str]
    options: dict
    images: list
    answer: str
    domain: Optional[str]
    difficulty: Optional[int]
    status: str
    flagged: bool
    flag_reasons: list
    source: str


class DraftQuestionUpdate(BaseModel):
    type: Optional[str] = None
    prompt: Optional[str] = None
    passage: Optional[str] = None
    options: Optional[dict] = None
    images: Optional[list] = None
    answer: Optional[str] = None
    domain: Optional[str] = None
    difficulty: Optional[int] = None


class QuestionImportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    test_id: str
    module_id: Optional[str]
    original_filename: str
    status: str
    created_at: UtcDatetime


class QuestionImportDetailOut(QuestionImportOut):
    drafts: list[DraftQuestionOut]


class ConfirmImportOut(BaseModel):
    created_question_ids: list[str]
