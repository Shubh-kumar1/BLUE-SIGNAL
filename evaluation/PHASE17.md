# Phase 17 | Multilingual Copilot regression

The public quality workflow runs on main, CI branches, pull requests, manual dispatch and Sunday at 03:17 UTC. See the GitHub Actions summary for each run. The existing Vercel release check requires the matching main run to succeed. No database credentials, citizen records, external generation APIs or paid runners are needed.

## Local run

Use Node 24. Install locked dependencies in frontend with npm ci. From the repository root run

```sh
node frontend/fetch-copilot.mjs
node evaluation/phase17.mjs
```

The fetch script checks the pinned SmolLM2 weights and tokenizer digests. PHASE17_MODEL can point to an already verified local copy. Pass --record to refresh the saved dashboard snapshot after reviewing a run. CI writes a separate job summary.

## What the test measures

The [50 questions](unseen-v4.json) are public regression fixtures. English, Hindi and Hinglish questions share ten synthetic English reports. Thirty factual questions run real quantized SmolLM2 CPU inference, including any retry. The UI response adapter receives the generated output via a simulated HTTP response. Twelve counts and eight refusals use the deterministic path.

Seven ambiguous queries replay [MiniLM and pgvector rankings](phase17-rankings.json). Search terms are checked for drift. To regenerate, use --refresh with PHASE17_PYTHON pointing to the evaluation Python environment, AI_CACHE_DIR containing the pinned multilingual model and tokenizer, and PGlite with pgvector available to evaluation/vector.cjs. Review ranking changes separately.

Each citation requires the exact expected ID set and matching excerpt. For generated answers the UI source index must identify the expected report. Count answers must have the correct number and no generation. Refusals require no sources. Generated text must contain the expected facts and match its labeled sentence after lowercasing and removing a leading article and final punctuation. This deliberately strict check can flag valid paraphrases. It cannot establish truth beyond the supplied source.

## Results and thresholds

The [saved CPU run](../frontend/src/utils/phase17-results.json) passed 17/17 English, 17/17 Hindi and 16/16 Hinglish questions. Exact citations passed 42/42 nonempty cases. All 30 generated answers matched normalized evidence. Median generation-path latency was 531 ms and p95 was 686 ms. The first answer took 960 ms. Timings include local retrieval, generation and source checks, excluding network, model downloads and vector preparation.

The [18 altered claims](phase17-probes.mjs) and 18 original controls test selected errors including location swaps and dropped counts. At 20834fd the guard blocked 14/18 alterations. It missed twelve, चार, ३ and teen when removed. After the fix it blocked 18/18 and accepted 18/18 originals. These probes measure specific guard behavior and do not estimate the live hallucination rate.

The workflow fails on any incorrect case, altered claim accepted, original control rejected or normalized source mismatch. Limits are 3 seconds p95 for generation-path calls and 250 ms p95 for local retrieval. The authority panel separately shows recent device or server request time, requests over three seconds, withheld results and errors for the last five turns. No chat text is uploaded for monitoring.

[Live browser test on 50 additional questions, first attempt and retest](LIVE50-V5.md)

[Phase 18 fresh live evaluation and retrieval fix](LIVE50-V6.md)
