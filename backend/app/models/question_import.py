import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class QuestionImport(Base):
    """One .docx upload run through the AI-import pipeline. Tech spec:
    "Yuklash — .docx + metadata ... Fayl xeshi saqlanadi; xuddi shu fayl
    qayta yuklansa, AI qayta chaqirilmaydi" — `file_hash` is unique so a
    re-upload short-circuits to the cached result.
    """

    __tablename__ = "question_imports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    test_id: Mapped[str] = mapped_column(String(36), ForeignKey("tests.id"), index=True)
    module_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("modules.id"), nullable=True
    )
    original_filename: Mapped[str] = mapped_column(String(255))
    file_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(16), default="parsed")  # parsed | confirmed
    uploaded_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    drafts: Mapped[list["ImportDraftQuestion"]] = relationship(
        back_populates="import_", cascade="all, delete-orphan", order_by="ImportDraftQuestion.order"
    )


class ImportDraftQuestion(Base):
    """A single question as the AI-import pipeline parsed it — not yet a
    real `Question` row. Tech spec review screen: "chapda asl matn,
    o'ngda talaba ko'radigan ko'rinish; har savolda 'Tasdiqlash /
    Tahrirlash / Rad etish'; sariq belgilangan savollar birinchi chiqadi".
    """

    __tablename__ = "import_draft_questions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    import_id: Mapped[str] = mapped_column(String(36), ForeignKey("question_imports.id"), index=True)
    order: Mapped[int] = mapped_column(Integer)
    source_lines: Mapped[list] = mapped_column(JSON, default=list)
    raw_text: Mapped[str] = mapped_column(Text, default="")

    type: Mapped[str] = mapped_column(String(8), default="mcq")
    prompt: Mapped[str] = mapped_column(Text, default="")
    passage: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    options: Mapped[dict] = mapped_column(JSON, default=dict)
    images: Mapped[list] = mapped_column(JSON, default=list)
    answer: Mapped[str] = mapped_column(String(255), default="")
    domain: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    difficulty: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    explanation_uz: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | confirmed | rejected
    flagged: Mapped[bool] = mapped_column(default=False)
    flag_reasons: Mapped[list] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(String(8), default="rule")  # rule | ai | manual

    import_: Mapped["QuestionImport"] = relationship(back_populates="drafts")
