import csv
import hmac
import io
import json
import logging
import os
import re
import tempfile
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal
from app.models.feedback import Feedback

import jwt
import requests
from app import videos, push, ai_fallback, semantic
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.responses import Response, FileResponse
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import event, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile as StarletteUploadFile
from starlette.concurrency import run_in_threadpool
from app.models.photo import ReportPhoto

from app.database import SessionLocal, get_db, engine
from app.config import get_cors_origins
from app.models.post import Post
from app.models.ai_job import AIJob
from app.models.report import Report
from app.models.user import User
from app.models.vote import Vote
from app.schemas import (
    CitizenPostRequest,
    ImageClassificationRequest,
    LoginRequest,
    RegisterRequest,
    TextClassificationRequest,
    VoteRequest,
)
from app.security import (
    session_claims,
    authority_user,
    citizen_user,
    current_user,
    hash_password,
    is_legacy_password_hash,
    verify_password,
)
from app.services.classification_service import (
    ClassificationResult,
    ClassificationService,
    ClassificationUnavailableError,
    ImageClassificationResult,
)
from app.services.ai_job_worker import AIJobWorker
from app.services.triage import run_triage, initial_triage
from app.services.hotspot_digest import build_hotspot_digest
from app.services.report_service import all_reports, create_post, create_report, map_reports, posts_with_votes, user_posts, user_profile
from app.services.sse_service import (
    hotspot_listeners,
    post_listeners,
    publish,
    start_postgres_listener,
    stop_postgres_listener,
    stream,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY environment variable is required")
if len(SECRET_KEY) < 32:
    raise RuntimeError("SECRET_KEY must contain at least 32 characters")

classification_service = ClassificationService()
UPLOAD_FOLDER = Path(os.getenv("UPLOAD_FOLDER", "uploads")).resolve()
UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_SIZE = 10 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


def single_worker_streams() -> bool:
    """Use local fan-out on one process, including with a transaction pooler."""
    return os.getenv("SINGLE_WORKER_STREAMS", "false").lower() == "true"


def server_scores() -> bool:
    return os.getenv("SERVER_SCORES", "false").lower() == "true"


def manual_review_only() -> bool:
    return os.getenv("MANUAL_REVIEW_ONLY", os.getenv("RENDER", "false")).lower() == "true"


async def startup_healthcheck() -> None:
    with engine.connect() as connection:
        connection.exec_driver_sql("SELECT verified_by, verified_at, browser_analysis FROM reports LIMIT 0")
        connection.exec_driver_sql("SELECT post_id FROM report_photos LIMIT 0")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if os.getenv("MIGRATE_ON_START") == "1":
        from app.startup import ensure_schema
        ensure_schema(engine)
    await startup_healthcheck()
    if not manual_review_only():
        classification_service.load_in_background()
    if server_scores():
        ai_job_worker = AIJobWorker(
            UPLOAD_FOLDER, process_free_job,
            poll_interval=180, on_change=queue_stream_change,
        )
    else:
        ai_job_worker = AIJobWorker(UPLOAD_FOLDER, process_report)
    app.state.ai_job_worker = ai_job_worker
    if server_scores() or not manual_review_only():
        ai_job_worker.start()
    postgres_listener = None
    try:
        if not single_worker_streams():
            postgres_listener = start_postgres_listener(engine, refresh_streams)
        logger.info("FastAPI application started with %s", engine.dialect.name)
        yield
    finally:
        ai_job_worker.stop()
        stop_postgres_listener(postgres_listener)
        engine.dispose()


app = FastAPI(title="BlueSignal API", lifespan=lifespan)
app.include_router(videos.router)
app.include_router(push.router)
app.include_router(semantic.router)
app.include_router(ai_fallback.router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_headers=["Content-Type", "Authorization"],
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
)


class PrivateResponses:
    """Set response headers without buffering SSE or image streams."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope.get("method") == "PUT" and scope["path"].startswith("/api/videos/"):
            length = dict(scope["headers"]).get(b"content-length", b"")
            if not length.isdigit() or len(length) > 6 or int(length) > videos.CHUNK:
                return await Response(status_code=413)(scope, receive, send)
        async def protected(message):
            if message["type"] == "http.response.start":
                from starlette.datastructures import MutableHeaders
                headers = MutableHeaders(scope=message)
                headers["Cache-Control"] = "private, no-store"
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
            await send(message)
        await self.app(scope, receive, protected)


from app import telemetry
app.add_middleware(telemetry.Observe)
app.add_middleware(PrivateResponses)
app.get("/internal/monitor", include_in_schema=False)(telemetry.dashboard)
app.get("/metrics", include_in_schema=False)(telemetry.metrics)
app.get("/internal/traces", include_in_schema=False)(telemetry.traces)


@app.get("/api/posts/{post_id:int}/photo")
def read_photo(post_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    photo = db.get(ReportPhoto, post_id)
    headers = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}
    if photo:
        return Response(photo.content, media_type=photo.content_type, headers=headers)
    raise HTTPException(404, {"error": "Photo not found"})


@app.get("/uploads/{filename}")
def legacy_photo(filename: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    path = (UPLOAD_FOLDER / filename).resolve()
    if path.parent != UPLOAD_FOLDER or not path.is_file() or not db.scalar(
        select(Post.id).where(Post.media_url == f"/uploads/{filename}")
    ):
        raise HTTPException(404, {"error": "Photo not found"})
    return FileResponse(path, headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@app.exception_handler(HTTPException)
async def compatibility_http_exception_handler(request: Request, exc: HTTPException):
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(status_code=exc.status_code, content={"error": str(exc.detail)})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled request error for %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"error": "Internal server error"})


@app.get("/healthz")
def liveness() -> dict:
    # Platform probes should not continuously wake a suspended database.
    return {"status": "ok"}


@app.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    return {"status": "success", "message": "API is running", "database": db.get_bind().dialect.name,
            "model_assets": "packaged" if os.getenv("BLUESIGNAL_PACKAGED") == "1" else "on-demand",
            "triage": "langgraph-v1" if server_scores() and semantic.enabled() else "limited"}


@app.get("/api/test")
def test_route() -> dict:
    return {"status": "success", "message": "FastAPI Backend is working!", "data": {"timestamp": datetime.now().isoformat()}}


def practice_accounts():
    return {name: role for role in ("authority", "citizen")
            if (name := os.getenv(f"PRACTICE_{role.upper()}_NAME"))}


@app.get("/api/auth/practice")
def practice_session(request: Request):
    try:
        scheme, token = request.headers.get("authorization", "").split()
        if scheme.lower() != "bearer":
            raise ValueError
        claims = session_claims(token, practice=True)
        role = claims["practice"]
        if role not in practice_accounts().values() or not os.getenv(f"PRACTICE_{role.upper()}_HASH"):
            raise ValueError
        return {"role": role, "expires": claims["exp"]}
    except (jwt.InvalidTokenError, ValueError):
        raise HTTPException(401, "Sign in again")


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    username = payload.username.strip()
    email = str(payload.email).strip().lower()
    if username.casefold() in {name.casefold() for name in practice_accounts()}:
        raise HTTPException(409, {"error": "Username unavailable"})
    if payload.role not in {"citizen", "authority"}:
        raise HTTPException(400, {"error": "Role must be citizen or authority"})
    if payload.role == "authority":
        registration_token = os.getenv("AUTHORITY_REGISTRATION_TOKEN")
        if not registration_token or not payload.authority_registration_token or not hmac.compare_digest(
            registration_token, payload.authority_registration_token
        ):
            raise HTTPException(403, {"error": "Authority registration requires a valid invitation"})
    if db.scalar(select(User).where(User.username == username)):
        raise HTTPException(409, {"error": "Username already exists"})
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, {"error": "Email already exists"})
    user = User(username=username, email=email, password=hash_password(payload.password),
                role=payload.role, full_name=payload.full_name.strip())
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, {"error": "Username or email already exists"})
    return {"message": "User registered", "user_id": user.id}


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict:
    name = payload.username.strip()
    if name in practice_accounts():
        role = practice_accounts()[name]
        hashed = os.getenv(f"PRACTICE_{role.upper()}_HASH")
        if not hashed or not verify_password(payload.password, hashed):
            raise HTTPException(401, {"error": "Invalid username or password"})
        # No production username claim. Normal bearer and query routes reject this audience.
        expires = int((datetime.now(timezone.utc) + timedelta(hours=8)).timestamp())
        token = jwt.encode({"aud": "practice", "practice": role, "exp": expires},
                           SECRET_KEY, algorithm="HS256")
        return {"token": token, "expires": expires, "user": {"role": role, "username": name, "practice": True}}
    username = payload.username.strip()
    user = db.scalar(select(User).where(User.username == username))
    if not user or not verify_password(payload.password, user.password):
        raise HTTPException(401, {"error": "Invalid credentials"})
    if is_legacy_password_hash(user.password):
        user.password = hash_password(payload.password)
        db.commit()
    token = jwt.encode({"username": user.username, "role": user.role,
                        "exp": datetime.now(timezone.utc) + timedelta(hours=24)},
                       SECRET_KEY, algorithm="HS256")
    return {"token": token, "user": {"id": user.id, "username": user.username,
                                     "role": user.role, "full_name": user.full_name}}


@app.post("/api/ingest/ready")
def ingest_ready(request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    from app.security import LOGIN_PUBLIC
    token = request.headers.get("authorization", "").removeprefix("Bearer ")
    try:
        claims = jwt.decode(token, LOGIN_PUBLIC, algorithms=["EdDSA"],
                            issuer="bluesignal-login-v1", audience="bluesignal-ingest",
                            options={"require": ["iat", "exp", "report_id"]})
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid event")
    report_id = claims["report_id"]
    row = db.get(Report, report_id, with_for_update=True)
    if not row:
        raise HTTPException(404, "Missing report")
    scores = row.browser_analysis or {}
    if not scores.get("announced"):
        row.browser_analysis = {**scores, "announced": True}
        queue_stream_change(db)
        db.commit()
        tasks.add_task(push.notify, report_id)
    request.app.state.ai_job_worker.wake()
    return {"accepted": True}


@app.get("/api/auth/citizen/posts")
def citizen_posts(db: Session = Depends(get_db), user: User = Depends(citizen_user)) -> dict:
    return {"posts": user_posts(db, user.id)}


@app.post("/api/auth/citizen/posts", status_code=202)
async def create_citizen_post(request: Request, tasks: BackgroundTasks, user: User = Depends(citizen_user)) -> dict:
    image = None
    form = None
    if "application/json" in request.headers.get("content-type", ""):
        payload = await request.json()
    else:
        form = await request.form()
        payload = dict(form)
        image = payload.pop("image", None)
        if not isinstance(image, StarletteUploadFile):
            image = None
    try:
        report_data = CitizenPostRequest.model_validate(payload)
    except ValidationError as exc:
        if form is not None:
            await form.close()
        raise HTTPException(422, {"error": "Invalid report data"}) from exc

    title = report_data.title.strip() or "Flood Report"
    description = report_data.description.strip()
    latitude = report_data.latitude
    longitude = report_data.longitude
    location_name = report_data.location_name.strip()
    content_type = None
    body = None
    try:
        if image and image.filename:
            try:
                if image.content_type not in ALLOWED_IMAGE_TYPES:
                    raise HTTPException(400, {"error": "Unsupported image type"})
                body = await image.read(MAX_UPLOAD_SIZE + 1)
                if len(body) > MAX_UPLOAD_SIZE:
                    raise HTTPException(400, {"error": "Image file is too large"})
                if not image_content_matches(image.content_type, body):
                    raise HTTPException(400, {"error": "Image content does not match its file type"})
            finally:
                await image.close()
    finally:
        if form is not None:
            await form.close()

    if body:
        content_type = image.content_type

    post_id, report_id, post_status = await run_in_threadpool(
        persist_citizen_report,
        user.id,
        title,
        description,
        content_type,
        latitude,
        longitude,
        location_name,
        body,
    )
    if server_scores():
        request.app.state.ai_job_worker.wake()
    tasks.add_task(push.notify, report_id)
    return {
        "message": "Report received for review.",
        "post_id": post_id,
        "report_id": report_id,
        "status": post_status,
        "verified": False,
        "urgency": None,
        "flood_type": None,
        "ai_summary": None,
        "image_classification": None,
    }


def image_content_matches(content_type: str, body: bytes) -> bool:
    signatures = {
        "image/jpeg": (b"\xff\xd8\xff",),
        "image/png": (b"\x89PNG\r\n\x1a\n",),
        "image/gif": (b"GIF87a", b"GIF89a"),
    }
    if content_type == "image/webp":
        return len(body) >= 12 and body.startswith(b"RIFF") and body[8:12] == b"WEBP"
    return any(body.startswith(signature) for signature in signatures.get(content_type, ()))


def csv_safe_value(value: Any) -> Any:
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return f"'{value}"
    return value


def persist_citizen_report(
    user_id: int,
    title: str,
    description: str,
    content_type: str | None,
    latitude: float | None,
    longitude: float | None,
    location_name: str,
    body: bytes | None,
) -> tuple[int, int, str]:
    with SessionLocal() as db:
        try:
            post = create_post(
                db,
                user_id,
                title,
                description,
                None,
                latitude,
                longitude,
                location_name,
            )
            report = create_report(
                db,
                post,
                user_id,
                None,
                None,
                None,
                None,
                latitude,
                longitude,
                location_name,
            )
            if server_scores():
                preliminary = initial_triage(title, description)
                if preliminary:
                    report.browser_analysis = {"triage": preliminary}
            if body and content_type:
                db.add(ReportPhoto(post_id=post.id, content=body, content_type=content_type))
                post.media_url = f"/api/posts/{post.id}/photo"
            if manual_review_only():
                post.status = "pending_review"
            if server_scores() or not manual_review_only():
                db.add(AIJob(report_id=report.id))
                telemetry.remember(report.id)
            queue_stream_change(db)
            db.commit()
            db.refresh(post)
            db.refresh(report)
            return post.id, report.id, post.status
        except Exception:
            db.rollback()
            logger.exception("Failed to persist citizen report")
            raise HTTPException(500, {"error": "Failed to save report"})


@app.get("/api/auth/authority/hotspots")
def hotspots(db: Session = Depends(get_db), user: User = Depends(authority_user)) -> dict:
    return {"hotspots": map_reports(db)}


class ClusterRequest(BaseModel):
    ids: list[int] = Field(min_length=3, max_length=500)


@app.post("/api/auth/authority/clusters")
def spatial_clusters(payload: ClusterRequest, db: Session = Depends(get_db),
                     user: User = Depends(authority_user)):
    from app.services.spatial import clusters
    if any(i < 1 or i > 2147483647 for i in payload.ids):
        raise HTTPException(422, "Invalid report ID")
    groups = clusters(db, payload.ids)
    if groups is None:
        raise HTTPException(503, "Spatial index unavailable")
    return {"groups": groups}


class BrowserScore(BaseModel):
    label: str = Field(max_length=80)
    score: float = Field(strict=True, ge=0, le=1, allow_inf_nan=False)


BROWSER_MODELS = {
    "text": ("distilbert-hybrid-v2", {"flooding or rising water", "drainage or rain concerns", "an unrelated topic"}),
    "photo": ("clip-vit-b32-v1", {"a flooded street or submerged buildings", "a river, lake or sea",
                                 "a dry street or unrelated scene", "a screenshot, text or document"}),
}


@app.get("/api/auth/authority/hotspots/{report_id:int}/reviews/{kind}")
def feedback_history(report_id: int, kind: Literal["text", "photo"],
                     db: Session = Depends(get_db), user: User = Depends(authority_user)):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(404, "Report not found")
    decisions = db.scalars(select(Feedback.decision).where(
        Feedback.report_id == report_id, Feedback.kind == kind
    ).order_by(Feedback.revision.desc()).limit(20)).all()
    current = (report.browser_analysis or {}).get("reviews", {}).get(kind)
    return {"items": decisions or ([current] if current else [])}


class ModelReview(BaseModel):
    analyzed_at: str = Field(min_length=1, max_length=64)
    prediction: str = Field(max_length=80)
    reason: Literal["context", "translation", "visibility", "misleading", "other"] | None = None
    label: str = Field(max_length=80)
    model: str = Field(max_length=64)
    revision: int = Field(strict=True, ge=0)


@app.put("/api/auth/authority/hotspots/{report_id:int}/reviews/{kind}")
def review_prediction(report_id: int, kind: str, body: ModelReview,
                      db: Session = Depends(get_db), user: User = Depends(authority_user)):
    if kind not in BROWSER_MODELS or body.label not in BROWSER_MODELS[kind][1]:
        raise HTTPException(422, "Unknown review label")
    report = db.get(Report, report_id, with_for_update=True)
    if report is None:
        raise HTTPException(404, "Report not found")
    scores = report.browser_analysis or {}
    prediction = scores.get(kind) or {}
    if (prediction.get("model") != body.model or body.model != BROWSER_MODELS[kind][0]
            or prediction.get("label") not in BROWSER_MODELS[kind][1]
            or prediction.get("analyzed_at") != body.analyzed_at
            or prediction["label"] != body.prediction):
        raise HTTPException(409, "Current prediction required")
    reviews = scores.get("reviews", {})
    previous = reviews.get(kind, {})
    if previous.get("revision", 0) != body.revision:
        raise HTTPException(409, "Review changed. Refresh before editing.")
    if body.label == prediction["label"] and body.reason:
        raise HTTPException(422, "Reasons apply only to corrections")
    if all(previous.get(key) == getattr(body, key) for key in ("analyzed_at", "prediction", "model", "label", "reason")):
        raise HTTPException(409, "Review already saved")
    # Preserve a pre-migration label on first edit.
    if previous and not db.get(Feedback, (report_id, kind, body.revision)):
        db.add(Feedback(report_id=report_id, kind=kind, revision=body.revision, decision=previous))
    item = dict(label=body.label, model=body.model, prediction=prediction["label"],
                score=prediction.get("score"), reason=body.reason,
                analyzed_at=prediction["analyzed_at"], reviewer=user.id, revision=body.revision + 1,
                reviewed_at=datetime.now(timezone.utc).isoformat())
    db.add(Feedback(report_id=report_id, kind=kind, revision=item["revision"], decision=item))
    report.browser_analysis = {**scores, "reviews": {**reviews, kind: item}}
    queue_stream_change(db)
    db.commit()
    return item


@app.put("/api/auth/authority/hotspots/{report_id:int}/scores/{kind}")
def save_score(report_id: int, kind: str, result: BrowserScore,
               db: Session = Depends(get_db), user: User = Depends(authority_user)):
    if kind not in BROWSER_MODELS or result.label not in BROWSER_MODELS[kind][1]:
        raise HTTPException(422, "Unknown classification")
    report = db.get(Report, report_id, with_for_update=True)
    if report is None:
        raise HTTPException(404, "Report not found")
    if kind == "photo" and not db.get(Post, report.post_id).media_url:
        raise HTTPException(422, "Report has no photo")
    # Another dashboard may have completed the same job while this one was loading.
    scores = report.browser_analysis or {}
    if kind not in scores:
        scores = {**scores, kind: {
            "label": result.label, "score": result.score, "model": BROWSER_MODELS[kind][0],
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
        }}
        report.browser_analysis = scores
        queue_stream_change(db)
        db.commit()
    return scores[kind]


@app.post("/api/auth/authority/hotspots/{report_id:int}/verify")
def verify_report(report_id: int, tasks: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(authority_user)):
    report = db.get(Report, report_id, with_for_update=True)
    if report is None:
        raise HTTPException(404, {"error": "Report not found"})
    if report.verified_by is None:
        report.verified_by = user.id
        report.verified_at = datetime.now(timezone.utc)
        report.verified = True
        db.get(Post, report.post_id).status = "verified"
        queue_stream_change(db)
        db.commit()
        if report.user_id is not None:
            tasks.add_task(push.notify, report.id, report.user_id)
    timestamp = report.verified_at
    if timestamp and timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    return {"id": report.id, "verified": True, "status": "verified", "verified_at": timestamp}


@app.get("/api/auth/authority/hotspots/{report_id:int}/digest")
def hotspot_digest(report_id: int, db: Session = Depends(get_db),
                   user: User = Depends(authority_user)) -> dict:
    anchor = db.get(Report, report_id)
    if anchor is None:
        raise HTTPException(status_code=404, detail="Report not found")
    if anchor.latitude is None or anchor.longitude is None:
        raise HTTPException(status_code=422, detail="Report does not have map coordinates")
    return build_hotspot_digest(db, anchor, datetime.now(timezone.utc))


@app.get("/api/posts")
def feed(db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return {"posts": posts_with_votes(db)}


@app.post("/api/posts/{post_id}/vote")
def vote(post_id: int, payload: VoteRequest, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    if payload.vote_type not in {"up", "down"}:
        raise HTTPException(400, {"error": "Invalid vote type"})
    post = db.get(Post, post_id)
    if not post:
        raise HTTPException(404, {"error": "Post not found"})
    if post.user_id == user.id:
        raise HTTPException(400, {"error": "Cannot vote on your own post"})
    vote_record = db.scalar(select(Vote).where(Vote.post_id == post_id, Vote.user_id == user.id))
    if vote_record:
        vote_record.vote_type = payload.vote_type
    else:
        db.add(Vote(post_id=post_id, user_id=user.id, vote_type=payload.vote_type))
    try:
        queue_stream_change(db)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(500, {"error": "Failed to record vote"})
    if db.get_bind().dialect.name != "postgresql":
        updated_post = next(
            (item for item in posts_with_votes(db, post_id=post_id) if item["id"] == post_id),
            None,
        )
        publish(post_listeners, {"type": "post", "data": updated_post})
    return {"message": "Vote recorded successfully"}


@app.get("/api/users/{user_id:int}")
def profile_by_id(user_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    profile = user_profile(db, user_id)
    if not profile:
        raise HTTPException(404, {"error": "User not found"})
    return {"user": profile}


@app.get("/api/users/{username}")
def profile_by_username(username: str, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    profile_user = db.scalar(select(User).where(User.username == username))
    if not profile_user:
        raise HTTPException(404, {"error": "User not found"})
    profile = user_profile(db, profile_user.id)
    return {"user": profile}


@app.get("/api/auth/authority/hotspots/stream")
def hotspot_stream(user: User = Depends(authority_user), db: Session = Depends(get_db)) -> StreamingResponse:
    db.close()
    return stream(hotspot_listeners, load_hotspot_snapshot)


@app.get("/api/posts/stream")
def post_stream(user: User = Depends(current_user), db: Session = Depends(get_db)) -> StreamingResponse:
    db.close()
    return stream(post_listeners, load_post_snapshot)


@app.get("/api/auth/authority/reports/export")
def export_reports(format: str = Query(default="json"), user: User = Depends(authority_user),
                   db: Session = Depends(get_db)):
    rows = all_reports(db)
    export_rows = [{key: row.get(key) for key in ("report_id", "post_id", "title", "description", "urgency_level",
                                                   "flood_type", "confidence_score", "verified", "ai_summary",
                                                   "latitude", "longitude", "location_name", "created_at")}
                   for row in rows]
    if format.lower() == "csv":
        output = io.StringIO()
        if export_rows:
            writer = csv.DictWriter(output, fieldnames=list(export_rows[0]))
            writer.writeheader()
            writer.writerows(
                {
                    key: csv_safe_value(value)
                    for key, value in row.items()
                }
                for row in export_rows
            )
        return StreamingResponse(iter([output.getvalue()]), media_type="text/csv",
                                 headers={"Content-Disposition": 'attachment; filename="reports.csv"'})
    return StreamingResponse(iter([json.dumps(export_rows, ensure_ascii=False, default=str)]), media_type="application/json",
                             headers={"Content-Disposition": 'attachment; filename="reports.json"'})


@app.post("/api/classify/text")
def classify_text(payload: TextClassificationRequest) -> dict:
    try:
        urgency = classification_service.classify_urgency(payload.text)
        flood = classification_service.classify_flood_type(payload.text)
    except ClassificationUnavailableError:
        raise HTTPException(503, {"error": "AI classification is temporarily unavailable"})
    return {"status": "success", "data": {"text": payload.text,
                                           "urgency_classification": urgency.model_dump(),
                                           "flood_classification": flood.model_dump()}}


@app.post("/api/classify/image")
def classify_image(payload: ImageClassificationRequest) -> dict:
    image_path = Path(payload.image_path).resolve()
    if not image_path.is_relative_to(UPLOAD_FOLDER):
        raise HTTPException(400, {"error": "Image path must reference an uploaded image"})
    if not image_path.is_file():
        raise HTTPException(404, {"error": "Image file not found"})
    try:
        result = classification_service.classify_image(str(image_path))
    except ClassificationUnavailableError:
        raise HTTPException(503, {"error": "AI classification is temporarily unavailable"})
    return {"status": "success", "data": result.model_dump()}


def process_free_job(report_id, _):
    return run_triage(report_id, queue_stream_change)


def process_report(report_id: int, image_path: str | None) -> bool:
    with SessionLocal() as task_db:
        report = task_db.get(Report, report_id)
        if report is None:
            logger.error("Queued report %s no longer exists", report_id)
            return False
        post = task_db.get(Post, report.post_id)
        if post is None:
            logger.error("Queued report %s has no post", report_id)
            return False
        description = post.description
        location_name = post.location_name
        photo = task_db.get(ReportPhoto, post.id) if not image_path else None

    analysis_result: tuple[
        ClassificationResult,
        ClassificationResult,
        ImageClassificationResult | None,
        str,
    ] | None = None
    try:
        urgency = classification_service.classify_urgency(description)
        flood_type = classification_service.classify_flood_type(description)
        image_result = None
        if photo:
            with tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / "photo"
                path.write_bytes(photo.content)
                image_result = classification_service.classify_image(str(path))
        elif image_path:
            image_result = classification_service.classify_image(image_path)
        summary = generate_summary(
            description,
            urgency.model_dump(),
            flood_type.model_dump(),
            location_name,
        )
        analysis_result = (urgency, flood_type, image_result, summary)
    except Exception:
        logger.exception("AI processing failed for report %s", report_id)

    with SessionLocal() as task_db:
        report = task_db.get(Report, report_id, with_for_update=True)
        if report is None:
            logger.error("Queued report %s disappeared during AI processing", report_id)
            return False
        post = task_db.get(Post, report.post_id)
        if post is None:
            logger.error("Post for report %s disappeared during AI processing", report_id)
            return False

        if analysis_result is not None:
            urgency, flood_type, image_result, summary = analysis_result
            report.urgency_level = urgency.class_name
            report.flood_type = flood_type.class_name
            report.confidence_score = urgency.confidence
            report.ai_summary = summary
            report.image_classification = image_result.model_dump() if image_result else None
            if not report.verified:
                post.status = "pending_review"
        elif not report.verified:
            report.ai_summary = "AI processing failed. Please review this report manually."
            post.status = "processing_failed"
        queue_stream_change(task_db)
        task_db.commit()

        if task_db.get_bind().dialect.name == "postgresql":
            return analysis_result is not None

        updated_hotspot = next(
            (item for item in map_reports(task_db, report_id=report_id) if item["id"] == report_id),
            None,
        )
        posts = posts_with_votes(task_db, post_id=report.post_id)
        updated_post = next((item for item in posts if item["id"] == report.post_id), None)
        publish(hotspot_listeners, {"type": "hotspot", "data": updated_hotspot})
        publish(post_listeners, {"type": "post", "data": updated_post})
        return analysis_result is not None


def queue_stream_change(db: Session) -> None:
    if single_worker_streams():
        # An SSE client refreshes its snapshot only after the transaction succeeds.
        def committed(session: Session) -> None:
            publish(hotspot_listeners, {"type": "_resync"})
            publish(post_listeners, {"type": "_resync"})

        event.listen(db, "after_commit", committed, once=True)
        return
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_notify('bluesignal_changes', 'refresh')"))


def refresh_streams() -> None:
    try:
        publish(
            hotspot_listeners,
            {"type": "snapshot", "data": load_hotspot_snapshot()},
        )
        publish(
            post_listeners,
            {"type": "snapshot", "data": load_post_snapshot()},
        )
    except Exception:
        logger.exception("Failed to refresh SSE snapshots after a database notification")


def load_hotspot_snapshot() -> list[dict]:
    with SessionLocal() as snapshot_db:
        return map_reports(snapshot_db)


def load_post_snapshot() -> list[dict]:
    with SessionLocal() as snapshot_db:
        return posts_with_votes(snapshot_db)


def generate_summary(description: str, urgency: dict, flood: dict, location: str | None) -> str:
    groq_key = os.getenv("GROQ_API_KEY")
    if os.getenv("LOCAL_AI_ONLY", "true") == "true" or not groq_key or os.getenv("GROQ_FREE_ONLY_CONFIRMED") != "true":
        return "Issue: AI summary generation unavailable."
    try:
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
            json={"model": "llama-3.1-70b-versatile",
                  "messages": [{"role": "system", "content": "Write a concise flood situation summary for decision-makers."},
                               {"role": "user", "content": f"Citizen text: {description}\nUrgency: {urgency.get('class_name')}\nHazard: {flood.get('class_name')}\nLocation: {location}"}],
                  "temperature": 0.2, "max_tokens": 180}, timeout=20)
        if response.ok:
            content = response.json().get("choices", [{}])[0].get("message", {}).get("content")
            if content:
                return content.strip()
    except Exception:
        logger.exception("AI summary generation failed")
    return "Issue: AI summary generation error."
