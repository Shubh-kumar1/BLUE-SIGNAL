"""Keep independent review history without changing model predictions."""
from alembic import op
import sqlalchemy as sa

revision = "0009_feedback"
down_revision = "0008_spatial"


def upgrade():
    op.create_table(
        "prediction_feedback",
        sa.Column("report_id", sa.Integer(), sa.ForeignKey("reports.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("kind", sa.String(8), primary_key=True),
        sa.Column("revision", sa.Integer(), primary_key=True),
        sa.Column("decision", sa.JSON(), nullable=False),
    )


def downgrade():
    op.drop_table("prediction_feedback")
