"""center roles (admin, group_manager) and B2B plans

Widens the member-role CHECK, adds center_plans / center_subscriptions and
seeds Starter / Growth / Enterprise. Existing centers get NO subscription, so
their behaviour (unlimited) does not change.

Revision ID: e5a8c3b7d2f1
Revises: d2f7a4c9e1b3
Create Date: 2026-11-04 14:00:00.000000

"""
import json
import uuid
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e5a8c3b7d2f1'
down_revision: Union[str, None] = 'd2f7a4c9e1b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = "role in ('owner','teacher','student')"
NEW = "role in ('owner','admin','teacher','group_manager','student')"

ALL_FEATURES = ["custom_tests", "live_exams", "ai_import", "export", "analytics", "parent_notifications"]
PLANS = [
    # slug, name, max_students, max_staff, features, sort
    ("starter", "Starter", 50, 3, ["custom_tests", "analytics"], 1),
    ("growth", "Growth", 300, 15, ALL_FEATURES, 2),
    ("enterprise", "Enterprise", None, None, ALL_FEATURES, 3),
]


def upgrade() -> None:
    with op.batch_alter_table('center_members') as batch:
        batch.drop_constraint('ck_center_member_role', type_='check')
        batch.create_check_constraint('ck_center_member_role', NEW)

    plans = op.create_table(
        'center_plans',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('slug', sa.String(length=32), nullable=False),
        sa.Column('name', sa.String(length=64), nullable=False),
        sa.Column('max_students', sa.Integer(), nullable=True),
        sa.Column('max_staff', sa.Integer(), nullable=True),
        sa.Column('features', sa.JSON(), nullable=False),
        sa.Column('price_monthly_uzs', sa.Integer(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('slug'),
    )
    op.create_table(
        'center_subscriptions',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('center_id', sa.String(length=36), nullable=False),
        sa.Column('plan_id', sa.String(length=36), nullable=False),
        sa.Column('status', sa.String(length=16), nullable=False),
        sa.Column('current_period_end', sa.DateTime(timezone=True), nullable=True),
        sa.Column('grace_until', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status in ('trial','active','past_due','expired')", name='ck_center_subscription_status'),
        sa.ForeignKeyConstraint(['center_id'], ['education_centers.id']),
        sa.ForeignKeyConstraint(['plan_id'], ['center_plans.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('center_id', name='uq_center_subscription_center'),
    )
    op.create_index('ix_center_subscriptions_center_id', 'center_subscriptions', ['center_id'])
    op.bulk_insert(plans, [
        {"id": str(uuid.uuid4()), "slug": s, "name": n, "max_students": ms, "max_staff": mt,
         "features": f, "price_monthly_uzs": None, "is_active": True, "sort_order": o}
        for s, n, ms, mt, f, o in PLANS
    ])


def downgrade() -> None:
    op.drop_index('ix_center_subscriptions_center_id', table_name='center_subscriptions')
    op.drop_table('center_subscriptions')
    op.drop_table('center_plans')
    # Rows with the new roles would violate the old CHECK; demote them first.
    op.execute("UPDATE center_members SET role='teacher' WHERE role IN ('admin','group_manager')")
    with op.batch_alter_table('center_members') as batch:
        batch.drop_constraint('ck_center_member_role', type_='check')
        batch.create_check_constraint('ck_center_member_role', OLD)
