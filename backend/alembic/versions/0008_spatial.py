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
    op.execute("""ALTER TABLE reports ADD COLUMN geo_point geography(Point,4326)
        GENERATED ALWAYS AS (CASE WHEN latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
        THEN ST_SetSRID(ST_MakePoint(longitude,latitude),4326)::geography END) STORED""")
    op.execute("CREATE INDEX ix_reports_geog ON reports USING gist (geo_point)")


def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE reports DROP COLUMN IF EXISTS geo_point")
