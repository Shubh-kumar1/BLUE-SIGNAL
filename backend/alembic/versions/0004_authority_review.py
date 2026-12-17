"""Record human verifications and persist report photos independently of local disk."""
from alembic import op
import sqlalchemy as sa

revision = "0004_authority_review"
down_revision = "0003_durable_ai_jobs"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("reports") as batch:
        batch.add_column(sa.Column("verified_by", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True))
        batch.create_foreign_key("fk_report_reviewer", "users", ["verified_by"], ["id"])
    op.create_table(
        "report_photos",
        sa.Column("post_id", sa.Integer(), sa.ForeignKey("posts.id", ondelete="CASCADE"),
                  primary_key=True, autoincrement=False),
        sa.Column("content_type", sa.String(32), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
    )
    # Older releases called successful AI inference verification. Preserve that
    # distinction in the post status, but require a human to confirm the report.
    op.execute("UPDATE posts SET status='legacy_review' WHERE status='verified'")
    op.execute("UPDATE reports SET verified=false WHERE verified=true")


def downgrade():
    conn = op.get_bind()
    if conn.scalar(sa.text("SELECT COUNT(*) FROM report_photos")) or conn.scalar(
        sa.text("SELECT COUNT(*) FROM reports WHERE verified_by IS NOT NULL")
    ):
        raise RuntimeError("Archive report photos and review records before downgrading.")
    op.execute("UPDATE reports SET verified=true WHERE post_id IN (SELECT id FROM posts WHERE status='legacy_review')")
    op.execute("UPDATE posts SET status='verified' WHERE status='legacy_review'")
    op.drop_table("report_photos")
    with op.batch_alter_table("reports") as batch:
        batch.drop_constraint("fk_report_reviewer", type_="foreignkey")
        batch.drop_column("verified_at")
        batch.drop_column("verified_by")
