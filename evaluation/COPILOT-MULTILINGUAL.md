# Multilingual Copilot evaluation

Each batch has 10 synthetic English reports queried once per language, 12 feed counts and 8 unsupported requests. Questions are author-written, with repeated task patterns. First attempts and post-fix replays are separate. No estimate of production accuracy follows from these small samples.

| Batch | First attempt | Replay | Change before replay |
|---|---:|---:|---|
| [Original held-out](heldout-results.json) | 38/50 | [50/50](heldout-release.json) | Location aliases, intent detection and decoding changes |
| [V2](unseen-v2-results.json) | 44/50 | [50/50](unseen-v2-retest.json) | Constrained retries after unsupported generations |
| [V3](unseen-v3-results.json) | 36/50 | [50/50](unseen-v3-final.json) | Quantity handling, passive evidence, topic vocabulary and evaluator alignment |
| [V4](unseen-v4-results.json) | 48/50 | Unused for tuning | Frozen af4de2b |

V2 first attempt scored 16/17 Hindi and 14/16 Hinglish. V3 scored 15/17 and 11/16. Its intermediate replay scored 46/50 because the evaluator still skipped all English “how many” generations. The final replay uses the UI countOnly flag.

## V4 first attempt

English 16/17, Hindi 16/17 and Hinglish 16/16. Exact source sets on 40/42 answerable questions. All 8 refusals passed. Retrieval missed a Hindi shed question and a Chennai count with extra feed wording. Counts passed 11/12. Incident answers passed 29/30. All 29 returned answers closely reproduced the cited text with no unsupported detail observed. The remaining incident had no answer.

SmolLM2-135M-Instruct generated English responses locally. Median 612 ms, p95 933 ms, maximum 952 ms across 29 generation cases including retrieval over prepared results, retries and checks. Excludes vector preparation, downloads, network and hosting cold starts. Counts and refusals use no LLM. Scoring checks exact source IDs, expected words and report counts, not full semantic entailment.

Run from the repository root with the cached ONNX model, tokenizer and evaluation Python environment described in [the earlier evaluation](HELDOUT.md).

    node evaluation/copilot50.mjs MODEL_DIRECTORY PYTHON_EXECUTABLE replay unseen-v4
    node evaluation/publish-evaluation.mjs

The publisher uses the recorded first attempt and original-set replay. It checks for exact question reuse across previous suites. Related topics and paraphrases remain possible.

## Post-release replay

[Same V4 questions after fixes](unseen-v4-retest.json) passed 50/50 including 42/42 source sets. Shed terms now match across scripts and count filters ignore feed qualifiers. This is a regression run, separate from the original 48/50.
