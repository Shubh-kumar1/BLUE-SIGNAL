# Continuous integration and delivery

[Quality runs](https://github.com/Shubh-kumar1/BLUE-SIGNAL/actions/workflows/quality.yml) · [Production verification](https://github.com/Shubh-kumar1/BLUE-SIGNAL/actions/workflows/live.yml)

## What runs

[Quality](../.github/workflows/quality.yml) runs on pull requests, pushes to main and ci/** branches, and manual dispatch. Two jobs run in parallel on standard Ubuntu runners for public repositories. The jobs have read-only repository access. No cloud credentials, production data, image registry or uploaded build artifacts are required.

| Job | Failure conditions |
| --- | --- |
| Web | Clean npm installs, tests or production builds fail in frontend or login. The frozen decision rule misses its baseline. |
| Docker | Dependency checks, API tests, worker contracts, Alembic migrations, pgvector schema, inference checks or the running API health check fails. |

The API suite uses temporary SQLite databases for isolation. A separate Docker network runs a disposable PostgreSQL 17 instance with pgvector. The runtime container must respond to /api/health with the PostgreSQL dialect. No service publishes a host port.

## AI regression coverage

[Model tests](../ci/models.py) exercise quantized DistilBERT with multilingual rules, CLIP output shape and finite variation on a synthetic JPEG, and MiniLM cross-language ranking. The first run downloads public assets at pinned revisions and checks their digests. Model host failures can block the build. These smoke checks do not estimate real-world accuracy.

[Replay](../ci/replay.mjs) runs the current dashboard rule against 100 [frozen predictions](../ci/validation.json) from the separate [validation sample](../evaluation/RECALL.md). Only labels, scores and ground truth are retained. At least 48 of the 50 positive examples must be flagged with at most four false alarms. A replay checks decision logic. When model weights or preprocessing change, rerun the original paired evaluation on source images before refreshing this fixture. Keep a separate unseen set for generalization claims.

## Reproduce locally

From the repository root with Docker, Node 24 and npm installed, run the following commands. Use a Docker host with enough space for Python packages and model downloads.

```sh
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix login ci
npm --prefix login test
npm --prefix login run build
node ci/replay.mjs
docker build --target checks -t bluesignal-checks .
docker run --rm bluesignal-checks
docker run --rm -w /srv/inference bluesignal-checks python -m unittest discover
docker run --rm bluesignal-checks python /srv/ci/models.py
docker build -t bluesignal-api .
```

The final image runs FastAPI as UID 10001. Supply DATABASE_URL, SECRET_KEY and AUTHORITY_REGISTRATION_TOKEN at runtime. Migrate the target database separately. Use a writable volume for any durable filesystem uploads. The CI runtime uses manual review and an ephemeral upload directory. The existing hosted API retains its packaged model startup path.

## Production and recovery

Vercel's existing Git integration starts a web build on main. After bundling, [the release script](../frontend/release.mjs) queries the public GitHub API for a successful push run on main matching the exact commit. It fails closed on failed or cancelled checks, missing commit metadata or exhausted retries. The previous live deployment stays in place if the build fails. Previews skip this production gate.

A separate workflow checks the live revision, homepage and service worker after a successful main run. A failed smoke test signals a problem after deployment and does not automatically roll back. For a regression, revert the offending change on main and verify the new revision. For a transient API limit or provider outage, inspect the logs and retry the build for the same passing commit when service recovers.

The gate covers the Vercel web deployment. It does not publish containers or redeploy Render or Neon. Check provider quotas before changing plan, repository visibility or runner type. Keep paid overages disabled.

[Phase 17 Copilot regression checks and timing thresholds](../evaluation/PHASE17.md)
