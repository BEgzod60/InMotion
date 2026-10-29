"""catalog: categories, languages, courses, enrollments + test metadata

Revision ID: a1c3e5f70b21
Revises: 84666ccf2cc6
Create Date: 2026-10-29

Purely additive: new tables plus nullable columns on `tests`. No existing
column is altered or dropped, so published tests and in-flight attempts are
unaffected.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = 'a1c3e5f70b21'
down_revision: Union[str, None] = '84666ccf2cc6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "categories",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("slug", sa.String(64), nullable=False),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("icon", sa.String(64), nullable=False, server_default="BookOpen"),
        sa.Column("accent", sa.String(16), nullable=True),
        sa.Column("parent_id", sa.String(36), sa.ForeignKey("categories.id"), nullable=True),
        sa.Column("order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("show_in_nav", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_categories_slug", "categories", ["slug"], unique=True)
    op.create_index("ix_categories_parent_id", "categories", ["parent_id"])

    op.create_table(
        "languages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(8), nullable=False),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("native_name", sa.String(128), nullable=True),
        sa.Column("flag", sa.String(16), nullable=True),
        sa.Column("category_id", sa.String(36), sa.ForeignKey("categories.id"), nullable=True),
        sa.Column("order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_languages_code", "languages", ["code"], unique=True)
    op.create_index("ix_languages_category_id", "languages", ["category_id"])

    op.create_table(
        "courses",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("slug", sa.String(128), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("cover_image_url", sa.String(512), nullable=True),
        sa.Column("level", sa.String(16), nullable=False, server_default="beginner"),
        sa.Column("category_id", sa.String(36), sa.ForeignKey("categories.id"), nullable=True),
        sa.Column("language_id", sa.String(36), sa.ForeignKey("languages.id"), nullable=True),
        sa.Column("price_type", sa.String(16), nullable=False, server_default="free"),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_courses_slug", "courses", ["slug"], unique=True)
    op.create_index("ix_courses_category_id", "courses", ["category_id"])
    op.create_index("ix_courses_language_id", "courses", ["language_id"])

    op.create_table(
        "course_modules",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("course_id", sa.String(36), sa.ForeignKey("courses.id"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("order", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("ix_course_modules_course_id", "course_modules", ["course_id"])

    op.create_table(
        "lessons",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("module_id", sa.String(36), sa.ForeignKey("course_modules.id"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("video_url", sa.String(512), nullable=True),
        sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_free", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_lessons_module_id", "lessons", ["module_id"])

    op.create_table(
        "course_enrollments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("course_id", sa.String(36), sa.ForeignKey("courses.id"), nullable=False),
        sa.Column("last_lesson_id", sa.String(36), sa.ForeignKey("lessons.id"), nullable=True),
        sa.Column("completed_lesson_ids", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "course_id", name="uq_enrollment_once"),
    )
    op.create_index("ix_course_enrollments_user_id", "course_enrollments", ["user_id"])
    op.create_index("ix_course_enrollments_course_id", "course_enrollments", ["course_id"])

    with op.batch_alter_table("tests") as batch:
        batch.add_column(sa.Column("category_id", sa.String(36), nullable=True))
        batch.add_column(sa.Column("language_id", sa.String(36), nullable=True))
        batch.add_column(sa.Column("description", sa.Text(), nullable=True))
        batch.add_column(sa.Column("instructions", sa.Text(), nullable=True))
        batch.add_column(sa.Column("level", sa.String(16), nullable=False, server_default="medium"))
        batch.add_column(sa.Column("cover_image_url", sa.String(512), nullable=True))
        batch.create_foreign_key("fk_tests_category", "categories", ["category_id"], ["id"])
        batch.create_foreign_key("fk_tests_language", "languages", ["language_id"], ["id"])
    op.create_index("ix_tests_category_id", "tests", ["category_id"])
    op.create_index("ix_tests_language_id", "tests", ["language_id"])


def downgrade() -> None:
    op.drop_index("ix_tests_language_id", table_name="tests")
    op.drop_index("ix_tests_category_id", table_name="tests")
    with op.batch_alter_table("tests") as batch:
        batch.drop_column("cover_image_url")
        batch.drop_column("level")
        batch.drop_column("instructions")
        batch.drop_column("description")
        batch.drop_column("language_id")
        batch.drop_column("category_id")

    op.drop_table("course_enrollments")
    op.drop_table("lessons")
    op.drop_table("course_modules")
    op.drop_table("courses")
    op.drop_table("languages")
    op.drop_table("categories")
