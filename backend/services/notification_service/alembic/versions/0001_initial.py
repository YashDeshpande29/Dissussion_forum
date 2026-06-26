"""initial schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-04-04

"""

from alembic import op
import sqlalchemy as sa


revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("userId", sa.Integer(), nullable=False),
        sa.Column("fromUserId", sa.Integer(), nullable=True),
        sa.Column("type", sa.String(length=50), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("read", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("threadId", sa.Integer(), nullable=True),
        sa.Column("commentId", sa.Integer(), nullable=True),
        sa.Column("communityId", sa.Integer(), nullable=True),
        sa.Column("createdAt", sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_notifications_id"), "notifications", ["id"], unique=False
    )
    op.create_index(
        op.f("ix_notifications_userId"), "notifications", ["userId"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_notifications_userId"), table_name="notifications")
    op.drop_index(op.f("ix_notifications_id"), table_name="notifications")
    op.drop_table("notifications")
