"""Bounded, resumable video evidence."""
from alembic import op
import sqlalchemy as sa

revision = "0010_video"
down_revision = "0009_feedback"


def upgrade():
    op.create_table("video_parts",
        sa.Column("report_id", sa.Integer(), sa.ForeignKey("reports.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("start", sa.Integer(), primary_key=True),
        sa.Column("upload", sa.String(36), nullable=False),
        sa.Column("created", sa.Integer(), nullable=False),
        sa.Column("total", sa.Integer(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False))


def downgrade():
    op.drop_table("video_parts")
