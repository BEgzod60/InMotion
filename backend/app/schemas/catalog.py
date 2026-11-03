import re
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, computed_field

from app.schemas.common import UtcDatetime


def part_slug(title: str) -> str:
    """URL segment for an exam part: 'Reading & Writing' -> 'reading-writing'.
    Derived from the title, so it needs no column of its own."""
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")


# ---------- categories ----------


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    name: str
    description: Optional[str] = None
    icon: str
    accent: Optional[str] = None
    parent_id: Optional[str] = None
    order: int
    is_active: bool
    show_in_nav: bool


class CategoryWithCounts(CategoryOut):
    exam_count: int = 0
    course_count: int = 0
    children: list["CategoryWithCounts"] = []


class CategoryCreate(BaseModel):
    slug: str
    name: str
    description: Optional[str] = None
    icon: str = "BookOpen"
    accent: Optional[str] = None
    parent_id: Optional[str] = None
    order: int = 0
    is_active: bool = True
    show_in_nav: bool = True


class CategoryUpdate(BaseModel):
    slug: Optional[str] = None
    name: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    accent: Optional[str] = None
    parent_id: Optional[str] = None
    order: Optional[int] = None
    is_active: Optional[bool] = None
    show_in_nav: Optional[bool] = None


# ---------- languages ----------


class LanguageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    native_name: Optional[str] = None
    flag: Optional[str] = None
    category_id: Optional[str] = None
    order: int
    is_active: bool


class LanguageCreate(BaseModel):
    code: str
    name: str
    native_name: Optional[str] = None
    flag: Optional[str] = None
    category_id: Optional[str] = None
    order: int = 0
    is_active: bool = True


class LanguageUpdate(BaseModel):
    code: Optional[str] = None
    name: Optional[str] = None
    native_name: Optional[str] = None
    flag: Optional[str] = None
    category_id: Optional[str] = None
    order: Optional[int] = None
    is_active: Optional[bool] = None


# ---------- navigation ----------


class NavItem(BaseModel):
    """One sidebar row. `href` is resolved by the frontend from `kind`+`slug`,
    so adding a category never requires a frontend change."""

    key: str
    label: str
    icon: str
    kind: str  # static | category | language | part
    slug: Optional[str] = None
    badge: Optional[str] = None
    # Hex colour (e.g. "#F5B731"). A category that has one is shown as a
    # highlighted, separate entry in the menu.
    accent: Optional[str] = None
    children: list["NavItem"] = []


class NavigationOut(BaseModel):
    items: list[NavItem]


# ---------- exams (catalog view over Test) ----------


