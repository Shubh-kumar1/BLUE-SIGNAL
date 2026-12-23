"""Index valid WGS84 report locations, including writes from Neon functions."""
from alembic import op
from sqlalchemy import text

revision = "0008_spatial"
down_revision = "0007_vectors"


def upgrade():
    db = op.get_bind()
    if db.dialect.name != "postgresql" or not db.scalar(text(
        "SELECT EXISTS (SELECT FROM pg_available_extensions WHERE name='postgis')"
    )):
        return
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute("""CREATE INDEX ix_reports_geog ON reports USING gist
        ((ST_SetSRID(ST_MakePoint(longitude,latitude),4326)::geography))
        WHERE latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180""")


def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP INDEX IF EXISTS ix_reports_geog")
