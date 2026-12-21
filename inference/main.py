"""Neon ASGI worker. Only signed job IDs enter, never a client-supplied URL."""

import asyncio
import hashlib
import io
import json
import os
from pathlib import Path
import time
from functools import lru_cache

ROOT = Path(__file__).resolve().parent
os.environ.update(
    OPENBLAS_NUM_THREADS="1",
    OMP_NUM_THREADS="1",
    TOKENIZERS_PARALLELISM="false",
    LANGSMITH_TRACING="false",
    LANGCHAIN_TRACING_V2="false",
)
INDEX = (ROOT / "index.flag").exists()
LOCK = asyncio.Lock()


@lru_cache(maxsize=1)
def prepare():
    import cpu_inference as cpu
    import embed
    from bluesignal_weights import require_bundle

    os.environ.update(BLUESIGNAL_PACKAGED="1", AI_CACHE_DIR=str(require_bundle()))
    return cpu, embed


def score(kind, data):
    import numpy as np

    cpu, _ = prepare()
    if kind == "text":
        labels, p = cpu.TEXT_LABELS, cpu.text_scores(data)
    else:
        labels, x = cpu.PHOTO_LABELS, cpu.photo_logits(data)
        p = np.exp(x - x.max())
    return dict(
        label=labels[int(p.argmax())],
        score=float(p.max() / p.sum()),
        model="distilbert-hybrid-v2" if kind == "text" else "clip-vit-b32-v1",
        source="server",
        runtime="neon",
    )


def benchmark():
    start = time.monotonic()
    _, embed = prepare()
    ready = time.monotonic()
    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (256, 256), "gray").save(buf, "JPEG")
    text = photo = vector = None
    if INDEX:
        vector = embed.encode(["Water rising"])[0]
    else:
        text = score("text", b"People trapped on roof. Water is rising.")
        photo = score("photo", buf.getvalue())
    from graph_core import build_graph

    def step(state):
        return {"indexed": True, "saved": True}

    assert build_graph(step, step, step, step, step).invoke({"report_id": 1})["saved"]
    from workflow import connect

    with connect() as db:
        assert db.execute(
            "SELECT to_regclass('report_vectors') IS NOT NULL AS ok"
        ).fetchone()["ok"]
    return dict(
        startup=ready - start,
        total=time.monotonic() - start,
        text=text,
        photo=photo,
        dim=len(vector or []),
    )


def authenticate(token):
    import jwt

    claims = jwt.decode(
        token,
        (ROOT / "login-public.pem").read_bytes(),
        algorithms=["EdDSA"],
        audience="bluesignal-index" if INDEX else "bluesignal-inference",
        issuer="bluesignal-login-v1",
        options={"require": ["iat", "exp", "report_id"]},
    )
    return int(claims["report_id"])


def process(report_id):
    cold = prepare.cache_info().currsize == 0
    _, embed = prepare()
    from workflow import run, index_report

    if INDEX:
        return index_report(report_id, embed)

    def measured(kind, data):
        return {**score(kind, data), "first_in_process": cold}

    return run(report_id, measured)


async def app(scope, receive, send):
    if scope["type"] != "http":
        return
    status, body = 403, {}
    header = dict(scope["headers"]).get(b"authorization", b"")
    marker = ROOT / "benchmark.sha256"
    report_id = None
    if (
        scope["path"] == "/run"
        and scope["method"] == "POST"
        and header.startswith(b"Bearer ")
    ):
        try:
            report_id = authenticate(header[7:])
        except Exception:
            pass
    if not report_id and not (scope["path"] == "/benchmark" and marker.exists()):
        await send(dict(type="http.response.start", status=403, headers=[]))
        await send(dict(type="http.response.body", body=b""))
        return
    try:
        async with LOCK:
            if report_id:
                ok = await asyncio.to_thread(process, report_id)
                status, body = (200, {"completed": True}) if ok else (409, {})
            if (
                scope["path"] == "/benchmark"
                and marker.exists()
                and hashlib.sha256(header).hexdigest() == marker.read_text()
            ):
                try:
                    body = await asyncio.to_thread(benchmark)
                    status = 200
                except Exception as e:
                    import traceback

                    body = {
                        "error": type(e).__name__,
                        "at": [
                            f.name for f in traceback.extract_tb(e.__traceback__)[-8:]
                        ],
                    }
                    status = 503
    except Exception as error:
        print("Inference unavailable", type(error).__name__, flush=True)
        status = 503
    await send(
        dict(
            type="http.response.start",
            status=status,
            headers=[
                (b"content-type", b"application/json"),
                (b"cache-control", b"no-store"),
            ],
        )
    )
    await send(
        dict(type="http.response.body", body=json.dumps(body, allow_nan=False).encode())
    )
