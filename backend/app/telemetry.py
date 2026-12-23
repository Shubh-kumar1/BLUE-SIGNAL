"""Bounded, payload-free API and AI observations for a single API process."""
from collections import OrderedDict, deque
from contextlib import contextmanager
from hashlib import sha256
from hmac import compare_digest
import os
from threading import Lock
from time import perf_counter

from fastapi import HTTPException, Request, Response
from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider, SpanProcessor
from opentelemetry.sdk.trace.sampling import ALWAYS_ON
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator
from prometheus_client import CollectorRegistry, Counter, Gauge, Histogram, generate_latest, CONTENT_TYPE_LATEST
from sqlalchemy import text

registry = CollectorRegistry()
http = Histogram("bluesignal_http_seconds", "Request time to response headers", ["route"], registry=registry)
requests = Counter("bluesignal_requests", "HTTP response count", ["route", "code"], registry=registry)
ai = Histogram("bluesignal_ai_seconds", "AI stage including model wait", ["stage", "result"],
               buckets=(.05, .2, .5, 1, 2, 5, 10, 30, 60, 120, 240), registry=registry)
recent = deque(maxlen=256)
parents = OrderedDict()
lock = Lock()
propagation = TraceContextTextMapPropagator()


class Summary(SpanProcessor):
    def on_end(self, span):
        with lock:
            recent.append(dict(trace_id=f"{span.context.trace_id:032x}",
                               span_id=f"{span.context.span_id:016x}",
                               parent=f"{span.parent.span_id:016x}" if span.parent else None,
                               operation=span.name, start_ms=span.start_time // 1000000,
                               duration_ms=round((span.end_time-span.start_time)/1e6, 2),
                               error=span.status.status_code == trace.StatusCode.ERROR))


provider = TracerProvider(sampler=ALWAYS_ON, resource=Resource.create({"service.name": "bluesignal-api"}))
provider.add_span_processor(Summary())
if os.getenv("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT"):
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.trace.export import BatchSpanProcessor
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(timeout=3), max_queue_size=512))
tracer = provider.get_tracer("bluesignal")
safe = dict(record_exception=False, set_status_on_exception=False)


class Observe:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] in ("/metrics", "/internal/traces"):
            return await self.app(scope, receive, send)
        # Accept only traceparent. Never propagate baggage, headers or URL values.
        parent = dict(scope["headers"]).get(b"traceparent", b"").decode("latin1")
        ctx = propagation.extract({"traceparent": parent})
        started = perf_counter()
        recorded = False
        with tracer.start_as_current_span("HTTP", context=ctx, kind=trace.SpanKind.SERVER, **safe) as span:
            def record(code):
                nonlocal recorded
                recorded = True
                route = getattr(scope.get("route"), "path", "unmatched")
                http.labels(route).observe(perf_counter()-started)
                requests.labels(route, str(code)).inc()
                span.update_name("HTTP " + route)
                span.set_attributes({"http.route": route, "http.response.status_code": code})
                if code >= 500:
                    span.set_status(trace.StatusCode.ERROR)

            async def observed(message):
                if message["type"] == "http.response.start":
                    record(message["status"])
                    message.setdefault("headers", []).append(
                        (b"x-trace-id", f"{span.get_span_context().trace_id:032x}".encode()))
                await send(message)

            try:
                await self.app(scope, receive, observed)
            except Exception:
                if not recorded:
                    record(500)
                span.set_status(trace.StatusCode.ERROR)
                raise


def remember(report_id):
    carrier = {}
    propagation.inject(carrier)
    with lock:
        parents[report_id] = carrier
        if len(parents) > 512:
            parents.popitem(last=False)


@contextmanager
def stage(name, report_id=None):
    ctx = None
    if report_id is not None:
        with lock:
            ctx = propagation.extract(parents.pop(report_id, {}))
    start = perf_counter()
    with tracer.start_as_current_span("ai." + name, context=ctx, **safe) as span:
        try:
            yield span
        except Exception:
            span.set_status(trace.StatusCode.ERROR)
            raise
        finally:
            result = "error" if span.status.status_code == trace.StatusCode.ERROR else "ok"
            ai.labels(name, result).observe(perf_counter()-start)


def authorize(request):
    # Only the intended Render instance has a default verifier. Override or
    # disable it with METRICS_TOKEN_SHA256. The bearer secret stays off GitHub.
    default = ("6356a8ad0999185d430cf15a51c565c662daffc29b89aaf9282aafbae2b49dc5"
               if os.getenv("RENDER_SERVICE_ID") == "srv-dci1jakipgvc73ccnau0" else "")
    expected = os.getenv("METRICS_TOKEN_SHA256", default)
    auth = request.headers.get("authorization", "")
    if not auth.startswith("Bearer ") or len(auth) < 39 or not compare_digest(
            sha256(auth[7:].encode()).hexdigest(), expected):
        raise HTTPException(status_code=403)


def traces(request: Request):
    authorize(request)
    with lock:
        return {"spans": list(recent)}


def metrics(request: Request):
    authorize(request)
    from .database import engine
    snapshot = CollectorRegistry()
    available = Gauge("bluesignal_jobs_available", "PostgreSQL snapshot available", registry=snapshot)
    if engine.dialect.name == "postgresql":
        try:
            with engine.begin() as conn:
                conn.execute(text("SET LOCAL statement_timeout = '1500ms'"))
                rows = conn.execute(text("""
                    SELECT status, count(*), percentile_cont(.95) WITHIN GROUP
                    (ORDER BY extract(epoch FROM updated_at-created_at))
                    FROM (SELECT status, updated_at, created_at FROM ai_jobs
                          ORDER BY id DESC LIMIT 100) latest GROUP BY status
                """)).all()
            jobs = Gauge("bluesignal_recent_jobs", "Last 100 AI jobs", ["state"], registry=snapshot)
            for state in ("completed", "failed", "queued", "processing"):
                jobs.labels(state).set(0)
            for state, count, latency in rows:
                if state in ("completed", "failed", "queued", "processing"):
                    jobs.labels(state).set(count)
                if state == "completed" and latency is not None:
                    Gauge("bluesignal_job_p95_seconds", "Completed job age at final update",
                          registry=snapshot).set(latency)
            available.set(1)
        except Exception:
            available.set(0)
    return Response(generate_latest(registry) + generate_latest(snapshot),
                    headers={"Content-Type": CONTENT_TYPE_LATEST})



def dashboard():
    from pathlib import Path
    return Response(Path(__file__).with_name("monitor.html").read_bytes(), media_type="text/html",
                    headers={"Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; "
                             "style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; "
                             "form-action 'none'; base-uri 'none'", "X-Robots-Tag": "noindex"})