class ExamCardOut(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    category_id: Optional[str] = None
    category_name: Optional[str] = None
    category_slug: Optional[str] = None
    language_id: Optional[str] = None
    language_name: Optional[str] = None
    level: str
    price_type: str
    cover_image_url: Optional[str] = None
    question_count: int
    duration_minutes: int
    attempts_count: int = 0


# ---------- courses ----------


class LessonOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    video_url: Optional[str] = None
    duration_minutes: int
    order: int
    is_free: bool


class LessonDetailOut(LessonOut):
    content: Optional[str] = None
    module_id: str


class CourseModuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    order: int
    lessons: list[LessonOut] = []


class CourseCardOut(BaseModel):
    id: str
    slug: str
    title: str
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    level: str
    price_type: str
    category_id: Optional[str] = None
    category_name: Optional[str] = None
    language_id: Optional[str] = None
    language_name: Optional[str] = None
    lesson_count: int = 0
    total_minutes: int = 0
    is_published: bool = True
    progress_percent: Optional[int] = None


class CourseDetailOut(CourseCardOut):
    modules: list[CourseModuleOut] = []
    completed_lesson_ids: list[str] = []
    last_lesson_id: Optional[str] = None


class CourseCreate(BaseModel):
    slug: str
    title: str
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    level: str = "beginner"
    category_id: Optional[str] = None
    language_id: Optional[str] = None
    price_type: Literal["free", "paid"] = "free"
    is_published: bool = False
    order: int = 0


class CourseUpdate(BaseModel):
    slug: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    level: Optional[str] = None
    category_id: Optional[str] = None
    language_id: Optional[str] = None
    price_type: Optional[Literal["free", "paid"]] = None
    is_published: Optional[bool] = None
    order: Optional[int] = None


class CourseModuleCreate(BaseModel):
    title: str
    order: int = 0


class CourseModuleUpdate(BaseModel):
    title: Optional[str] = None
    order: Optional[int] = None


class LessonCreate(BaseModel):
    title: str
    content: Optional[str] = None
    video_url: Optional[str] = None
    duration_minutes: int = 0
    order: int = 0
    is_free: bool = False


class LessonUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    video_url: Optional[str] = None
    duration_minutes: Optional[int] = None
    order: Optional[int] = None
    is_free: Optional[bool] = None


class LessonProgressIn(BaseModel):
    lesson_id: str
    completed: bool = True


# ---------- student dashboard ----------


class DashboardStatsOut(BaseModel):
    completed_exams: int
    average_score: Optional[int] = None
    best_score: Optional[int] = None
    # Where the best score came from, so the dashboard can say "SAT · Mock #1".
    best_score_test: Optional[str] = None
    best_score_category: Optional[str] = None
    total_test_seconds: int
    questions_answered: int
    accuracy_percent: Optional[int] = None
    points: int
    streak_days: int


class ContinueExamOut(BaseModel):
    attempt_id: str
    test_id: str
    test_name: str
    status: str
    awaiting_break: bool
    started_at: UtcDatetime
    answered: int
    total: int


class ContinueCourseOut(BaseModel):
    course_id: str
    slug: str
    title: str
    cover_image_url: Optional[str] = None
    progress_percent: int
    next_lesson_id: Optional[str] = None
    next_lesson_title: Optional[str] = None


class ContinueOut(BaseModel):
    exams: list[ContinueExamOut] = []
    courses: list[ContinueCourseOut] = []


# ---------- admin: users & results ----------


class AdminUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: Optional[str]
    email: Optional[str]
    phone: Optional[str]
    role: str
    language: str
    points: int
    created_at: UtcDatetime
    attempts_count: int = 0
    completed_count: int = 0
    best_score: Optional[int] = None


class AdminUserRoleUpdate(BaseModel):
    role: str  # student | teacher | content_editor | admin


class AdminResultOut(BaseModel):
    attempt_id: str
    user_id: str
    user_name: Optional[str]
    test_id: str
    test_name: str
    status: str
    started_at: UtcDatetime
    finished_at: Optional[UtcDatetime] = None
    score_rw: Optional[int] = None
    score_math: Optional[int] = None
    total_score: Optional[int] = None


CategoryWithCounts.model_rebuild()
NavItem.model_rebuild()


# ---------- public platform statistics ----------


class PlatformStatsOut(BaseModel):
    active_students: int
    tests: int
    questions: int
    completed_attempts: int
    # Share of published reviews rated 4 or 5; None until someone has reviewed.
    satisfaction_percent: Optional[int] = None


# ---------- category detail (its subjects, languages and exam format) ----------


class ExamPartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    kind: str
    title: str
    summary: Optional[str] = None
    duration_minutes: Optional[int] = None
    detail: Optional[str] = None
    icon: str
    order: int

    @computed_field  # type: ignore[prop-decorator]
    @property
    def slug(self) -> str:
        return part_slug(self.title)


class CategoryDetailOut(CategoryOut):
    parent_slug: Optional[str] = None
    parent_name: Optional[str] = None
    children: list[CategoryOut] = []
    languages: list[LanguageOut] = []
    parts: list[ExamPartOut] = []


class DemoTestOut(BaseModel):
    id: str
    name: str
    description: Optional[str]
    question_count: int
    minutes: int
