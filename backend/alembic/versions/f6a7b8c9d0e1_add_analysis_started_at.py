"""add analysis_started_at to repos

Startup recovery used to mark every repo in 'running' or 'queued' as failed.
With more than one API instance (or a rolling deploy) that reaps analyses which
are still running elsewhere. Recording when an analysis started lets recovery
reap only runs that are genuinely too old to still be alive.

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
"""
from alembic import op
import sqlalchemy as sa

revision = "f6a7b8c9d0e1"
down_revision = "e5f6a7b8c9d0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("repos", sa.Column("analysis_started_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("repos", "analysis_started_at")
