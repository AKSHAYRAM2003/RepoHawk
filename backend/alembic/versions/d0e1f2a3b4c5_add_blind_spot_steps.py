"""add the steps of a blind spots job

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "d0e1f2a3b4c5"
down_revision = "c9d0e1f2a3b4"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("blind_spot_maps", sa.Column("steps", JSONB()))


def downgrade():
    op.drop_column("blind_spot_maps", "steps")
