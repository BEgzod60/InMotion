"""InMotion Education: independent study centers.

Every center-scoped row carries `center_id`, and every query in
`app.services.education` filters on it — that is the isolation boundary.

Roles live on `CenterMember.role` (owner | teacher | student); one user can
hold different roles in different centers. Teachers are plain members with
role=teacher; `CenterGroup.teacher_id` says which groups they run.

Questions of a center test reuse the existing `tests` / `modules` /
`questions` tables (one module, `Test.status == "center"` so the public SAT
catalog never lists them). Attempts are a separate, lightweight table so the
SAT adaptive flow is untouched.
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class EducationCenter(Base):
    __tablename__ = "education_centers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default="")
    logo_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    contact_phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    contact_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | blocked
    # Per-center limit set by the Super Admin (plans/limits); NULL = platform default.
    max_students: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterApplication(Base):
    __tablename__ = "center_applications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    applicant_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default="")
    logo_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    contact_phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    contact_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)  # pending | approved | rejected
    review_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    center_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("education_centers.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterMember(Base):
    __tablename__ = "center_members"
    __table_args__ = (
        UniqueConstraint("center_id", "user_id", name="uq_center_member"),
        CheckConstraint(
            "role in ('owner','admin','teacher','group_manager','student')", name="ck_center_member_role"
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    # owner | admin | teacher | group_manager | student
    role: Mapped[str] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | removed
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterGroup(Base):
    __tablename__ = "center_groups"
    __table_args__ = (UniqueConstraint("center_id", "name", name="uq_center_group_name"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default="")
    subject: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    teacher_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | archived
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class GroupStudent(Base):
    __tablename__ = "group_students"
    __table_args__ = (UniqueConstraint("group_id", "user_id", name="uq_group_student"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    group_id: Mapped[str] = mapped_column(String(36), ForeignKey("center_groups.id"), index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterInvitation(Base):
    """Either addressed to one user (`invited_user_id`) or a shareable link
    (`token_hash`, reusable until `expires_at`). Only the SHA-256 of a link
    token is stored."""

    __tablename__ = "center_invitations"
    __table_args__ = (
        Index("ix_center_invitations_user_status", "invited_user_id", "status"),
        Index("ix_center_invitations_token", "token_hash", unique=True),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    kind: Mapped[str] = mapped_column(String(8), default="user")  # user | link
    invited_user_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    token_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    role: Mapped[str] = mapped_column(String(16), default="student")  # student | teacher
    group_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("center_groups.id"), nullable=True)
    # pending | accepted | rejected | cancelled | expired
    status: Mapped[str] = mapped_column(String(16), default="pending")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    responded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterTest(Base):
    __tablename__ = "center_tests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    test_id: Mapped[str] = mapped_column(String(36), ForeignKey("tests.id"), unique=True)
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    subject: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    difficulty: Mapped[str] = mapped_column(String(16), default="medium")  # easy | medium | hard
    duration_minutes: Mapped[int] = mapped_column(Integer, default=45)
    passing_score: Mapped[int] = mapped_column(Integer, default=60)  # percent
    max_attempts: Mapped[int] = mapped_column(Integer, default=1)
    start_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    end_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    shuffle_questions: Mapped[bool] = mapped_column(Boolean, default=False)
    shuffle_answers: Mapped[bool] = mapped_column(Boolean, default=False)
    show_results: Mapped[bool] = mapped_column(Boolean, default=True)
    review_answers: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | published | archived
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class TestAssignment(Base):
    __tablename__ = "test_assignments"
    __test__ = False  # not a pytest class
    __table_args__ = (
        UniqueConstraint("center_test_id", "target_type", "target_id", name="uq_test_assignment"),
        CheckConstraint("target_type in ('user','group','center')", name="ck_assignment_target"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    center_test_id: Mapped[str] = mapped_column(String(36), ForeignKey("center_tests.id"), index=True)
    target_type: Mapped[str] = mapped_column(String(8))  # user | group | center
    target_id: Mapped[str] = mapped_column(String(36))  # user id, group id or center id
    assigned_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterAttempt(Base):
    __tablename__ = "center_attempts"
    __table_args__ = (
        UniqueConstraint("center_test_id", "user_id", "attempt_no", name="uq_center_attempt_no"),
        Index("ix_center_attempts_center_status", "center_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    center_test_id: Mapped[str] = mapped_column(String(36), ForeignKey("center_tests.id"), index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    attempt_no: Mapped[int] = mapped_column(Integer, default=1)
    # Set when the attempt belongs to a scheduled live exam.
    exam_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("center_exams.id"), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(16), default="in_progress")  # in_progress | submitted
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Server-side deadline: min(start + duration, test end_at). Never client-supplied.
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    answers: Mapped[dict] = mapped_column(JSON, default=dict)  # question_id -> value
    # Question order frozen at start so shuffling is stable across reloads.
    question_order: Mapped[list] = mapped_column(JSON, default=list)
    correct_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    total_questions: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    percentage: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class CenterExam(Base):
    """A scheduled live mock exam: one test, one time window, chosen groups
    (or the whole center). Participants are fixed when the exam is announced."""

    __tablename__ = "center_exams"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    center_test_id: Mapped[str] = mapped_column(String(36), ForeignKey("center_tests.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(16), default="scheduled")  # scheduled | cancelled
    group_ids: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)  # None = whole center
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    notified_soon_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notified_end_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ExamParticipant(Base):
    __tablename__ = "exam_participants"
    __table_args__ = (UniqueConstraint("exam_id", "user_id", name="uq_exam_participant"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    exam_id: Mapped[str] = mapped_column(String(36), ForeignKey("center_exams.id"), index=True)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)


class CenterAnnouncement(Base):
    __tablename__ = "center_announcements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    author_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    group_ids: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)  # None = whole center
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CenterPlan(Base):
    """B2B plan (Starter / Growth / Enterprise ...). Limits and features live in
    the database so the Super Admin can change them without a deploy. A limit of
    NULL means unlimited; `features` is a list of feature slugs."""

    __tablename__ = "center_plans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    slug: Mapped[str] = mapped_column(String(32), unique=True)
    name: Mapped[str] = mapped_column(String(64))
    max_students: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    max_staff: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # everyone except students
    features: Mapped[list] = mapped_column(JSON, default=list)
    price_monthly_uzs: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # informational, not final
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class CenterSubscription(Base):
    """A center's current plan. One row per center (history lives in the audit
    log). Centers without a row keep the legacy, unlimited behaviour.

    status: trial | active | past_due | expired. `grace_until` extends full
    access after `current_period_end`; once both have passed the center is
    read-only (nothing is ever deleted)."""

    __tablename__ = "center_subscriptions"
    __table_args__ = (
        UniqueConstraint("center_id", name="uq_center_subscription_center"),
        CheckConstraint("status in ('trial','active','past_due','expired')", name="ck_center_subscription_status"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    center_id: Mapped[str] = mapped_column(String(36), ForeignKey("education_centers.id"), index=True)
    plan_id: Mapped[str] = mapped_column(String(36), ForeignKey("center_plans.id"))
    status: Mapped[str] = mapped_column(String(16), default="active")
    current_period_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    grace_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class GuardianInvite(Base):
    """A one-time secret that lets someone ask to be linked to a student.

    kind=child_code: made by the student, a short code the parent types in.
    kind=center_link: made by center staff for one of the center's students, a
    long URL token. Only the SHA-256 is stored; both expire and work once."""

    __tablename__ = "guardian_invites"
    __table_args__ = (
        Index("ix_guardian_invites_token", "token_hash", unique=True),
        CheckConstraint("kind in ('child_code','center_link')", name="ck_guardian_invite_kind"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    kind: Mapped[str] = mapped_column(String(16))
    student_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    center_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("education_centers.id"), nullable=True)
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    token_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    used_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class GuardianLink(Base):
    """Verified parent/guardian <-> student relationship.

    pending               child-code path: waiting for the student to confirm
    verification_required center path: waiting for center staff to confirm
    active                the guardian may see the allowed data
    revoked / rejected    ended by either side / refused (can be re-requested)

    `center_id` set = access limited to that center; NULL = every active center
    the student belongs to. Nobody gets access from a name or phone number: the
    link only becomes active through the confirmation of the student or of the
    center that vouched for it."""

    __tablename__ = "guardian_links"
    __table_args__ = (
        UniqueConstraint("guardian_id", "student_id", name="uq_guardian_student"),
        CheckConstraint(
            "status in ('pending','verification_required','active','revoked','rejected')", name="ck_guardian_link_status"
        ),
        CheckConstraint("method in ('child_code','center_invite')", name="ck_guardian_link_method"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    guardian_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    student_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(24), default="pending")
    method: Mapped[str] = mapped_column(String(16))
    center_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("education_centers.id"), nullable=True, index=True)
    relationship_kind: Mapped[str] = mapped_column(String(16), default="guardian")  # father | mother | guardian | other
    decided_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class GuardianPreference(Base):
    """What a guardian wants to receive. Everything outgoing is opt-in:
    Telegram is off until the guardian turns it on (and has linked the bot),
    scores are left out of Telegram unless `include_scores`, and the weekly
    report is `off` until chosen. The category switches apply to the portal
    feed as well as Telegram."""

    __tablename__ = "guardian_preferences"
    __table_args__ = (CheckConstraint("weekly_report in ('off','weekly','monthly')", name="ck_guardian_pref_weekly"),)

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), primary_key=True)
    telegram_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    include_scores: Mapped[bool] = mapped_column(Boolean, default=False)
    notify_exams: Mapped[bool] = mapped_column(Boolean, default=True)  # exam scheduled / reminder
    notify_results: Mapped[bool] = mapped_column(Boolean, default=True)  # test completed / result released
    notify_announcements: Mapped[bool] = mapped_column(Boolean, default=True)
    weekly_report: Mapped[str] = mapped_column(String(8), default="off")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class GuardianDelivery(Base):
    """Outgoing Telegram message queue for guardians.

    `dedupe_key` is unique, so the same event can never be queued twice.
    status: queued -> sending -> sent | failed (gave up) | skipped (opted out,
    expired). Retries use exponential backoff via `next_attempt_at`."""

    __tablename__ = "guardian_deliveries"
    __table_args__ = (
        Index("ix_guardian_deliveries_due", "status", "next_attempt_at"),
        UniqueConstraint("dedupe_key", name="uq_guardian_delivery_dedupe"),
        CheckConstraint("status in ('queued','sending','sent','failed','skipped')", name="ck_guardian_delivery_status"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    guardian_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    student_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    event: Mapped[str] = mapped_column(String(32))
    dedupe_key: Mapped[str] = mapped_column(String(160))
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(10), default="queued")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_error: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
