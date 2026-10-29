import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Test(Base):
    __tablename__ = "tests"
    __test__ = False  # not a pytest test case — name collides with "tests" table

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | review | published
    price_type: Mapped[str] = mapped_column(String(16), default="free")  # free | paid
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # Catalog metadata — all nullable so every pre-existing SAT test keeps
    # working untouched; an uncategorised test simply lands under "Testlar".
    category_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("categories.id"), nullable=True, index=True
    )
    language_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("languages.id"), nullable=True, index=True
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    level: Mapped[str] = mapped_column(String(16), default="medium")  # easy | medium | hard
    cover_image_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    modules: Mapped[list["Module"]] = relationship(back_populates="test", cascade="all, delete-orphan")


class Module(Base):
    __tablename__ = "modules"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    test_id: Mapped[str] = mapped_column(String(36), ForeignKey("tests.id"), index=True)
    section: Mapped[str] = mapped_column(String(8))  # rw | math
    stage: Mapped[int] = mapped_column(Integer)  # 1 | 2
    difficulty: Mapped[str] = mapped_column(String(8), default="base")  # base | easy | hard
    duration_seconds: Mapped[int] = mapped_column(Integer)

    test: Mapped["Test"] = relationship(back_populates="modules")
    questions: Mapped[list["Question"]] = relationship(
        back_populates="module", cascade="all, delete-orphan", order_by="Question.order"
    )


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    module_id: Mapped[str] = mapped_column(String(36), ForeignKey("modules.id"), index=True)
    order: Mapped[int] = mapped_column(Integer)
    type: Mapped[str] = mapped_column(String(8))  # mcq | spr
    passage: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    prompt: Mapped[str] = mapped_column(Text)
    options: Mapped[dict] = mapped_column(JSON, default=dict)  # {"A": "...", "B": "...", ...} for mcq
    answer: Mapped[str] = mapped_column(String(255))  # "A".."D" for mcq, raw value for spr
    # Figure URLs, referenced from the text as [IMG_1], [IMG_2], ... — the
    # placeholder scheme the AI-import pipeline writes.
    images: Mapped[list] = mapped_column(JSON, default=list)
    domain: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    difficulty: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    explanation_uz: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    median_time_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    module: Mapped["Module"] = relationship(back_populates="questions")
