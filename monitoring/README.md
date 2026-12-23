# BlueSignal operations

[Live snapshot](https://bluesignal-postgres-api.onrender.com/internal/monitor) · [Dashboard definition](dashboard.json) · [Integration test](check.sh)

## Read the signals

The monitoring page accepts a separate read-only bearer token. It fetches /metrics and /internal/traces on demand and sends a W3C traceparent to the health endpoint. Check for “Trace linked” and match the trace ID. The page does not store the token in local storage. Use HTTPS, close the tab when finished and never include the token in a URL.

- **API** records time to response headers by route template and counts status codes. A streaming connection can continue after the first response. Process counters reset on deploy or sleep. Counters include health probes.
- **PostgreSQL** reports status counts for the latest 100 AI jobs. Completed job p95 measures creation to final update, including waits and retries on both inference paths. Missing latency means no completed samples or an unavailable snapshot. Check bluesignal_jobs_available.
- **Render** records job, DistilBERT, CLIP and MiniLM wall times, including model slot contention. These individual stages cover the Render worker. Neon and Vercel do not export their own spans here. A quiet worker can show empty graphs.
- **Tracing** accepts W3C traceparent and discards baggage. A bounded in-process map links local submissions to the background worker. Restarts, retries, another process or eviction can start a new trace. Only the latest 256 span summaries remain in memory. Incoming trace IDs are untrusted correlation values. Authorization is independent.

## Private setup

For another deployment, generate a random 32-byte token, store its hexadecimal representation privately and set METRICS_TOKEN_SHA256 to the SHA-256 digest of the exact token string. Set it to an empty string to disable access. The existing Render service has a service-specific digest fallback. Rotate by replacing the verifier and updating the private client token. Credentials are never required by the frontend build.

The optional OTEL_EXPORTER_OTLP_TRACES_ENDPOINT sends spans to an operator-provided private OTLP/HTTP collector. It is unset by default. The in-memory viewer requires no external exporter.

## Grafana and Prometheus

CI starts isolated Grafana and Prometheus containers against a disposable PostgreSQL-backed API. It checks actual samples and runs all ten PromQL queries through Grafana. The containers expire with the job. No production secrets enter CI.

On a permitted Windows machine the optional [launcher](start.ps1) expects extracted Grafana and Prometheus distributions in D:\BlueSignal-Monitor\grafana and D:\BlueSignal-Monitor\prometheus, and the token in D:\BlueSignal-Monitor\scrape.token without a trailing newline. Windows Application Control blocked the local binaries during setup on the development PC. The launcher remains unverified there. Use the live snapshot if unavailable.

The launcher binds both services to loopback, provisions the dashboard at http://127.0.0.1:13000/d/bluesignal and stores a separate admin password outside the checkout. It enables a ten-minute scrape window at 30-second intervals. Avoid continuous scraping of sleeping free services. Prometheus data is capped at three days or 256 MB. Treat local storage and loopback access as private.

For an increase in 5xx responses, match the route and trace ID to a failing span and check the latest deployment. For rising job latency, compare queued jobs, failed jobs and per-stage durations before attributing the delay to inference.
