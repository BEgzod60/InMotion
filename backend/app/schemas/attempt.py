from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.test import QuestionOut


class AttemptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    test_id: str
    status: str
    started_at: datetime
    finished_at: Optional[datetime]
    score_rw: Optional[int]
    score_math: Optional[int]


class ModuleSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    module_id: str
    started_at: datetime
    deadline: datetime
    submitted_at: Optional[datetime]


class AnswerIn(BaseModel):
    question_id: str
    value: Optional[str] = None
    marked: Optional[bool] = None
    eliminated_options: Optional[list[str]] = None
    highlights: Optional[list[dict]] = None
    time_spent_delta_ms: int = 0


class AnswerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    question_id: str
    value: Optional[str]
    marked: bool
    eliminated_options: list[str]
    time_spent_ms: int
    visits: int
    answer_changes: int


class CurrentModuleOut(BaseModel):
    attempt: AttemptOut
    module_session: ModuleSessionOut
    section: str
    stage: int
    questions: list[QuestionOut]
    answers: list[AnswerOut]


class SubmitModuleOut(BaseModel):
    module_session: ModuleSessionOut
    correct_count: int
    total_questions: int
    attempt_status: str
    awaiting_break: bool
    next_section: Optional[str]


class ResultOut(BaseModel):
    attempt: AttemptOut
    total_score: Optional[int]
    per_question: list[dict]
