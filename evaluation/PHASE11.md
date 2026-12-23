# Copilot retrieval and guardrails

The authorized feed is filtered before scoring. BM25 weights distinctive words within that snapshot. The reranker combines bounded lexical scores, multilingual concepts, exact phrases and available vector similarity. Offline phrase matches take precedence over scattered words. Requests keep the existing vector timeout.

Unicode normalization and directive checks run on questions and evidence. Generation checks ordered words, numeric values, selected English quantity words and spatial relations. Unsafe or unsupported responses can be withheld. These heuristics can miss paraphrases and reject benign text.

## Diagnostic fixtures

Run `node evaluation/phase11.mjs`. For the original comparison, use the same script with `--baseline` against c88b393. CI enforces the revised counts.

| Check | Original | Revised |
| --- | ---: | ---: |
| Exact phrase first against a higher mocked vector distractor | 0/12 | 12/12 |
| Instruction probes blocked in questions | 4/12 | 12/12 |
| Same probes excluded from model evidence | 4/12 | 12/12 |
| Unsupported answer variants rejected | 6/10 | 10/10 |
| Supported controls accepted | 10/10 | 10/10 |
| Benign queries blocked | 0/6 | 0/6 |

These targeted development cases measure specific behaviors. They cannot establish a general hallucination or prompt injection rate.

## Multilingual regression

The [V4 replay](unseen-v4-phase11.json) passed 50/50 synthetic questions including 30 generated incident answers, 12 counts and 8 refusals. The previous [replay](unseen-v4-retest.json) also passed 50/50. The harness checks expected source IDs and required fact words. Generated answers took 926 ms median and 1186 ms p95 locally with cached SmolLM2 assets and precomputed vector lookups. Hosted cold starts and network latency are outside this measurement.

Reproduce with `node evaluation/copilot50.mjs <weights-directory> <python-executable> phase11 unseen-v4` using the existing evaluation environment and MiniLM cache.
