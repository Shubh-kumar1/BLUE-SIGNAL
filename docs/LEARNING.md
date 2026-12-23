# Study BlueSignal

## Learning path

Start with the earliest version. Read git show c61fa75:backend/app.py and git show --stat 5d3a08f. Trace a browser form through an HTTP request to a stored row. Learn GET, POST, status codes, JSON and foreign keys. Avoid running historical code with real credentials.

Next follow a synthetic submission from CitizenFeed to the outbox and the API. Draw the relationship between users, posts and reports. Predict what should happen if a response is lost after the database commits. Check that the retry retains its original submission ID.

Then open a practice authority session. Filter by urgency, inspect a pin and follow the evidence. Explain why an accepted upload, completed analysis and verified incident can appear at three different times. Work through the manual path before adding AI.

Only when requested, move on to embeddings, retrieval, classification and forecasting. For each model identify its input, target, baseline and one failure case. Finally trace a change through the CI workflow and verify its deployed revision.

## Run and maintain

For a local manual-review environment use Python 3.12, Node 22 or 24, PostgreSQL and an isolated database. In backend create and activate a virtual environment, install requirements.txt and requirements-test.txt, then set DATABASE_URL, SECRET_KEY and AUTHORITY_REGISTRATION_TOKEN privately. Use MANUAL_REVIEW_ONLY=true and LOAD_AI_MODELS=false.

Run python -m alembic upgrade head against the isolated database. Start python -m uvicorn app.main:app --host 127.0.0.1 --port 8000. Check /api/health. In frontend run npm ci and npm run dev. Visit localhost:5173. A production frontend build defaults to hosted routes. Set VITE_API_BASE_URL explicitly for isolated previews.

Run npm test and npm run build in frontend and login. Run python -m unittest discover -s tests in backend and python -m unittest discover in inference with the matching dependencies. From the root run node ci/replay.mjs and node evaluation/phase11.mjs. Use the workflow for Docker database integration.

Check git status, branch, remote main and the exact published SHA. A local feature branch can track a different upstream. Avoid committing generated credentials, model caches or photos. Use D: for local work and temporary storage. Never write to OneDrive. Keep every service free and stop before any charge.
