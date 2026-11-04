import re
from typing import Annotated, Literal, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.schemas.common import UtcDatetime

Email = Annotated[str, StringConstraints(max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


LOGO_URL_RE = re.compile(r"^/api/media/centers/[0-9a-f]{32}\.(png|jpg|gif|webp)$")


def _clean(value):
    return value.strip() if isinstance(value, str) else value


class Page(BaseModel):
    total: int
    limit: int
    offset: int


# ---- notifications ----
class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    type: str
    title: str
    message: str
    related_type: Optional[str]
    related_id: Optional[str]
    action_url: Optional[str]
    params: Optional[dict] = None
    read: bool
    created_at: UtcDatetime


class NotificationPage(Page):
    unread_count: int
    items: list[NotificationOut]


# ---- applications / centers ----
class ApplicationIn(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    description: str = Field(default="", max_length=2000)
    logo_url: Optional[str] = Field(default=None, max_length=512)
    contact_phone: Optional[str] = Field(default=None, max_length=32)
    contact_email: Optional[Email] = None
    address: Optional[str] = Field(default=None, max_length=255)

    _strip = field_validator("name", "description", "contact_phone", "address", mode="before")(_clean)

    @field_validator("logo_url")
    @classmethod
    def _logo_is_ours(cls, v):
        # Only URLs produced by our own upload endpoint are accepted.
        if v and not LOGO_URL_RE.match(v):
            raise ValueError("Logotip noto'g'ri")
        return v


class ApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    description: str
    logo_url: Optional[str]
    contact_phone: Optional[str]
    contact_email: Optional[str]
    address: Optional[str]
    status: str
    review_note: Optional[str]
    center_id: Optional[str]
    created_at: UtcDatetime


class AdminApplicationOut(ApplicationOut):
    applicant_id: str
    applicant_name: Optional[str] = None
    applicant_email: Optional[str] = None


class RejectIn(BaseModel):
    note: str = Field(default="", max_length=1000)


class CenterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    description: str
    logo_url: Optional[str]
    contact_phone: Optional[str]
    contact_email: Optional[str]
    address: Optional[str]
    status: str
    created_at: UtcDatetime


class MyCenterOut(CenterOut):
    my_role: str


class CenterUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=3, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    logo_url: Optional[str] = Field(default=None, max_length=512)
    contact_phone: Optional[str] = Field(default=None, max_length=32)
    contact_email: Optional[Email] = None
    address: Optional[str] = Field(default=None, max_length=255)

    @field_validator("logo_url")
    @classmethod
    def _logo_is_ours(cls, v):
        if v and not LOGO_URL_RE.match(v):
            raise ValueError("Logotip noto'g'ri")
        return v


class AdminCenterUpdate(BaseModel):
    status: Optional[Literal["active", "blocked"]] = None
    max_students: Optional[int] = Field(default=None, ge=1, le=100000)


class AdminCenterOut(CenterOut):
    max_students: Optional[int]
    member_count: int
    plan_slug: Optional[str] = None
    subscription_status: Optional[str] = None


class DashboardOut(BaseModel):
    total_students: int
    active_groups: int
    total_tests: int
    completed_exams: int
    average_percentage: Optional[float]
    non_participants: int


class MemberOut(BaseModel):
    user_id: str
    name: Optional[str]
    email_masked: str
    avatar_url: Optional[str]
    role: str
    joined_at: UtcDatetime
    groups: list[str] = []


class MemberPage(Page):
    items: list[MemberOut]


# ---- groups ----
class GroupIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)
    subject: Optional[str] = Field(default=None, max_length=64)
    teacher_id: Optional[str] = None

    _strip = field_validator("name", "description", "subject", mode="before")(_clean)


class GroupUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    subject: Optional[str] = Field(default=None, max_length=64)
    teacher_id: Optional[str] = None
    status: Optional[Literal["active", "archived"]] = None


class GroupOut(BaseModel):
    id: str
    name: str
    description: str
    subject: Optional[str]
    teacher_id: Optional[str]
    teacher_name: Optional[str] = None
    status: str
    student_count: int = 0
    created_at: UtcDatetime


class GroupStudentsIn(BaseModel):
    user_ids: list[str] = Field(min_length=1, max_length=500)


class MoveStudentIn(BaseModel):
    to_group_id: str


# ---- invitations ----
class UserSearchOut(BaseModel):
    user_id: str
    name: Optional[str]
    email_masked: str
    avatar_url: Optional[str]


class InvitationIn(BaseModel):
    user_ids: list[str] = Field(min_length=1, max_length=200)
    role: Literal["student", "teacher", "group_manager", "admin"] = "student"
    group_id: Optional[str] = None
    expires_in_days: int = Field(default=7, ge=1, le=60)


class InvitationResultOut(BaseModel):
    created: int
    skipped: int
    invitation_ids: list[str]


class LinkInvitationIn(BaseModel):
    role: Literal["student", "teacher", "group_manager", "admin"] = "student"
    group_id: Optional[str] = None
    expires_in_days: int = Field(default=7, ge=1, le=60)


class LinkInvitationOut(BaseModel):
    id: str
    token: str  # shown once; only its hash is stored
    expires_at: UtcDatetime


class InvitationOut(BaseModel):
    id: str
    center_id: str
    center_name: str
    center_logo_url: Optional[str]
    kind: str
    role: str
    group_id: Optional[str]
    group_name: Optional[str]
    invited_user_id: Optional[str]
    invited_user_name: Optional[str] = None
    status: str
    expires_at: UtcDatetime
    created_at: UtcDatetime
    # Tests that become visible on acceptance (title, questions, minutes).
    tests: list[dict] = []


class InvitationPage(Page):
    items: list[InvitationOut]


class LinkPreviewOut(BaseModel):
    center_name: str
    center_logo_url: Optional[str]
    group_name: Optional[str]
    role: str
    expires_at: UtcDatetime


class AcceptOut(BaseModel):
    center_id: str
    status: str
    already_member: bool = False


# ---- tests ----
class QuestionIn(BaseModel):
    type: Literal["mcq", "spr"] = "mcq"
    prompt: str = Field(min_length=1, max_length=5000)
    passage: Optional[str] = Field(default=None, max_length=8000)
    options: dict[str, str] = Field(default_factory=dict)
    answer: str = Field(min_length=1, max_length=255)
    explanation_uz: Optional[str] = Field(default=None, max_length=4000)

    @model_validator(mode="after")
    def _check(self):
        self.prompt = self.prompt.strip()
        if not self.prompt:
            raise ValueError("Savol matni bo'sh")
        if self.type == "mcq":
            keys = list(self.options)
            if len(keys) < 2 or len(keys) > 8:
                raise ValueError("Test savolida 2-8 ta variant bo'lishi kerak")
            if any(not str(v).strip() for v in self.options.values()):
                raise ValueError("Variant matni bo'sh bo'lmasligi kerak")
            if self.answer not in self.options:
                raise ValueError("To'g'ri javob variantlar orasida bo'lishi kerak")
        else:
            self.options = {}
        return self


class TestConfig(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    description: str = Field(default="", max_length=3000)
    subject: Optional[str] = Field(default=None, max_length=64)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    duration_minutes: int = Field(default=45, ge=1, le=480)
    passing_score: int = Field(default=60, ge=0, le=100)
    max_attempts: int = Field(default=1, ge=1, le=20)
    start_at: Optional[UtcDatetime] = None
    end_at: Optional[UtcDatetime] = None
    shuffle_questions: bool = False
    shuffle_answers: bool = False
    show_results: bool = True
    review_answers: bool = True

    _strip = field_validator("title", "description", "subject", mode="before")(_clean)

    @model_validator(mode="after")
    def _window(self):
        if self.start_at and self.end_at and self.end_at <= self.start_at:
            raise ValueError("Tugash vaqti boshlanishdan keyin bo'lishi kerak")
        return self


class TestCreate(TestConfig):
    questions: list[QuestionIn] = Field(min_length=1, max_length=200)


class TestUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    description: Optional[str] = Field(default=None, max_length=3000)
    subject: Optional[str] = Field(default=None, max_length=64)
    difficulty: Optional[Literal["easy", "medium", "hard"]] = None
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=480)
    passing_score: Optional[int] = Field(default=None, ge=0, le=100)
    max_attempts: Optional[int] = Field(default=None, ge=1, le=20)
    start_at: Optional[UtcDatetime] = None
    end_at: Optional[UtcDatetime] = None
    shuffle_questions: Optional[bool] = None
    shuffle_answers: Optional[bool] = None
    show_results: Optional[bool] = None
    review_answers: Optional[bool] = None
    questions: Optional[list[QuestionIn]] = Field(default=None, min_length=1, max_length=200)


class CenterTestOut(BaseModel):
    id: str
    title: str
    description: str
    subject: Optional[str]
    difficulty: str
    duration_minutes: int
    passing_score: int
    max_attempts: int
    start_at: Optional[UtcDatetime]
    end_at: Optional[UtcDatetime]
    shuffle_questions: bool
    shuffle_answers: bool
    show_results: bool
    review_answers: bool
    status: str
    question_count: int
    created_by: str
    created_at: UtcDatetime


class StaffQuestionOut(BaseModel):
    id: str
    type: str
    prompt: str
    passage: Optional[str]
    options: dict
    answer: str
    explanation_uz: Optional[str]


class CenterTestDetailOut(CenterTestOut):
    questions: list[StaffQuestionOut]


class CenterTestPage(Page):
    items: list[CenterTestOut]


class AssignmentIn(BaseModel):
    target_type: Literal["user", "group", "center"]
    target_ids: list[str] = Field(default_factory=list, max_length=500)

    @model_validator(mode="after")
    def _need_ids(self):
        if self.target_type != "center" and not self.target_ids:
            raise ValueError("Kamida bitta nishon tanlang")
        return self


class AssignmentOut(BaseModel):
    id: str
    target_type: str
    target_id: str
    target_name: Optional[str]
    created_at: UtcDatetime


# ---- student: taking tests ----
class MyTestOut(BaseModel):
    id: str
    title: str
    description: str
    subject: Optional[str]
    duration_minutes: int
    question_count: int
    max_attempts: int
    attempts_used: int
    start_at: Optional[UtcDatetime]
    end_at: Optional[UtcDatetime]
    availability: Literal["upcoming", "open", "closed"]
    in_progress_attempt_id: Optional[str]
    last_percentage: Optional[float]
    last_attempt_id: Optional[str]


class AttemptQuestionOut(BaseModel):
    id: str
    type: str
    prompt: str
    passage: Optional[str]
    options: list[dict]  # [{"key": "A", "text": "..."}] in display order


class AttemptOut(BaseModel):
    id: str
    center_id: str
    center_test_id: str
    test_title: str
    status: str
    started_at: UtcDatetime
    deadline: UtcDatetime
    server_now: UtcDatetime
    questions: list[AttemptQuestionOut]
    answers: dict[str, str]


class AnswersIn(BaseModel):
    answers: dict[str, str] = Field(max_length=300)

    @field_validator("answers")
    @classmethod
    def _short(cls, v):
        if any(len(x) > 255 for x in v.values()):
            raise ValueError("Javob juda uzun")
        return v


class SubmitIn(BaseModel):
    answers: Optional[dict[str, str]] = Field(default=None, max_length=300)


class ResultQuestionOut(BaseModel):
    id: str
    prompt: str
    options: dict
    student_answer: Optional[str]
    correct_answer: str
    correct: bool
    explanation_uz: Optional[str]


class AttemptResultOut(BaseModel):
    attempt_id: str
    test_title: str
    status: str
    show_results: bool
    correct_count: Optional[int]
    total_questions: Optional[int]
    percentage: Optional[float]
    passed: Optional[bool]
    duration_seconds: Optional[int]
    submitted_at: Optional[UtcDatetime]
    questions: Optional[list[ResultQuestionOut]] = None


# ---- results ----
class ResultRowOut(BaseModel):
    attempt_id: str
    user_id: str
    student_name: Optional[str]
    groups: list[str]
    test_id: str
    test_title: str
    subject: Optional[str]
    correct: int
    incorrect: int
    total: int
    percentage: float
    passed: bool
    duration_seconds: Optional[int]
    submitted_at: UtcDatetime


class ResultSummary(BaseModel):
    attempts: int
    average_percentage: Optional[float]
    highest: Optional[float]
    lowest: Optional[float]
    pass_rate: Optional[float]


class ResultPage(Page):
    summary: ResultSummary
    items: list[ResultRowOut]


# ---- live exams ----
class ExamIn(BaseModel):
    center_test_id: str
    title: Optional[str] = Field(default=None, max_length=255)
    start_at: UtcDatetime
    end_at: UtcDatetime
    group_ids: Optional[list[str]] = Field(default=None, max_length=100)  # None = whole center

    @model_validator(mode="after")
    def _window(self):
        if self.end_at <= self.start_at:
            raise ValueError("Tugash vaqti boshlanishdan keyin bo'lishi kerak")
        if self.group_ids is not None and not self.group_ids:
            raise ValueError("Kamida bitta guruh tanlang yoki butun markazni belgilang")
        return self


class ExamOut(BaseModel):
    id: str
    center_test_id: str
    test_title: str
    title: str
    start_at: UtcDatetime
    end_at: UtcDatetime
    status: str
    phase: Literal["upcoming", "live", "ended", "cancelled"]
    group_ids: Optional[list[str]]
    participant_count: int
    duration_minutes: int
    question_count: int


class ExamParticipantOut(BaseModel):
    user_id: str
    name: Optional[str]
    groups: list[str]
    state: Literal["not_started", "in_progress", "finished"]
    started_at: Optional[UtcDatetime]
    submitted_at: Optional[UtcDatetime]
    percentage: Optional[float]
    correct: Optional[int]
    total: Optional[int]


class ExamBoardOut(ExamOut):
    not_started: int
    in_progress: int
    finished: int
    average_percentage: Optional[float]
    participants: list[ExamParticipantOut]
    server_now: UtcDatetime


class MyExamOut(BaseModel):
    id: str
    title: str
    start_at: UtcDatetime
    end_at: UtcDatetime
    phase: Literal["upcoming", "live", "ended", "cancelled"]
    duration_minutes: int
    question_count: int
    attempt_id: Optional[str]
    attempt_status: Optional[str]
    percentage: Optional[float]


# ---- announcements ----
class AnnouncementIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(default="", max_length=4000)
    group_ids: Optional[list[str]] = Field(default=None, max_length=100)

    _strip = field_validator("title", "body", mode="before")(_clean)


class AnnouncementOut(BaseModel):
    id: str
    title: str
    body: str
    author_name: Optional[str]
    group_ids: Optional[list[str]]
    group_names: list[str] = []
    created_at: UtcDatetime


# ---- bulk invite / import / bank ----
class BulkInviteOut(BaseModel):
    created: int
    skipped: int
    not_found: list[str]
    total_rows: int


class ImportDraftOut(BaseModel):
    questions: list[QuestionIn]
    flagged: list[dict]  # [{"index": 0, "reasons": [...]}]
    filename: str


class BankQuestionOut(BaseModel):
    id: str
    type: str
    prompt: str
    passage: Optional[str]
    options: dict
    answer: str
    domain: Optional[str]
    explanation_uz: Optional[str]


class BankPage(Page):
    items: list[BankQuestionOut]


# ---- analytics ----
class AnalyticsOut(BaseModel):
    group_averages: list[dict]  # {"group","average","attempts"}
    test_averages: list[dict]  # {"test","average","attempts","pass_rate"}
    subject_performance: list[dict]  # {"subject","average","attempts"}
    trend: list[dict]  # {"date","attempts","average"}
    distribution: list[dict]  # {"label","count"}
    hardest_questions: list[dict]  # {"test","prompt","correct_rate","answered"}
    completion_rate: Optional[float]
    center_average: Optional[float]


class TelegramPrefIn(BaseModel):
    telegram_notifications: bool


class TelegramPrefOut(BaseModel):
    telegram_notifications: bool
    telegram_linked: bool


class GenerateIn(BaseModel):
    topic: str = Field(min_length=3, max_length=300)
    count: int = Field(default=10, ge=1, le=30)
    difficulty: Literal["easy", "medium", "hard"] = "medium"

    _strip = field_validator("topic", mode="before")(_clean)
