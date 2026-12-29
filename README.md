# BlueSignal

[Texture benchmark](evaluation/PHASE28.md) · [Source checks](evaluation/PHASE26.md) · [Four-input evidence comparison](evaluation/PHASE24.md) · [Feature inventory](docs/FEATURES.md) · [Priority video uploads](evaluation/PHASE23.md) · [Offline reporting and encrypted QR relay](evaluation/PHASE22.md)

[Knowledge base](docs/KNOWLEDGE.md) · [Master context](BLUESIGNAL_MASTER_CONTEXT.md) · [Engineering handbook PDF](docs/BlueSignal-Handbook.pdf) · [AI handover prompt](docs/AI_HANDOVER.md) · [Interview guide](INTERVIEW_PREPARATION.md)

**Flood reporting and incident review for citizens and local authorities**

[Open BlueSignal](https://blue-signal.vercel.app) · [Portfolio PDF](docs/BlueSignal.pdf) · [Engineering guide](docs/engineering.md) · [Benchmark evidence](evaluation/PHASE6.md) · [Resume bullets](docs/resume.md)

A citizen photographs a flooded underpass, pins its location and loses connectivity. BlueSignal keeps the report on the device until it can upload. An authority can then compare nearby reports, inspect the original photo and check what the AI inferred before deciding whether to verify it.

## How a report moves through BlueSignal

```mermaid
flowchart LR
  C[Citizen] --> W[React + Leaflet]
  W --> Q[(IndexedDB outbox)]
  Q -->|Retry online| A[Report API]
  W -->|Online| A
  A --> P[(PostgreSQL + pgvector)]
  P -->|Queued work| I[LangGraph inference]
  I -->|Scores and matches| P
  P --> F[Authenticated feed]
  F --> D[Authority dashboard]
  D -->|Human review| A
```

- **Report** with GPS or a manual pin, a description and a photo. Background retries depend on browser support.
- **Investigate** with a live map, image and text predictions, nearby evidence and weather context. Inspect disagreements before acting.
- **Ask Copilot** about a location in English, Hindi or Hinglish. Follow the cited report IDs to check the answer.
- **Monitor** reviewed predictions by model version and investigate shifts in the distribution of predictions.

## Measured results

| Question | Result | Scope |
| --- | --- | --- |
| How quickly can the API serve mixed reads? | 12.83 → **80.26 requests/s** | [20 concurrent local clients](evaluation/PHASE6.md) |
| How many floods did the review flag catch? | 20 → **48 of 50**, with 4 false positives | [100 balanced validation pairs](evaluation/RECALL.md) |
| Did Copilot answer or abstain correctly? | **48/50** checks passed, **40/42** exact source sets | [First V4 attempt on synthetic reports](evaluation/COPILOT-MULTILINGUAL.md) |
| Did monitoring detect an accuracy drop? | **497/500** simulated drops, **2/500** stable runs alerted | [Seeded simulation](evaluation/model-health-results.json) |

These tests measure separate tasks. Hosted latency depends on network conditions, model startup and service quotas. A review flag is a prompt for human inspection. Use official emergency channels for urgent help.

## Run locally

Start with the [PostgreSQL and Vite setup](docs/engineering.md#local-development). The manual review path needs no cloud AI keys. Authority registration requires a private invitation. Use synthetic reports for development and keep account credentials out of Git.

[![BlueSignal quality](https://github.com/Shubh-kumar1/BLUE-SIGNAL/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/Shubh-kumar1/BLUE-SIGNAL/actions/workflows/quality.yml) · [Docker, regression checks and production releases](docs/delivery.md)

[API monitoring, tracing and Grafana](monitoring/README.md)

[PostGIS hotspot clustering and benchmark](evaluation/SPATIAL.md)

[Three-day discharge forecasts and historical benchmarks](evaluation/FORECAST.md)

## Explore the code

| Area | Entry points |
| --- | --- |
| Web app and offline delivery | [React](frontend/src) · [Service worker](frontend/shell-worker.js) |
| Authentication and storage | [FastAPI](backend/app/main.py) · [Migrations](backend/alembic) · [Neon functions](login) |
| Intelligence | [Inference graph](inference/workflow.py) · [Copilot](frontend/api/copilot.mjs) · [Model health](frontend/src/utils/modelHealth.js) |
| Evaluation | [Investigation](evaluation/INVESTIGATION.md) · [Semantic search](evaluation/SEMANTIC.md) · [Risk](evaluation/RISK.md) · [SHAP](evaluation/SHAP.md) |

[MIT License](LICENSE) · BlueSignal Team

[Phase 15 disaster recovery runbook](recovery/README.md)
