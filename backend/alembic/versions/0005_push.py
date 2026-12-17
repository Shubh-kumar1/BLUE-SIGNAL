"""Device subscriptions for encrypted Web Push."""
from alembic import op
import sqlalchemy as sa

revision = "0005_push"
down_revision = "0004_authority_review"


def upgrade():
    op.create_table(
        "push_subscriptions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("endpoint", sa.String(1500), nullable=False, unique=True),
        sa.Column("p256dh", sa.String(87), nullable=False),
        sa.Column("auth", sa.String(22), nullable=False),
    )


def downgrade():
    op.drop_table("push_subscriptions")
