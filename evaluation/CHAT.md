# Authority chat evaluation

This is the retrieval baseline. See [Copilot evaluation](COPILOT.md) for the optional local generation stage.

From the repository root, use the environment in SEMANTIC.md and install frontend dependencies with npm ci in frontend. Run node evaluation/chat.mjs with an optional backend Python executable argument. Run npm test in frontend for filter, isolation, follow-up and source selection checks.

Chat uses a browser LangChain sequence and an extractive answer template with report excerpts. The production semantic route runs the existing MiniLM and pgvector search. Counts and status filters operate on the authority feed, independent of map filters. Topic answers cite up to five close results from the top 50 indexed matches. New reports can be absent during indexing. Follow-ups filter previously cited IDs against the current snapshot. No hosted LLM, conversation storage, forecasting or automatic verification.

On 45 synthetic questions across 15 reports, the initial version ranked 33 intended reports first, returned 132 citations and abstained 10 times. Preserving more query context and narrowing the relevance band yielded 35 first hits, 37 answers containing the target, 41 citations and 8 abstentions. All 41 excerpts matched their source records. This checks provenance, not semantic correctness. See chat-results.json. These are tuning data, not held-out results or production accuracy. The benchmark runs actual local embeddings, pgvector through PGlite and the UI answer chain. It excludes network latency and browser model loading.

For the isolated Chrome smoke test use checks/chat.cjs in frontend with DEMO_ORIGIN and PRACTICE_AUTHORITY_NAME and PRACTICE_AUTHORITY_PASSWORD supplied privately. Never commit credentials.
