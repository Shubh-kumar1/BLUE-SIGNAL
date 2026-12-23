"""Run the quantized models sequentially, releasing native memory between stages."""
import json
import math
import os
from pathlib import Path
import subprocess
import sys
from threading import Lock
from datetime import datetime, timezone

from app.database import SessionLocal
from app.models.photo import ReportPhoto
from app.models.post import Post
from app.models.report import Report


_model_slot = Lock()

def infer(script, args, payload):
    # Keep credentials out of the model subprocess. No citizen data in arguments.
    env = {key: os.environ[key] for key in (
        "PATH", "SYSTEMROOT", "TEMP", "TMP", "TMPDIR", "LD_LIBRARY_PATH", "AI_CACHE_DIR",
        "SSL_CERT_FILE", "REQUESTS_CA_BUNDLE", "BLUESIGNAL_PACKAGED",
    ) if key in os.environ}
    env.update(OMP_NUM_THREADS="1", OPENBLAS_NUM_THREADS="1", TOKENIZERS_PARALLELISM="false")
    from app.telemetry import stage
    model = "minilm" if script == "embed.py" else ("clip" if args == ["photo"] else "distilbert")
    with stage(model), _model_slot:
        proc = subprocess.run(
            [sys.executable, str(Path(__file__).with_name(script)), *args],
            input=payload, stdout=subprocess.PIPE, timeout=200, check=True, env=env,
        )
    return json.loads(proc.stdout)


def predict(kind: str, payload: bytes):
    result = infer("cpu_inference.py", [kind], payload)
    score = result["score"]
    if not math.isfinite(score) or not 0 <= score <= 1:
        raise ValueError("Invalid model score")
    return {"label": result["label"], "score": score,
            "model": "distilbert-hybrid-v2" if kind == "text" else "clip-vit-b32-v1",
            "source": "server", "analyzed_at": datetime.now(timezone.utc).isoformat()}


def prefetch(kind):
    # Start only the next stage. Competing with all downloads at once slows
    # the first text result on a small CPU. Normal inference retries on failure.
    import tempfile
    root = Path(os.getenv("AI_CACHE_DIR", Path(tempfile.gettempdir()) / "blue-models"))
    from . import embed_assets, cpu_inference_assets as vision
    if kind == 'photo':
        if not (root / (vision.CLIP + "_vision_model_quantized.onnx")).exists():
            vision.asset(vision.CLIP, "vision_model_quantized.onnx")
    else:
        for name in embed_assets.FILES:
            if not (root / name).exists():
                embed_assets.asset(name)


def score_report(report_id, stream_change):
    from threading import Thread
    warm = None
    for kind in ("text", "photo"):
        with SessionLocal() as db:
            report = db.get(Report, report_id)
            if report is None:
                return False
            if kind in (report.browser_analysis or {}):
                continue
            if kind == "text":
                post = db.get(Post, report.post_id)
                has_photo = bool(post.media_url)
                payload = (post.title + ". " + (post.description or ""))[:1500].encode()
            else:
                photo = db.get(ReportPhoto, report.post_id)
                if photo is None:
                    continue
                payload = photo.content
        # Never hold a PostgreSQL connection while downloading or running a model.
        if warm:
            warm.join()
        warm = None
        if os.getenv("SERVER_SCORES") == "true" and os.getenv("BLUESIGNAL_PACKAGED") != "1":
            target = "photo" if kind == "text" and has_photo else "embedding"
            if target == "photo" or os.getenv("VECTOR_SEARCH") == "true":
                warm = Thread(target=prefetch, args=(target,), daemon=True)
                warm.start()
        value = predict(kind, payload)
        with SessionLocal() as db:
            report = db.get(Report, report_id, with_for_update=True)
            if report is None:
                return False
            scores = report.browser_analysis or {}
            if kind not in scores:
                report.browser_analysis = {**scores, kind: value}
                stream_change(db)
                db.commit()
    if warm:
        warm.join()
    return True
