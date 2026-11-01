"""unique answer per question

Revision ID: 1402c094b4c7
Revises: 83b9e1d31d76
Create Date: 2026-10-19 17:18:14.774381

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '1402c094b4c7'
down_revision: Union[str, None] = '83b9e1d31d76'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Clear duplicates left behind before the constraint existed: autosave
    # could insert two rows for one question when writes raced. Keep the most
    # recently updated row for each (module_session_id, question_id).
    # Written without GROUP BY on a non-aggregated column so PostgreSQL accepts
    # it too; ties on updated_at are broken by id, so exactly one row survives.
    op.execute(
        """
        DELETE FROM answers
        WHERE EXISTS (
            SELECT 1 FROM answers b
            WHERE b.module_session_id = answers.module_session_id
              AND b.question_id = answers.question_id
              AND (b.updated_at > answers.updated_at
                   OR (b.updated_at = answers.updated_at AND b.id > answers.id))
        )
        """
    )
    with op.batch_alter_table("answers") as batch_op:
        batch_op.create_unique_constraint(
            "uq_answer_per_question", ["module_session_id", "question_id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("answers") as batch_op:
        batch_op.drop_constraint("uq_answer_per_question", type_="unique")
