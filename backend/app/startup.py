"""Reuse the application pool and avoid a second Python startup on wake."""
from sqlalchemy import text


def current(engine, head):
    with engine.connect() as conn:
        if not conn.scalar(text("SELECT to_regclass('alembic_version')")):
            return False
        return conn.scalars(text("SELECT version_num FROM alembic_version")).all() == [head]


def ensure_schema(engine):
    from bluesignal_weights import require_bundle
    head = (require_bundle() / "schema_head.txt").read_text(encoding="utf8").strip()
    if current(engine, head):
        return
    from alembic import command
    from alembic.config import Config
    command.upgrade(Config("alembic.ini"), "head")
    if not current(engine, head):
        raise RuntimeError("Schema does not match deployment")
