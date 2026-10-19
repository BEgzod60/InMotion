import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Attempt(Base):
    __tablename__ = "attempts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    test_id: Mapped[str] = mapped_column(String(36), ForeignKey("tests.id"), index=True)
    status: Mapped[str] = mapped_column(String(16), default="in_progress")  # in_progress | completed
    current_module_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    score_rw: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    score_math: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    module_sessions: Mapped[list["ModuleSession"]] = relationship(
        back_populates="attempt", cascade="all, delete-orphan"
    )


class ModuleSession(Base):
    __tablename__ = "module_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    attempt_id: Mapped[str] = mapped_column(String(36), ForeignKey("attempts.id"), index=True)
    module_id: Mapped[str] = mapped_column(String(36), ForeignKey("modules.id"), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    attempt: Mapped["Attempt"] = relationship(back_populates="module_sessions")
    answers: Mapped[list["Answer"]] = relationship(
        back_populates="module_session", cascade="all, delete-orphan"
    )


class Answer(Base):
    __tablename__ = "answers"
    # One row per question per module session. Autosave fires a write on every
    # answer/mark/eliminate, so without this two near-simultaneous writes could
    # both insert and leave duplicate rows behind.
    __table_args__ = (
        UniqueConstraint("module_session_id", "question_id", name="uq_answer_per_question"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    module_session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("module_sessions.id"), index=True
    )
    question_id: Mapped[str] = mapped_column(String(36), ForeignKey("questions.id"), index=True)
    value: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # student's answer
    marked: Mapped[bool] = mapped_column(default=False)  # "Mark for Review"
    eliminated_options: Mapped[list[str]] = mapped_column(JSON, default=list)
    highlights: Mapped[list[dict]] = mapped_column(JSON, default=list)
    time_spent_ms: Mapped[int] = mapped_column(Integer, default=0)
    visits: Mapped[int] = mapped_column(Integer, default=0)
    first_answered_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    answer_changes: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    module_session: Mapped["ModuleSession"] = relationship(back_populates="answers")
