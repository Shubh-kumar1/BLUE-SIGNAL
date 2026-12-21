# Free-tier report inference

The production web outbox sends supported reports to the existing Neon login
function. It stores the report, GPS point, optional JPEG and an AI job in one
transaction. A new job starts with status processing, attempts 0 and a lease.
Two server-to-server requests carry only a report ID in short-lived, separately
scoped Ed25519 tokens. The browser cannot sign jobs.

* bsindex produces the multilingual MiniLM vector for pgvector.
* bsinfer runs the shared LangGraph review steps with DistilBERT and optional
  CLIP ViT-B/32, waits for the vector, and saves scores, priority and duplicate
  suggestions together. It checks lease ownership under a row lock. Neither
  worker verifies a report.

Each Python function gets its own injected database URL. Neither bundle contains
a database password or private signing key. The staging script validates the same
model checksums used by the backend. Runtime download is disabled. Per-process
serialization bounds peak memory and the services can scale to zero.

The existing API still receives the notification/SSE signal and serves legacy
routes and uploads above the fast path limit (4,000,000 bytes) or outside JPEG.
After a failed request or 45-second timeout the dispatcher releases only a lease
it still owns and wakes the fallback worker. The existing stale-job check remains
available for crashed dispatchers. A visible authority dashboard polls while
scores are pending, including when an SSE stream is open.

## Build and deploy

Use Python 3.14 with requests, uv and the Neon CLI. From the repository root,
choose new staging paths outside the checkout. Set AI_CACHE_DIR to a local
model cache to reuse previously downloaded weights. Omit --benchmark in production.
The example assumes an authenticated profile and exported PROJECT and BRANCH
variables for a free project with Python Functions enabled.

```sh
python inference/stage.py ../bs-score
python inference/stage.py ../bs-index --index
neon functions deploy bsindex --project-id "$PROJECT" --branch "$BRANCH" --runtime python314 --src ../bs-index --entrypoint main:app
neon functions deploy bsinfer --project-id "$PROJECT" --branch "$BRANCH" --runtime python314 --src ../bs-score --entrypoint main:app
```

Check the invocation URLs in login/inference.mjs before enabling the dispatcher
on a different project. Rebuild login with npm run build in login/ and deploy
dist/index.mjs as the existing bslogin function, preserving the existing secrets.
For local worker authentication checks run python -m unittest test_worker from
inference/ with the backend test environment.

## Performance checks

For a synthetic check, pipe a fresh high-entropy token into each staging command
with --benchmark. This includes only its SHA-256 digest. POST /benchmark with
the raw token as Authorization. It uses a gray JPEG, a text fixture, a graph
routing check and a read-only PostgreSQL readiness query. Deploy again without
the flag. This probe does not time end-to-end delivery.

For an authorized live run, frontend/checks/live-workflow.cjs supports QA_FAST=1
and QA_SUBMIT=two. Use disposable accounts, inspect the runtime and first_in_process
fields in the saved scores, and remove only the authorized test data. Measure
job completion from ai_jobs.updated_at minus reports.created_at. Model timestamps
are internal milestones. The combined scores become visible after commit.
