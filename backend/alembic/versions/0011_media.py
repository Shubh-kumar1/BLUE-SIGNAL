"""Retain deployed clips as video and isolate new evidence streams."""
from alembic import op
import sqlalchemy as sa

revision = "0011_media"
down_revision = "0010_video"


def key(columns, adding):
    with op.batch_alter_table("video_parts", naming_convention={"pk": "video_parts_pkey"}) as table:
        table.drop_constraint("video_parts_pkey", type_="primary")
        if adding:
            table.add_column(sa.Column("kind", sa.String(8), server_default="video", nullable=False))
        else:
            table.drop_column("kind")
        table.create_primary_key("video_parts_pkey", columns)


def upgrade():
    key(["report_id", "start", "kind"], True)


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM video_parts WHERE kind <> 'video'")):
        raise RuntimeError("Archive new media before downgrade")
    key(["report_id", "start"], False)
