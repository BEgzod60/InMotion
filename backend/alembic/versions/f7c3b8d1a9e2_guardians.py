"""guardian links and invites (parent portal)

Additive: two new tables, nothing existing is touched.

Revision ID: f7c3b8d1a9e2
Revises: e5a8c3b7d2f1
Create Date: 2026-11-04 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f7c3b8d1a9e2'
down_revision: Union[str, None] = 'e5a8c3b7d2f1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'guardian_invites',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('kind', sa.String(length=16), nullable=False),
        sa.Column('student_id', sa.String(length=36), nullable=False),
        sa.Column('center_id', sa.String(length=36), nullable=True),
        sa.Column('created_by', sa.String(length=36), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('used_by', sa.String(length=36), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("kind in ('child_code','center_link')", name='ck_guardian_invite_kind'),
        sa.ForeignKeyConstraint(['center_id'], ['education_centers.id']),
        sa.ForeignKeyConstraint(['created_by'], ['users.id']),
        sa.ForeignKeyConstraint(['student_id'], ['users.id']),
        sa.ForeignKeyConstraint(['used_by'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_guardian_invites_student_id', 'guardian_invites', ['student_id'])
    op.create_index('ix_guardian_invites_token', 'guardian_invites', ['token_hash'], unique=True)
    op.create_table(
        'guardian_links',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('guardian_id', sa.String(length=36), nullable=False),
        sa.Column('student_id', sa.String(length=36), nullable=False),
        sa.Column('status', sa.String(length=24), nullable=False),
        sa.Column('method', sa.String(length=16), nullable=False),
        sa.Column('center_id', sa.String(length=36), nullable=True),
        sa.Column('relationship_kind', sa.String(length=16), nullable=False),
        sa.Column('decided_by', sa.String(length=36), nullable=True),
        sa.Column('decided_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('revoked_by', sa.String(length=36), nullable=True),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status in ('pending','verification_required','active','revoked','rejected')", name='ck_guardian_link_status'),
        sa.CheckConstraint("method in ('child_code','center_invite')", name='ck_guardian_link_method'),
        sa.ForeignKeyConstraint(['center_id'], ['education_centers.id']),
        sa.ForeignKeyConstraint(['decided_by'], ['users.id']),
        sa.ForeignKeyConstraint(['guardian_id'], ['users.id']),
        sa.ForeignKeyConstraint(['revoked_by'], ['users.id']),
        sa.ForeignKeyConstraint(['student_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('guardian_id', 'student_id', name='uq_guardian_student'),
    )
    op.create_index('ix_guardian_links_guardian_id', 'guardian_links', ['guardian_id'])
    op.create_index('ix_guardian_links_student_id', 'guardian_links', ['student_id'])
    op.create_index('ix_guardian_links_center_id', 'guardian_links', ['center_id'])


def downgrade() -> None:
    op.drop_table('guardian_links')
    op.drop_table('guardian_invites')
