"""Versioned multilingual vectors. Local installations without pgvector still support exact search."""
from alembic import op
from sqlalchemy import text

revision = "0007_vectors"
down_revision = "0006_browser_analysis"


def upgrade():
    db = op.get_bind()
    if db.dialect.name != "postgresql" or not db.scalar(text(
            "SELECT EXISTS(SELECT FROM pg_available_extensions WHERE name='vector')")):
        return
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute("""CREATE TABLE report_vectors (
        report_id INTEGER PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
        embedding vector(384) NOT NULL, model TEXT NOT NULL,
        indexed_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
    op.execute("CREATE INDEX ix_reports_time ON reports (created_at)")
    op.execute("""INSERT INTO ai_jobs (report_id,status,attempts,created_at,updated_at)
                  SELECT id,'queued',0,now(),now() FROM reports WHERE true
                  ON CONFLICT (report_id) DO UPDATE SET status='queued',attempts=0,locked_at=NULL""")


def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP INDEX IF EXISTS ix_reports_time")
        op.execute("DROP TABLE IF EXISTS report_vectors")
