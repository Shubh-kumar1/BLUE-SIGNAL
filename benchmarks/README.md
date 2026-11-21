# Benchmarks

This directory contains isolated benchmark scripts. Scripts must not import or modify application code.

## HTTP GET benchmark

The script sends real GET requests to a running server and saves raw timing/count data.

```bash
python benchmarks/http_benchmark.py \
  --base-url http://127.0.0.1:8000 \
  --endpoint /api/health \
  --requests 100 \
  --concurrency 10 \
  --timeout 15 \
  --name http-health
```

The backend must be running and its database must be reachable because `/api/health` executes `SELECT 1`.
The script exits with a non-zero status when requests cannot reach the server. It does not substitute simulated data.

Results are printed as JSON and saved to `benchmarks/results/<name>.json`.

## Hotspot polling vs. SSE benchmark

The script runs a 60-second dashboard-client simulation in each mode. It creates
10 flood reports at random intervals in each run, using the supplied citizen
token; the dashboard uses the authority token.

```bash
python benchmarks/sse_vs_polling.py \
  --base-url http://127.0.0.1:8000 \
  --citizen-token "$CITIZEN_TOKEN" \
  --authority-token "$AUTHORITY_TOKEN"
```

By default, polling runs every 2 seconds. After the 60-second report window, the
client continues observing for up to 30 seconds so late reports can be counted.
The comparison table counts dashboard hotspot GETs (including the SSE stream
connection), not the separate report-creation POSTs. Visibility delay is measured
from the start of the report POST to the first hotspot response or SSE event that
contains it. Requires `httpx` and a running backend with valid citizen and
authority bearer tokens.
