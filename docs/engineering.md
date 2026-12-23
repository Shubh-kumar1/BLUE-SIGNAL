# BlueSignal engineering guide

[Project overview](../README.md) · [Worker contract](../inference/README.md) · [Load test](../evaluation/PHASE6.md)

## Local development

Use Python 3.12, Node.js 22, npm and a local PostgreSQL server with pgvector installed. The commands below assume PowerShell, an authenticated local PostgreSQL role and a fresh database. The migration role needs permission to install the vector extension or a database administrator must install it in the target database first.

From the repository root, run the following in terminal one. Replace the example connection details with your local role. The generated secrets last for this shell session.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt -r requirements-test.txt
createdb -h localhost -U postgres bluesignal
$env:DATABASE_URL = "postgresql+psycopg://postgres:LOCAL_PASSWORD@localhost:5432/bluesignal"
$env:SECRET_KEY = python -c "import secrets; print(secrets.token_urlsafe(48))"
$env:AUTHORITY_REGISTRATION_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(48))"
$env:MANUAL_REVIEW_ONLY = "true"
$env:LOAD_AI_MODELS = "false"
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In terminal two, start from the repository root.

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
cd frontend
npm ci
npm run dev -- --host localhost
```

Open http://localhost:5173. Vite proxies /api to port 8000. Leave VITE_API_BASE_URL unset for development. Set it explicitly to your local backend before testing a production build locally because built assets default to the hosted API. The service worker is generated during the build. Vite development mode does not reproduce the hosted Neon functions or Vercel Copilot endpoint.

Register a local citizen and use the private invitation value for a separate authority session. Submit a synthetic report with a harmless JPEG and a manual pin. Check the report ID, coordinates and image in both sessions. Verify as the authority and confirm the citizen sees the change. This exercises manual review without downloading model weights.

## Hosted write path

```mermaid
sequenceDiagram
    actor Citizen
    participant Web as Browser outbox
    participant API as Neon bslogin
    participant DB as PostgreSQL
    participant Index as bsindex
    participant AI as bsinfer
    participant Feed as FastAPI
    participant Review as Authority
    Citizen->>Web: Save photo, text and coordinates
    opt Offline
        Web->>Web: Retain submission ID in IndexedDB
    end
    Web->>API: Submit when connected
    API->>DB: Commit report, optional JPEG and leased job
    API-->>Web: Acknowledge stored report
    par Index evidence
        API->>Index: Signed report ID
        Index->>DB: Store MiniLM vector
    and Analyze report
        API->>AI: Signed report ID
        AI->>DB: Read evidence and check vector availability
        AI->>DB: Check lease and persist review suggestions
    end
    Review->>Feed: Request authorized reports
    Feed->>DB: Read reports and scores
    Feed-->>Review: Return evidence
    Review->>Feed: Submit decision
    Feed->>DB: Save verification
```

Browsers never receive database credentials. The [production origin check](../frontend/src/api/login.js) restricts use of the hosted login function. FastAPI handles other upload formats and files above the 4,000,000-byte fast path limit. An upload acknowledgement confirms storage. Analysis can finish later.

### Failure handling

| Symptom | What to check |
| --- | --- |
| Report still queued | Reopen the same browser profile online and check sign-in. Preserve site data until the submission is acknowledged. Closed-tab sync requires browser support. |
| Report saved without scores | Inspect the job lease and worker logs by report ID. On dispatch failure or a 45-second timeout, the dispatcher can release its own lease and wake the fallback worker. Avoid resubmitting the report. |
| Dashboard appears stale | Check the bearer-authenticated event stream and polling requests. Refresh older clients after an authentication change. Keep tokens out of URLs and logs. |
| Migration fails on vector | Check extension availability and privileges on the selected database before rerunning Alembic. |

## Where decisions happen

**Server.** [LangGraph](../inference/workflow.py) combines text and optional visual predictions with nearby vector matches to suggest review priority. The index worker writes MiniLM embeddings to pgvector. The inference worker checks lease ownership under a row lock before saving results.

**Browser.** The [investigation graph](../evaluation/INVESTIGATION.md) rebuilds recommendations from the authorized snapshot. It can compare nearby reports, flag conflicting signals and use available weather context. A visual override requires a flood label with a relative CLIP score of at least 0.72 and an available text label. That score is uncalibrated. A human decides verification.

**Copilot.** Retrieval narrows the report set before generation. Follow source IDs back to the feed, particularly for ambiguous place names. Counts and refusals use separate logic. [V4](../evaluation/COPILOT-MULTILINGUAL.md) missed one Hindi incident and one Chennai count. Include both kinds of questions in regression checks.

**Monitoring.** [Model health](../frontend/src/utils/modelHealth.js) checks accuracy against reviewed labels by version. Inspect alerts below 80% accuracy or after a drop of at least ten percentage points. A change in prediction distribution can also reflect different incoming reports. Review label coverage and examples before changing thresholds.

## Validation and release

From frontend, run `npm test` and `npm run build`. From the repository root, run `node evaluation/model-health.mjs` to repeat the seeded monitoring simulation. This rewrites its results file including timings. Follow the [PostgreSQL harness instructions](../evaluation/PHASE6.md) for isolated load tests. Keep test traffic off the public application.

Before release, test restore on a separate database, check access roles and exact CORS origins, and exercise offline retries and duplicate submissions. Restrict photos and precise coordinates to authorized users. Keep secrets server-side and exclude report bodies from logs. Check host quotas before rollout. The recorded read benchmark excludes uploads, inference and long-lived streams.
