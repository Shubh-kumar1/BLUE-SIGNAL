"""Run the same graph for a leased report, committing results atomically."""

from datetime import datetime, timezone
import json
import time
import os
from urllib.parse import urlsplit

import psycopg
from psycopg.rows import dict_row
from graph_core import RESCUE, build_graph, decision
from matching import document, distance, possible

MODEL = "multilingual-minilm-l12-v2-q8"


def connect():
    url = urlsplit(os.environ["DATABASE_URL"])._replace(path="/bluesignal").geturl()
    return psycopg.connect(url, row_factory=dict_row, connect_timeout=6)


def index_report(report_id, embed):
    with connect() as db:
        row = db.execute(
            """SELECT p.title,p.description,p.location_name FROM reports r
             JOIN posts p ON r.post_id=p.id JOIN ai_jobs j ON j.report_id=r.id
             WHERE r.id=%s AND j.status='processing' AND j.attempts=0""",
            (report_id,),
        ).fetchone()
    if not row:
        return False
    doc = document(row["title"], row["description"], row["location_name"])
    vector = json.dumps(embed.encode([doc])[0], allow_nan=False)
    with connect() as db:
        db.execute(
            """INSERT INTO report_vectors(report_id,embedding,model)
              SELECT report_id,%s::vector,%s FROM ai_jobs WHERE report_id=%s
              AND status='processing' AND attempts=0 ON CONFLICT DO NOTHING""",
            (vector, MODEL, report_id),
        )
    return True


def run(report_id, score):
    with connect() as db:
        row = db.execute(
            """SELECT p.title,p.description,p.location_name,p.media_url,f.content,
                            r.latitude,r.longitude,r.created_at,j.locked_at
                     FROM reports r JOIN posts p ON p.id=r.post_id
                     JOIN ai_jobs j ON j.report_id=r.id
                     LEFT JOIN report_photos f ON f.post_id=p.id
                     WHERE r.id=%s AND j.status='processing' AND j.attempts=0""",
            (report_id,),
        ).fetchone()
    if not row or (row["media_url"] and not row["content"]):
        return False
    text = row["title"] + ". " + row["description"]
    scores = {}

    def screen(state):
        return {"rescue": bool(RESCUE.search(row["title"] + " " + row["description"]))}

    def analyze(state):
        for kind, payload in [
            ("text", text[:1500].encode()),
            ("photo", row["content"]),
        ]:
            if payload:
                scores[kind] = score(kind, payload)
                scores[kind]["analyzed_at"] = datetime.now(timezone.utc).isoformat()
        return {"scored": True}

    # Acquire the database connection only after local inference has finished.
    from contextlib import ExitStack

    with ExitStack() as stack:
        db = None

        def index(state):
            nonlocal db
            db = stack.enter_context(connect())
            for delay in (0, 0.1, 0.25, 0.5, 1, 2, 3, 4, 5):
                time.sleep(delay)
                present = db.execute(
                    "SELECT 1 FROM report_vectors WHERE report_id=%s AND model=%s",
                    (report_id, MODEL),
                ).fetchone()
                db.commit()  # Release the pooled transaction before waiting.
                if present:
                    break
            else:
                raise RuntimeError("Index timeout")
            # Serialize the short comparison transaction for simultaneous reports.
            db.execute("SELECT pg_advisory_xact_lock(28743091)")
            owned = db.execute(
                """SELECT 1 FROM ai_jobs WHERE report_id=%s AND status='processing'
                                AND attempts=0 AND locked_at=%s FOR UPDATE""",
                (report_id, row["locked_at"]),
            ).fetchone()
            if not owned:
                raise RuntimeError("Lease expired")
            return {"indexed": True}

        def compare(state):
            lat, lon = row["latitude"], row["longitude"]
            if lat is None or lon is None:
                return {"check": "missing location", "matches": []}
            candidates = db.execute(
                """SELECT r.id,r.latitude,r.longitude,
                  1-(v.embedding <=> src.embedding) AS similarity
                FROM report_vectors src JOIN report_vectors v ON v.model=src.model AND v.report_id<>src.report_id
                JOIN reports r ON r.id=v.report_id WHERE src.report_id=%s
                AND r.created_at BETWEEN %s::timestamptz-interval '2 hours' AND %s::timestamptz+interval '2 hours'
                AND r.latitude BETWEEN %s AND %s AND r.longitude IS NOT NULL
                ORDER BY similarity DESC""",
                (
                    report_id,
                    row["created_at"],
                    row["created_at"],
                    lat - 0.003,
                    lat + 0.003,
                ),
            )
            ids = [
                r["id"]
                for r in candidates
                if possible(
                    r["similarity"],
                    distance(lat, lon, r["latitude"], r["longitude"]),
                    0,
                )
            ]
            return {"check": "ready", "matches": ids[:5]}

        def save(state):
            scores["triage"] = decision(state, scores)
            db.execute(
                """UPDATE reports SET browser_analysis=
                        (coalesce(browser_analysis::jsonb,'{}'::jsonb) || %s::jsonb)::json WHERE id=%s""",
                (json.dumps(scores, allow_nan=False), report_id),
            )
            db.execute(
                """UPDATE ai_jobs SET status='completed',locked_at=NULL,attempts=1,
                        updated_at=clock_timestamp() WHERE report_id=%s""",
                (report_id,),
            )
            return {"saved": True}

        return build_graph(screen, analyze, index, compare, save).invoke(
            {"report_id": report_id}
        )["saved"]
