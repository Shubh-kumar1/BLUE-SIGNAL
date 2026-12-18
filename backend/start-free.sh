#!/bin/sh
set -eu
: "${DATABASE_URL:?Set the Neon PostgreSQL connection string in the host environment}"
: "${SECRET_KEY:?Set the signing secret in the host environment}"
: "${AUTHORITY_REGISTRATION_TOKEN:?Set a private invitation code for authorities}"
export LOCAL_AI_ONLY=true SERVER_SCORES=true VECTOR_SEARCH=true
export LANGSMITH_TRACING=false LANGCHAIN_TRACING_V2=false LANGCHAIN_TRACING=false
export APP_ENV=production MANUAL_REVIEW_ONLY=true SINGLE_WORKER_STREAMS=true
export DB_POOL_SIZE=3 DB_MAX_OVERFLOW=2 LOAD_AI_MODELS=false
# Installed at build time. Fail deployment before traffic if the wheel is incomplete.
AI_CACHE_DIR=$(python -c 'from bluesignal_weights import require_bundle; print(require_bundle())')
export AI_CACHE_DIR BLUESIGNAL_PACKAGED=1
python -m alembic upgrade head
exec python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1 --no-access-log
