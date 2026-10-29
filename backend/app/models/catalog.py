"""Database-driven exam taxonomy and course catalog.

The exam engine (Test -> Module -> Question) is SAT-shaped and stays as it
is. Everything a non-developer needs to add later — a new exam category, a
new foreign language, a course — lives here instead of in frontend source,
so an admin creating "German" makes it appear in the sidebar without a
deploy.
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Category(Base):
    """A sidebar/navigation entry: SAT, IELTS, Milliy sertifikat, Tillar,
    Olimpiadalar, ... `parent_id` gives one level of nesting so "Tillar"
    can expand into its languages.
    """

    __tablename__ = "categories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(128))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Lucide icon name rendered by the frontend icon registry.
    icon: Mapped[str] = mapped_column(String(64), default="BookOpen")
    accent: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # hex, optional
    parent_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("categories.id"), nullable=True, index=True
    )
    order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Hidden from the sidebar but still usable as a tag (e.g. nested languages).
    show_in_nav: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    children: Mapped[list["Category"]] = relationship(
        back_populates="parent", cascade="all", order_by="Category.order"
    )
    parent: Mapped[Optional["Category"]] = relationship(back_populates="children", remote_side=[id])


class Language(Base):
    """A foreign language an admin can add at runtime. Attaching it to a
    category makes it show up under that category in the navigation.
    """

    __tablename__ = "languages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    code: Mapped[str] = mapped_column(String(8), unique=True, index=True)  # de, en, ru, ...
    name: Mapped[str] = mapped_column(String(128))  # "Nemis tili"
    native_name: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)  # "Deutsch"
    flag: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # emoji
    category_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("categories.id"), nullable=True, index=True
    )
    order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Course(Base):
    __tablename__ = "courses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    slug: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cover_image_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    level: Mapped[str] = mapped_column(String(16), default="beginner")  # beginner|intermediate|advanced
    category_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("categories.id"), nullable=True, index=True
    )
    language_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("languages.id"), nullable=True, index=True
    )
    price_type: Mapped[str] = mapped_column(String(16), default="free")  # free | paid
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    modules: Mapped[list["CourseModule"]] = relationship(
        back_populates="course", cascade="all, delete-orphan", order_by="CourseModule.order"
    )


class CourseModule(Base):
    __tablename__ = "course_modules"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    course_id: Mapped[str] = mapped_column(String(36), ForeignKey("courses.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    order: Mapped[int] = mapped_column(Integer, default=0)

    course: Mapped["Course"] = relationship(back_populates="modules")
    lessons: Mapped[list["Lesson"]] = relationship(
        back_populates="module", cascade="all, delete-orphan", order_by="Lesson.order"
    )


class Lesson(Base):
    __tablename__ = "lessons"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    module_id: Mapped[str] = mapped_column(String(36), ForeignKey("course_modules.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    video_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0)
    order: Mapped[int] = mapped_column(Integer, default=0)
    is_free: Mapped[bool] = mapped_column(Boolean, default=False)

    module: Mapped["CourseModule"] = relationship(back_populates="lessons")


class CourseEnrollment(Base):
    """Drives the dashboard's "Davom eting" row — real progress, no
    placeholder percentages."""

    __tablename__ = "course_enrollments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    course_id: Mapped[str] = mapped_column(String(36), ForeignKey("courses.id"), index=True)
    last_lesson_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("lessons.id"), nullable=True
    )
    completed_lesson_ids: Mapped[list] = mapped_column(JSON, default=list)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ExamPart(Base):
    """One line of an exam's published format, shown on its category page:
    a "full mock" headline entry plus its individual sections (Reading,
    Listening, ...). Purely descriptive — it does not drive the exam engine.
    """

    __tablename__ = "exam_parts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    category_id: Mapped[str] = mapped_column(String(36), ForeignKey("categories.id"), index=True)
    kind: Mapped[str] = mapped_column(String(16), default="section")  # full | section
    title: Mapped[str] = mapped_column(String(128))
    summary: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    duration_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # Free-form size of the part: "40 savol", "2 task", "3 part".
    detail: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    icon: Mapped[str] = mapped_column(String(64), default="ClipboardList")
    order: Mapped[int] = mapped_column(Integer, default=0)
