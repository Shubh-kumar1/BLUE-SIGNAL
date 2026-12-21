# Multilingual Copilot regression test

The [50 new questions and expected sources](copilot50.json) use ten synthetic reports with English text, reused across English, Hindi and Hinglish queries. The questions and expected facts were fixed before the baseline on 146b9b0. We used the failures to tune retrieval and generation, so these scores describe this regression set only. They do not estimate production accuracy or Hindi-language answer fluency. Answers remain in English.

| Check | [Before](copilot50-before.json) | [After](copilot50-after.json) |
|---|---:|---:|
| All checks passed | 31/50 | 50/50 |
| English | 15/17 | 17/17 |
| Hindi | 8/17 | 17/17 |
| Hinglish | 8/16 | 16/16 |
| Incident answers with required facts and exact sources | 21/30 | 30/30 |
| Correct feed counts and exact sources | 4/12 | 12/12 |
| Correct abstentions | 6/8 | 8/8 |
| Exact source set on answerable questions | 28/42 | 42/42 |
| Median time for cases invoking SmolLM2 | 404 ms | 445 ms |
| 95th percentile for cases invoking SmolLM2 | 816 ms | 784 ms |
| Slowest response across all questions | 1357 ms | 995 ms |

## Scoring and review

Incident answers require the expected source set, a displayed model answer tied to the target and every required content word. A correct excerpt alone earns no credit. Counts require the exact matching report IDs, an accurate count and no generation attempt. Forecasts, safety requests, destructive actions and an absent location require no citations. The benchmark checks that each excerpt matches the original description. The exact-set metric in the raw summary also includes the eight expected empty sets.

I reviewed the displayed text and raw attempts against the cited incident descriptions. I found no unsupported claims in the 27 displayed baseline model answers or the 30 displayed final model answers. Baseline answers sometimes described a different incident or omitted details. Those fail relevance or completeness even when supported by their own source. The raw model substituted “Villagers” for “Volunteers” four times before and once after. None of those attempts were displayed. The revised retry also restored “waste” in three answers about a blocked canal. Text matching alone cannot establish entailment. There was no independent human adjudication.

The changes normalize Hindi and Hinglish filters, recognize additional infrastructure terminology, decline unsafe requests and retry unsupported or incomplete short generations once. Both the browser and server apply source checks. The previous 45-question retrieval set retained 44 first-source hits with and without vector availability.

## Reproduction

Use the environment in [SEMANTIC.md](SEMANTIC.md) with frontend packages installed. Run `node evaluation/copilot50.mjs MODEL_DIRECTORY PYTHON_EXECUTABLE rerun` from the repository root. The model directory must contain model.onnx and tokenizer.json as described in [COPILOT.md](COPILOT.md). Compare the resulting JSON to the archived runs. The original baseline used the previous checked retry on 146b9b0.

Timings cover local answer selection and CPU decoding including retries in one Node process. Queries that need vector search use precomputed MiniLM and PGlite pgvector rankings. Vector preparation, network, login and browser rendering are excluded. Both runs invoked generation on 30 questions, but the baseline included two out-of-scope requests and missed two incident queries. The final run invoked the model on all 30 incident questions only. These measurements are separate from the live idle benchmark.