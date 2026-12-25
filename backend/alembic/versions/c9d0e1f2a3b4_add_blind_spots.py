"""add blind spots

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "c9d0e1f2a3b4"
down_revision = "b8c9d0e1f2a3"
branch_labels = None
depends_on = None


def upgrade():
    repo = lambda **kw: sa.Column("repo_id", UUID(as_uuid=True), sa.ForeignKey("repos.id", ondelete="CASCADE"), **kw)
    op.create_table(
        "blind_spot_maps",
        repo(primary_key=True),
        sa.Column("commit", sa.String()),
        sa.Column("files", JSONB(), nullable=False),
        sa.Column("watching", sa.Boolean(), nullable=False),
        sa.Column("checked_at", sa.DateTime()),
        sa.Column("job", sa.String()),
        sa.Column("job_started_at", sa.DateTime()),
        sa.Column("error", sa.String()),
    )
    op.create_table(
        "blind_spot_questions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        repo(nullable=False),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("path", sa.String(), nullable=False),
        sa.Column("fingerprint", JSONB(), nullable=False),
        sa.Column("commit", sa.String()),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("question", sa.Text()),
        sa.Column("options", JSONB()),
        sa.Column("answer", sa.Integer()),
        sa.Column("explanation", sa.Text()),
        sa.Column("evidence", JSONB()),
        sa.Column("choice", sa.Integer()),
        sa.Column("correct", sa.Boolean()),
        sa.Column("log", JSONB()),
        sa.Column("tokens_in", sa.Integer(), nullable=False),
        sa.Column("tokens_out", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_blind_spot_questions_repo_id", "blind_spot_questions", ["repo_id"])


def downgrade():
    op.drop_table("blind_spot_questions")
    op.drop_table("blind_spot_maps")
