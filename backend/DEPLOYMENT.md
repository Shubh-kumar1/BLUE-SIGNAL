# Production cutover checklist

The current legacy Flask service writes SQLite and photos to its local filesystem. A replacement instance cannot read that disk. Do not switch traffic until a consistent backup is restored and checked or an empty launch has been explicitly approved.

1. Confirm web, database and build quotas, the absence of automatic paid overages, and a non-expiring PostgreSQL destination. Keep automatic service deploys off during cutover. Never commit a database, photos, environment files or credentials.
2. Quiesce writes. Obtain a consistent SQLite backup, including committed WAL changes, and its matching uploads directory. Preserve an independent copy and test recovery before proceeding.
3. On Python 3.12 or newer, install requirements.txt from the backend directory. Set APP_ENV=production, MANUAL_REVIEW_ONLY=true, LOAD_AI_MODELS=false and the exact frontend origin in CORS_ORIGINS. Use separate random secrets for SECRET_KEY (at least 32 characters) and AUTHORITY_REGISTRATION_TOKEN. Set DATABASE_URL privately to a direct TLS PostgreSQL connection supporting LISTEN. Use a small pool with room for the listener. No AI provider or API key is needed for manual review.
4. Run python -m alembic upgrade head on the new, isolated database. Revision 0004 preserves older automated approvals as legacy_review for human confirmation. Never rely on a schema downgrade as a substitute for a backup.
5. Run python scripts/migrate_sqlite_to_postgres.py /backup/bluesignal.db --uploads /backup/uploads --dry-run and review the counts. For an approved legacy import, repeat without --dry-run. The importer expects empty tables, disables the public fixture accounts, and rejects missing images. Confirm IDs, user access, votes, review status and photo retrieval before switching. Skip the importer only for an explicitly approved empty launch.
6. Start with python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT --no-access-log. Do not log query strings at the proxy. Existing browser stream and export clients pass access tokens in URLs. Check that /api/health reports postgresql. Test citizen upload and authority-only verification on a staging copy. Confirm a second client receives the update. Verify backups, restore procedures, rate limits and capacity for photos before inviting real users.
7. Switch the frontend API origin only after testing. Preserve the former system until the new system is accepted. If a check fails before cutover, keep the existing origin. After cutover, reconcile new writes before any rollback.

Free hosts can sleep or exhaust quotas. This application must not be relied on for emergency dispatch.

## Fresh Neon Free deployment

Use a new empty Neon Free project. Keep production secrets in the host environment only. Run the backend from the backend directory with pip install -r requirements.txt and sh start-free.sh. Set the canonical CORS_ORIGINS, a pooled TLS DATABASE_URL, SECRET_KEY and AUTHORITY_REGISTRATION_TOKEN. The invitation code is available to the owner in the web service environment and must stay private.

This entry point runs Alembic before accepting traffic and uses a single process with after-commit events. It needs no dedicated LISTEN connection. Use /healthz for platform liveness checks and /api/health to test the database. This setup disables paid AI services and background inference. For multiple replicas switch to direct PostgreSQL connections and disable SINGLE_WORKER_STREAMS.

## Browser AI and free-only fallback

The free API sets SERVER_SCORES=true. Posts, photos and AI jobs commit together.
One CPU worker runs quantized DistilBERT and CLIP ViT sequentially with no browser required.
Weights are downloaded from pinned revisions and checked against SHA-256 hashes.
The first job after a fresh deployment may take longer. A stopped host resumes the queue
when it wakes. Rebuild the CLIP label vectors with python app/services/cpu_inference.py build-prompts
if the model or labels change. The authority browser handles missing legacy results and failed jobs.
The browser loads pinned quantized DistilBERT MNLI and CLIP ViT-B/32 weights from
Hugging Face on demand. Real report results are saved in PostgreSQL and streamed to other reviewers. Practice results stay in the tab. These are relative
label scores, not calibrated flood probabilities. Human verification remains required.
The free host uses ONNX Runtime and does not load PyTorch.

Cloud text review is off by default. Only an operator who has confirmed the
provider account has no billing or payment method should configure a server-side
GEMINI_API_KEY or GROQ_API_KEY and its matching GEMINI_FREE_ONLY_CONFIRMED or
GROQ_FREE_ONLY_CONFIRMED flag (exact value true). Never use VITE_ for secrets.
The flags are operator attestations and cannot verify provider billing changes.
Remove the flag before changing a provider plan. Leave both unset for local-only use.
On local text failure, an authority can explicitly request text review.
Gemini runs first when enabled, then Groq on failure. Do not submit sensitive text.
The fallback does not send the photo or separate location or identity fields.
