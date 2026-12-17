"""Keep browser model predictions separate from human decisions."""
from alembic import op
import sqlalchemy as sa

revision = "0006_browser_analysis"
down_revision = "0005_push"


def upgrade():
    op.add_column("reports", sa.Column("browser_analysis", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("reports", "browser_analysis")
