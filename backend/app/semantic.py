"""Exact cosine retrieval on the free Postgres tier. Suggestions never change reports."""
from datetime import timedelta
import json
import math
import os
from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, text

from app.database import SessionLocal
from app.models.post import Post
from app.models.report import Report
from app.security import authority_user
from app.services.server_scores import infer

router = APIRouter(prefix="/api/auth/authority", dependencies=[Depends(authority_user)])
MODEL = "multilingual-minilm-l12-v2-q8"
SEARCH = """SELECT report_id AS id, 1-(embedding <=> CAST(:query AS vector)) AS similarity
            FROM report_vectors WHERE model=:model
            ORDER BY embedding <=> CAST(:query AS vector), report_id DESC LIMIT 50"""
CANDIDATES = """SELECT v.report_id AS id, 1-(v.embedding <=> src.embedding) AS similarity,
              r.latitude, r.longitude, r.created_at
              FROM report_vectors src JOIN report_vectors v ON src.model=v.model AND src.report_id<>v.report_id
              JOIN reports r ON r.id=v.report_id
              WHERE src.report_id=:id AND r.created_at BETWEEN :start AND :end
              AND r.latitude BETWEEN :south AND :north"""


def enabled():
    return os.getenv("VECTOR_SEARCH") == "true"


def vector(value):
    return json.dumps(infer("embed.py", [], json.dumps([value]).encode())[0], allow_nan=False)


@lru_cache(maxsize=64)
def query_vector(query):
    return vector(query)


def index_report(report_id):
    with SessionLocal() as db:
        if db.scalar(text("SELECT 1 FROM report_vectors WHERE report_id=:id"), {"id":report_id}):
            return True
        row = db.get(Report, report_id)
        if row is None:
            return False
        post = db.get(Post, row.post_id)
        value = document(post.title, post.description, post.location_name)
    embedding = vector(value)
    with SessionLocal() as db:
        db.execute(text("""INSERT INTO report_vectors(report_id,embedding,model)
                        VALUES (:id, CAST(:embedding AS vector),:model) ON CONFLICT DO NOTHING"""),
                   {"id":report_id, "embedding":embedding, "model":MODEL})
        db.commit()
    return True


def document(title, description, location):
    return ". ".join(s for s in (location, title if title != description else "", description)
                     if s and s not in ("Pinned location", "Flood report"))[:1500] or "Flood report"


def distance(lat, lon, other_lat, other_lon):
    y, x = math.radians(other_lat-lat), math.radians(other_lon-lon)
    h = math.sin(y/2)**2 + math.cos(math.radians(lat))*math.cos(math.radians(other_lat))*math.sin(x/2)**2
    return 12742000 * math.asin(math.sqrt(min(1, h)))


def possible(similarity, metres, minutes):
    return similarity >= 0.45 and metres <= 300 and minutes <= 120


class Search(BaseModel):
    query: str = Field(min_length=1, max_length=240)


@router.post("/semantic")
def search(payload: Search):
    if not enabled():
        raise HTTPException(503, "Search unavailable")
    phrase = payload.query.strip().casefold()
    if not phrase:
        raise HTTPException(422, "Enter a query")
    with SessionLocal() as db:
        if not db.scalar(text("SELECT 1 FROM report_vectors LIMIT 1")):
            return {"matches": []}
    try:
        embedding = query_vector(phrase)
    except Exception:
        raise HTTPException(503, "Embedding model unavailable")
    with SessionLocal() as db:
        rows = db.execute(text(SEARCH), {"query":embedding, "model":MODEL}).mappings()
        return {"matches": [dict(row) for row in rows if row.similarity >= .28]}


@router.get("/hotspots/{report_id:int}/duplicates")
def duplicates(report_id: int):
    if not enabled():
        raise HTTPException(503, "Search unavailable")
    with SessionLocal() as db:
        src = db.get(Report, report_id)
        if not src:
            raise HTTPException(404, "Report not found")
        if src.latitude is None or src.longitude is None:
            return {"state":"missing location", "matches":[]}
        if not db.scalar(text("SELECT 1 FROM report_vectors WHERE report_id=:id"), {"id": report_id}):
            return {"state":"not indexed", "matches":[]}
        rows = db.execute(text(CANDIDATES).columns(created_at=DateTime(timezone=True)), {
            "id":report_id, "start":src.created_at-timedelta(hours=2),
            "end":src.created_at+timedelta(hours=2), "south":src.latitude-.003, "north":src.latitude+.003
        }).mappings()
        matches = []
        for row in rows:
            if row.longitude is None:
                continue
            metres = distance(src.latitude,src.longitude,row.latitude,row.longitude)
            minutes = abs((src.created_at-row.created_at).total_seconds())/60
            if possible(row.similarity,metres,minutes):
                matches.append(dict(id=row.id, similarity=row.similarity, metres=round(metres), minutes=round(minutes)))
        return {"state":"ready", "matches":sorted(matches,key=lambda x:-x["similarity"])[:5]}
