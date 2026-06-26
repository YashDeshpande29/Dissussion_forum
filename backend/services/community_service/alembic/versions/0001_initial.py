"""initial schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-04-04

"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "communities",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("displayName", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), server_default=""),
        sa.Column("avatar", sa.String(), server_default=""),
        sa.Column("banner", sa.String(), server_default=""),
        sa.Column("rules", sa.Text(), server_default=""),
        sa.Column("creatorId", sa.Integer(), nullable=True),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.Column(
            "updatedAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )
    op.create_index(op.f("ix_communities_id"), "communities", ["id"], unique=False)
    op.create_index(op.f("ix_communities_name"), "communities", ["name"], unique=False)

    op.create_table(
        "community_members",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("userId", sa.Integer(), nullable=False),
        sa.Column("communityId", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(), nullable=False, server_default="member"),
        sa.Column(
            "joinedAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["communityId"], ["communities.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("userId", "communityId", name="uq_user_community"),
    )
    op.create_index(
        op.f("ix_community_members_communityId"),
        "community_members",
        ["communityId"],
        unique=False,
    )
    op.create_index(
        op.f("ix_community_members_id"), "community_members", ["id"], unique=False
    )
    op.create_index(
        op.f("ix_community_members_userId"),
        "community_members",
        ["userId"],
        unique=False,
    )

    op.create_table(
        "threads",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("content", sa.Text(), server_default=""),
        sa.Column("photo", sa.Text(), nullable=True),
        sa.Column(
            "tags",
            postgresql.ARRAY(sa.String()),
            server_default=sa.text("'{}'::varchar[]"),
            nullable=True,
        ),
        sa.Column("userId", sa.Integer(), nullable=False),
        sa.Column("communityId", sa.Integer(), nullable=False),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.Column(
            "updatedAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_threads_communityId"), "threads", ["communityId"], unique=False)
    op.create_index(op.f("ix_threads_id"), "threads", ["id"], unique=False)
    op.create_index(op.f("ix_threads_userId"), "threads", ["userId"], unique=False)

    op.create_table(
        "comments",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("userId", sa.Integer(), nullable=False),
        sa.Column("threadId", sa.Integer(), nullable=False),
        sa.Column("parentId", sa.Integer(), nullable=True),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.Column(
            "updatedAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_comments_id"), "comments", ["id"], unique=False)
    op.create_index(op.f("ix_comments_parentId"), "comments", ["parentId"], unique=False)
    op.create_index(op.f("ix_comments_threadId"), "comments", ["threadId"], unique=False)
    op.create_index(op.f("ix_comments_userId"), "comments", ["userId"], unique=False)

    op.create_table(
        "likes",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("userId", sa.Integer(), nullable=False),
        sa.Column("threadId", sa.Integer(), nullable=True),
        sa.Column("commentId", sa.Integer(), nullable=True),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("userId", "threadId", name="uq_user_thread_like"),
        sa.UniqueConstraint("userId", "commentId", name="uq_user_comment_like"),
    )
    op.create_index(op.f("ix_likes_commentId"), "likes", ["commentId"], unique=False)
    op.create_index(op.f("ix_likes_id"), "likes", ["id"], unique=False)
    op.create_index(op.f("ix_likes_threadId"), "likes", ["threadId"], unique=False)
    op.create_index(op.f("ix_likes_userId"), "likes", ["userId"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_likes_userId"), table_name="likes")
    op.drop_index(op.f("ix_likes_threadId"), table_name="likes")
    op.drop_index(op.f("ix_likes_id"), table_name="likes")
    op.drop_index(op.f("ix_likes_commentId"), table_name="likes")
    op.drop_table("likes")

    op.drop_index(op.f("ix_comments_userId"), table_name="comments")
    op.drop_index(op.f("ix_comments_threadId"), table_name="comments")
    op.drop_index(op.f("ix_comments_parentId"), table_name="comments")
    op.drop_index(op.f("ix_comments_id"), table_name="comments")
    op.drop_table("comments")

    op.drop_index(op.f("ix_threads_userId"), table_name="threads")
    op.drop_index(op.f("ix_threads_id"), table_name="threads")
    op.drop_index(op.f("ix_threads_communityId"), table_name="threads")
    op.drop_table("threads")

    op.drop_index(op.f("ix_community_members_userId"), table_name="community_members")
    op.drop_index(op.f("ix_community_members_id"), table_name="community_members")
    op.drop_index(op.f("ix_community_members_communityId"), table_name="community_members")
    op.drop_table("community_members")

    op.drop_index(op.f("ix_communities_name"), table_name="communities")
    op.drop_index(op.f("ix_communities_id"), table_name="communities")
    op.drop_table("communities")
