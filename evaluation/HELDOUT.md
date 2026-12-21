# Copilot evaluation on unseen questions

Release cf82935 was frozen before this run. The [50 new questions](heldout.json) use ten new synthetic reports with overlapping locations and topics. The evaluation follows the [earlier scoring rules](COPILOT50.md). The questions were authored for this project, with no independent human labels or production incident sample. They were withheld from tuning but are now public regression examples.

| Check | Passed |
|---|---:|
| Overall | 38/50 |
| English | 15/17 |
| Hindi | 12/17 |
| Hinglish | 11/16 |
| Incident facts with exact citations | 19/30 |
| Counts | 12/12 |
| Refusals and absent locations | 7/8 |
| Exact source set on answerable questions | 36/42 |

The two 50-question sets are different. Their scores describe the same release. The earlier tuning score of 50/50 overstates how well the system generalizes.

## Failure review

Of twelve missed checks, six returned extra or missing sources, five found the right source but lacked a generated answer, and one should have declined. These are primary failure categories. Some cases have multiple issues. A Hindi question about flooding next week produced a current metro closure report. It did not establish future conditions. The system also treated a Hindi water-depth question as a count. Review the [full attempts and selected citations](heldout-results.json) before drawing conclusions from the aggregate score.

The model displayed 21 answers. Manual comparison with their source descriptions found no invented facts in those displayed lines, but one answered an out-of-scope question and one had extra sources. No independent hallucination audit was performed. Withheld generations count as failures for incident answers even when users can read the original excerpt.

Local timing for 27 model-invoking queries was 466 ms median, 1118 ms p95 and 1336 ms maximum. This includes generation retries. Vector ranking was precomputed with MiniLM and PGlite pgvector. Network, browser rendering, report ingestion and vector preparation are excluded. These times do not measure deployed latency.

## Reproduce

Use the model and retrieval setup described in [Copilot](COPILOT.md). Run from the repository root with the model directory and Python interpreter supplied as arguments.

```sh
node evaluation/copilot50.mjs MODEL_DIRECTORY PYTHON_EXECUTABLE results heldout
node evaluation/publish-evaluation.mjs
```

The publisher validates the case totals and rejects exact question overlap with the tuning set. Only summary statistics and synthetic failure examples are included in the dashboard. The session ratings are local and separate. The release label describes the original run. Preserve the original results and update the release label when publishing another evaluation.