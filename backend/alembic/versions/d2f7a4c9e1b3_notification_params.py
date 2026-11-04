"""notification params for client-side translation

Additive only: one nullable JSON column. Old rows keep their stored text.

Revision ID: d2f7a4c9e1b3
Revises: c6e2a9d4f8b1
Create Date: 2026-11-04 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd2f7a4c9e1b3'
down_revision: Union[str, None] = 'c6e2a9d4f8b1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('notifications', sa.Column('params', sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('notifications') as batch:
        batch.drop_column('params')
