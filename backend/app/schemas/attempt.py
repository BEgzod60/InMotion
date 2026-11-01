from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.common import UtcDatetime
from app.schemas.test import QuestionOut


class AttemptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    test_id: str
    status: str
    started_at: UtcDatetime
    finished_at: Optional[UtcDatetime]
    score_rw: Optional[int]
    score_math: Optional[int]


class AttemptListItem(AttemptOut):
    test_name: str
    awaiting_break: bool


class ModuleSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    module_id: str
    started_at: UtcDatetime
    deadline: UtcDatetime
    submitted_at: Optional[UtcDatetime]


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
    highlights: list[dict]
    time_spent_ms: int
    visits: int
    answer_changes: int


class CurrentModuleOut(BaseModel):
    attempt: AttemptOut
    module_session: ModuleSessionOut
    section: str
    stage: int
    # "none" | "graphing" — server-decided, see services/exam_tools.py.
    calculator: str = "none"
    questions: list[QuestionOut]
    answers: list[AnswerOut]
    # Client computes remaining time as `deadline - server_now` instead of
    # trusting the device clock (tech spec: changing the phone clock must
    # not help), then re-syncs every 30s via GET /api/v1/time.
    server_now: UtcDatetime


class SubmitModuleOut(BaseModel):
    module_session: ModuleSessionOut
    correct_count: int
    total_questions: int
    attempt_status: str
    awaiting_break: bool
    next_section: Optional[str]


class ResultQuestionOut(BaseModel):
    question_id: str
    order: int
    section: str
    stage: int
    type: str
    prompt: str
    options: dict
    images: list
    correct_answer: str
    student_answer: Optional[str]
    correct: bool
    marked: bool
    time_spent_ms: int
    median_time_ms: Optional[int]
    explanation_uz: Optional[str]


class PacingHintOut(BaseModel):
    """Tech spec "Pacing coach": slowest questions, rushed questions, and
    one templated piece of advice (no AI call — cost stays at zero)."""

    slow_questions: list[ResultQuestionOut]
    rushed_questions: list[ResultQuestionOut]
    advice: Optional[str]


class ResultOut(BaseModel):
    attempt: AttemptOut
    test_name: str
    total_score: Optional[int]
    questions: list[ResultQuestionOut]
    pacing: PacingHintOut


class ServerTimeOut(BaseModel):
    server_now: UtcDatetime
