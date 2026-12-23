# BlueSignal interview guide

Practice a 60-second introduction, a two-minute design explanation and one evidence-backed trade-off. Adapt each answer to your own contribution.

### 1. How would you introduce BlueSignal?

A citizen can report flooding with a photo and location despite intermittent connectivity. Authorities see a map and a review queue. AI suggests related evidence and prioritizes checks. A human verifies the report. Demonstrate one report from capture to decision.

### 2. What did you personally build?

Answer from your own experience. Identify a decision you made, a file you can explain, a test you ran and a defect you fixed. Describe AI assistance honestly. Do not claim independent model training where you used pretrained inference.

### 3. Why PostgreSQL?

A transaction can link posts, photos and jobs. Foreign keys enforce relationships. pgvector supports semantic similarity and PostGIS supports geodesic distance. The trade-off is managing extensions and potentially large photo storage.

### 4. What if the server commits but the response is lost?

Keep the local item and reuse its submission identity. Reconcile on retry. A new ID risks duplicates. Semantic similarity addresses separate reports of an incident and cannot replace idempotency.

### 5. How is concurrency controlled?

The worker claims a job under a row lock. A lease lets another worker recover abandoned work. Before finalizing, the owner checks the lease. Test a delayed completion after another worker has reclaimed the job.

### 6. How do you protect access?

Validate token signatures and intended scope on the server. Require an authority role for review actions. Keep stream credentials in headers. Test missing credentials and citizen access separately. UI visibility alone cannot enforce authorization.

### 7. What made the API faster?

The profile query filtered posts before vote aggregation. The dashboard selected fewer fields. At 20 local clients p95 fell from 2262 to 339 ms. Repeat on the same data and load pattern before attributing improvements to code.

### 8. How does semantic search work?

MiniLM converts multilingual text to vectors. Compare a query with indexed reports. On 45 authored queries it retrieved the intended report first 36 times versus 10 for word overlap. Hinglish remained the weakest of the three groups.

### 9. Why combine retrieval methods?

Vectors can match paraphrases but confuse similar places. BM25 emphasizes distinctive words. Exact phrase weighting helps with names. Restrict candidates to the authorized snapshot before ranking. Test a higher-scoring distractor and a missing location.

### 10. How do you evaluate hallucinations?

Check source IDs, quantities and required facts. Include unsupported questions and deliberately altered answers. A passing lexical check still cannot prove entailment. Manually inspect ambiguous negation, omitted qualifiers and contradictions.

### 11. Why did recall improve?

The initial rule missed cases with vague titles. Strong visual evidence can now trigger review. With 48 true positives, four false positives and two misses, precision is 48/52 and recall is 48/50. Consider the extra review workload.

### 12. What is drift?

A change in predicted classes or scores can indicate a shift in input mix. Accuracy requires labeled outcomes. Compare like model versions, check review coverage and inspect examples before recommending retraining.

### 13. What is the difference between agents and automation here?

LangGraph coordinates bounded steps for scoring, comparison and suggestions. The browser investigation uses a separate graph over visible evidence. Neither graph is authorized to dispatch help or verify incidents.

### 14. How do you avoid leakage in time series?

Use only completed UTC days for predictors. Fit thresholds on the training period. Choose the model and estimate error ranges on validation years. Reserve later targets for testing. Historical revisions can still make replay easier than live forecasting.

### 15. How do you debug a slow answer?

Separate feed retrieval, vector wait, first model load, decoding and rendering. Check a trace for the paths actually instrumented. Look for unavailable providers or pending jobs. Report cold and warm measurements separately.

### 16. How would you scale it?

Measure media sizes, query plans, pool waits and queue age first. Test pagination, incremental snapshots, bounded worker concurrency and accessible object storage on an isolated copy. Describe these as proposals until measured.
