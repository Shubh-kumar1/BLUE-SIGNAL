# Phase 6 · Local PostgreSQL load test

[Before](phase6-before.json) and [after](phase6-after.json) use the same isolated PostgreSQL 18 harness, a single Uvicorn process and a 3+2 connection pool. Each run creates 1,000 synthetic posts, 10 belonging to the queried profile, and 100 map reports. An even mix of authenticated profile and hotspot reads uses loopback HTTP with persistent sessions. Each concurrency level has two warmups per client and 300 timed requests, including response decoding and row checks. Any HTTP or assertion failure aborts the run.

| Concurrent clients | Requests/s before | Requests/s after | p95 before (ms) | p95 after (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 38.88 | 125.76 | 41.93 | 10.26 |
| 10 | 12.58 | 82.28 | 1291.65 | 178.45 |
| 20 | 12.83 | 80.26 | 2262.10 | 339.21 |

Profile reads filter before vote aggregation. The authority query selects response fields directly. Individual event lookups now target one record. The 20-client mixed run improved throughput 6.26× and reduced p95 by 85.0%. These are single local runs, not free-host capacity estimates. The test excludes AI inference, uploads, streaming and WAN latency. Full feed snapshots still scale with report count.

Run from the root on Windows with PostgreSQL 18 and backend dependencies. Use python evaluation/local.py after for the current API. For before, use the same harness with backend from 7e27a5d. These commands replace the corresponding measurement JSON. This machine used the Python psycopg implementation with the installed PostgreSQL bin directory on PATH. The harness initializes and stops its own disposable server.

## Rollout

Use Authorization bearer headers for both SSE streams and report export. Refresh old browser tabs on deployment. Keep API responses private and prevent caching. Vercel serves hashed build assets with immutable caching and revalidates the service worker. Public source maps are disabled. Monitor authentication failures and connection pool waits. A broader production capacity assessment still needs sustained traffic, concurrent media uploads, failure recovery and a review of hosting quotas.
