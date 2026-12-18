# LangGraph report triage

With SERVER_SCORES and VECTOR_SEARCH enabled the existing database worker invokes a bounded LangGraph StateGraph for each new report. No hosted agent, tracing service, new queue or API key is needed. The persisted job can resume after a service restart. A sleeping free host can delay processing until it wakes.

1. Scan for selected English, Hindi and Hinglish rescue terms to flag potential urgent wording before inference.
2. Run local DistilBERT hybrid and optional CLIP scoring. Reuse persisted scores on retries.
3. Index using multilingual MiniLM. Route to nearby pgvector comparison only after successful indexing. Compare within 300 m and 120 minutes at cosine similarity of at least 0.45.
4. Save triage under the report's existing browser_analysis JSON and notify authority clients. First means possible rescue language. Soon includes flood signals, possible matches and incomplete checks. Standard means routine review. These are ordering heuristics. Negation can trigger a false alarm and unrecognized wording can be missed.
5. Only a human verifies reports. No automatic deletion, suppression, public alert or dispatch. The initial duplicate snapshot is directional. Report details recheck current matches. A failed step can retry via the worker. Previously completed reports are not bulk reprocessed.

The queue sorts within the current filters, keeps missing automation visible and places verified items last. Semantic search retains similarity order. Practice data uses simulated urgency only. No private demo submissions are sent to the production worker.

## Reproduce

With backend requirements installed, run python evaluation/workflow.py from the repository root. Set AI_CACHE_DIR to a prepopulated weights directory for offline use. First use otherwise downloads public models. Run python -m unittest discover -s tests from backend and npm test from frontend.

The benchmark runs actual graph nodes and model subprocesses with six authored cases, including a generated gray JPEG for the CLIP path. Storage uses temporary SQLite with a unit-vector dot product substituted for the pgvector operator. This checks routing and persistence, not PostgreSQL latency or flood classification quality. The nearby repeat was flagged, the distant and stale repetitions were excluded. Four rescue examples stayed first. Sixty replays preserved six vector entries and zero verifications. Local timings exclude network and queue delay. See workflow-results.json for measurements. The API suite separately exercises a transient model error, background retry, partial failure and manual review.
