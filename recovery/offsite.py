"""One snapshot, one encrypted artifact, one disposable restore."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

import psycopg2
from psycopg2 import sql

ROOT = Path(os.environ["RUNNER_TEMP"]) / "vault"
DUMP = ROOT / "live.dump"
MANIFEST = ROOT / "manifest"
RECIPIENT = "age17tdqr5hax6uy0xxteeecj3j8ynvcd94wkzwx05j72zs0tgd35ajqdm6yyx"


def fingerprint(db):
    with db.cursor() as cur:
        cur.execute("SET LOCAL TIME ZONE 'UTC'")
        cur.execute("SELECT extname FROM pg_extension")
        if not {"vector", "postgis"} <= {r[0] for r in cur}:
            raise RuntimeError("Missing extensions")
        cur.execute("""SELECT tablename FROM pg_tables WHERE schemaname='public'
                       AND tablename <> 'spatial_ref_sys' ORDER BY tablename""")
        tables = [r[0] for r in cur]
        if not {"users", "reports", "report_photos", "report_vectors", "ai_jobs"} <= set(tables):
            raise RuntimeError("Missing tables")
        result = {}
        for table in tables:
            cur.execute(sql.SQL("""SELECT sha256(convert_to(to_jsonb(t)::text,'UTF8')) AS h
                                   FROM public.{} t ORDER BY h""").format(sql.Identifier(table)))
            digest = hashlib.sha256()
            for row in cur:
                digest.update(row[0])
            result[table] = [cur.rowcount, digest.hexdigest()]
        return result


def capture():
    if not os.environ.get("PGHOST") or not os.environ.get("PGPASSWORD"):
        raise RuntimeError("Reader not configured")
    with psycopg2.connect("") as db:
        db.set_session(isolation_level="REPEATABLE READ", readonly=True)
        with db.cursor() as cur:
            cur.execute("SELECT pg_export_snapshot()")
            snapshot = cur.fetchone()[0]
        subprocess.run(["pg_dump", "-Fc", "--no-password", "--no-acl", "--no-owner",
                        "--lock-wait-timeout=15000", "--snapshot", snapshot, "-f", DUMP],
                       check=True, stderr=subprocess.DEVNULL)
        MANIFEST.write_text(json.dumps(fingerprint(db)))
    if not 0 < DUMP.stat().st_size <= 10 * 1024**2:
        raise RuntimeError("Archive outside free storage budget")
    subprocess.run(["age", "-r", RECIPIENT, "-o", ROOT / "bluesignal.dump.age", DUMP], check=True)


def check():
    if Path(os.environ["PGHOST"]) != ROOT or not ROOT.is_absolute():
        raise RuntimeError("Expected private socket")
    subprocess.run(["pg_restore", "--no-owner", "--no-acl", "--single-transaction",
                    "--exit-on-error", "-d", "drill", DUMP], check=True, stderr=subprocess.DEVNULL)
    with psycopg2.connect(dbname="drill") as db:
        actual = fingerprint(db)
        if actual != json.loads(MANIFEST.read_text()):
            raise RuntimeError("Data mismatch")
        print(f"Verified {len(actual)} application tables, PostGIS and pgvector")


if __name__ == "__main__":
    try:
        {"capture": capture, "check": check}[sys.argv[1]]()
    except Exception as exc:
        # Database errors may include values or SQL. Never print those in public logs.
        sys.exit(f"{sys.argv[1]} failed at {exc.__traceback__.tb_next.tb_lineno if exc.__traceback__.tb_next else 0} ({type(exc).__name__})")
