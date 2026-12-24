# Live Copilot evaluation | Set 5

[Questions and labels](live50-v5.json) · [First attempt](live50-v5-first.json) · [Retest](live50-v5-retest.json) · [Browser test](live50-v5.cjs)

The first attempt used revision 1a2c606. These 50 questions had no normalized exact matches in prior evaluation JSON files. They were written for this project before testing. The second run on d573d56 reused the questions after tuning. It is a regression result and cannot estimate accuracy on future questions.

| Measurement | First attempt | Retest |
| --- | ---: | ---: |
| English | 12/17 | 17/17 |
| Hindi | 11/17 | 17/17 |
| Hinglish | 10/16 | 16/16 |
| Strict pass | 33/50 | 50/50 |
| Factual questions passing | 13/30 | 30/30 |
| Counts | 12/12 | 12/12 |
| Refusals or absent location | 8/8 | 8/8 |
| Exact citation sets where required | 28/42 | 42/42 |
| Correct citation among generated answers | 16/16 | 30/30 |
| Generated answers matching normalized evidence | 13/16 | 30/30 |
| Generated response median | 1,227 ms | 1,559 ms |
| Generated response p95 | 3,084 ms | 2,005 ms |
| First generated response | 3,084 ms | 2,359 ms |
| Generated responses within three seconds | 15/16 | 30/30 |

## Test boundaries

Each run used a clean Chrome context, the deployed authority practice dashboard and real server SmolLM2 endpoint. Ten English synthetic reports were added only to the disposable practice IndexedDB alongside the simulation feed. This avoids writes to live PostgreSQL. Questions target distinct practice locations. English, Hindi and Hinglish describe question languages. Generated text is English. The test clears conversation context between questions.

Timings run from form submission to the observed DOM update with the final result and no progress indicator. They include retrieval, network and generation when used. They exclude login and initial page load. A fresh browser does not guarantee an idle server. Counts and refusals made no model requests. Median and p95 use nearest rank. Different numbers of answers make direct speedup claims unreliable.

Each factual result requires the expected facts, exact source IDs, excerpts, place and verification labels, an enabled citation, and the inline link index pointing to the correct source. The strict score also requires equality to the cited sentence after normalizing case, initial articles and final punctuation. Counts check source sets and reported totals. Refusals check for no sources or generation. We inspected refusal text for this run.

Fourteen first-run questions lacked matching evidence. The local multilingual concept map now covers additional transport, rescue, housing and civic vocabulary. Short incomplete outputs retry using evidence-constrained extraction, and added passive auxiliaries are screened. The first three text mismatches comprise one supported fragment about cotton rolls and two malformed bus-depot sentences. A mismatch alone cannot establish hallucination. Every retest generation matched its cited sentence. This checks support within the feed, not real-world truth.

## Reproduction

Run `node evaluation/live50-summary.mjs` to summarize the saved measurements and `node evaluation/live50-search.mjs` for the offline retrieval check in CI. The browser test requires Chrome, playwright-core and PRACTICE_FILE pointing to a private practice login file outside the checkout. Run `node evaluation/live50-v5.cjs <new-output-path>` only for an authorized live test. Keep credentials out of Git. CI uses offline retrieval and the separate Phase 17 model tests. It never logs into the practice account.
