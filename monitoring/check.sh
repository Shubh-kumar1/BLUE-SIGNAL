#!/usr/bin/env bash
set -euo pipefail
cd monitoring
tmp=$(mktemp -d)
trap 'rm -f "$tmp/scrape.token" "$tmp/targets.json" "$tmp/prometheus.yml"; rmdir "$tmp"' EXIT
printf '%s' "$MONITOR_TOKEN" > "$tmp/scrape.token"
echo '[{"targets":["127.0.0.1:8000"]}]' > "$tmp/targets.json"
sed 's/scheme: https/scheme: http/;s/interval: 30s/interval: 2s/; /interval: 2s/a\  scrape_timeout: 1s' prometheus.yml > "$tmp/prometheus.yml"
chmod 755 "$tmp"
chmod 644 "$tmp"/*
docker run -d --name prometheus --network container:api -v "$tmp:/etc/prometheus:ro" prom/prometheus:v3.17.0 \
  --config.file=/etc/prometheus/prometheus.yml --web.listen-address=127.0.0.1:19090
docker run -d --name grafana --network container:api \
  -v "$PWD/provisioning:/etc/grafana/provisioning:ro" -v "$PWD/dashboard.json:/boards/health.json:ro" \
  -e BLUE_DASHBOARDS=/boards -e GF_ANALYTICS_REPORTING_ENABLED=false -e GF_PLUGINS_PREINSTALL_DISABLED=true \
  -e GF_SECURITY_ADMIN_PASSWORD="$MONITOR_TOKEN" grafana/grafana:13.4.1
docker exec -i -e MONITOR_TOKEN api python - <<'PY'
import os, time, requests
base = 'http://127.0.0.1:3000/api'
auth = ('admin', os.environ['MONITOR_TOKEN'])
def get(path, **params):
    response = requests.get(base+path, auth=auth, params=params, timeout=5)
    response.raise_for_status()
    return response.json()
def query(expr):
    return get('/datasources/proxy/uid/blue-prom/api/v1/query', query=expr)['data']['result']
for _ in range(45):
    try:
        panels = get('/dashboards/uid/bluesignal')['dashboard']['panels']
        if query('bluesignal_jobs_available == 1') and query('bluesignal_requests_total{code="200"}'):
            break
    except requests.RequestException:
        pass
    time.sleep(2)
else:
    raise RuntimeError('Grafana did not return the PostgreSQL and API metrics')
assert len(panels) == 10
for panel in panels:
    query(panel['targets'][0]['expr'])
print('Verified all 10 Grafana queries and live Prometheus samples')
PY
