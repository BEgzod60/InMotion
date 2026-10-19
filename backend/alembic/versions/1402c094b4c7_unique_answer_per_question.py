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
    op.execute(
        """
        DELETE FROM answers
        WHERE id NOT IN (
            SELECT keep_id FROM (
                SELECT id AS keep_id
                FROM answers a
                WHERE a.updated_at = (
                    SELECT MAX(b.updated_at) FROM answers b
                    WHERE b.module_session_id = a.module_session_id
                      AND b.question_id = a.question_id
                )
                GROUP BY a.module_session_id, a.question_id
            ) AS keepers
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
