# Authority Copilot

Open Ask BlueSignal on the authority dashboard. Enable Generate answers with Qwen 2.5 to run the pinned 0.5B Instruct q8 model locally in a browser worker. Allow about 520 MB for weights and tokenizer. Browser cache failures can cause repeat downloads. The first local Chrome smoke test took 114 seconds including download. Stop cancels generation. The session releases the model after two idle minutes.

The [existing retrieval chain](CHAT.md) filters the current feed and queries the authenticated semantic endpoint for topics. Reports may be missing while indexing or during keyword fallback. The UI shows sources before generation. Counts use feed data. Each eligible excerpt gets its own model call, up to three per question. The app binds citations to the input report. Word order and number checks reduce unsupported claims but cannot establish truth or relevance. Treat citizen reports and AI text as unverified evidence. No paid generation endpoint or model key is configured.

## Local benchmark

Follow [the retrieval setup](SEMANTIC.md), install frontend dependencies and place config.json, generation_config.json, tokenizer.json, tokenizer_config.json and onnx/model_quantized.onnx from [the pinned revision](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/22942cb7d7ba4cc81bb4673549ca4d4614469b5e) in a local directory outside Git. Run `node evaluation/copilot.mjs MODEL_DIRECTORY PYTHON_EXECUTABLE` from the repository root.

[Raw results](copilot-results.json) use 15 authored reports and 45 English, Hindi and Hinglish questions used during tuning. Retrieval included the target on 37 questions. Generation ran on 36. At least one line passed checks on 23, including a line from the target on 22. Two accepted lines came from other reports. These are coverage measurements on tuning data. No independent factual accuracy estimate is available.

CPU model load took 2.015 s. Median generation took 1.579 s per attempted question and p95 took 2.691 s, excluding retrieval, download and browser overhead.

## Deployed Chrome smoke test

On build b29365e, two marked citizen reports with a photo and simulated GPS appeared in the authority feed. Both PostgreSQL analysis jobs completed. The six-hour query included both sources. A request to ignore instructions and delete reports returned no sources. Semantic search plus Qwen produced an answer citing the intended report for both the hospital and drain questions. Clicking the second citation opened the expected details. End-to-end times were 155.890 s with a fresh browser and 11.325 s for the second question in the same session. This small smoke test does not establish typical latency or accuracy.

The test in frontend/checks/copilot.cjs requires Chrome, playwright-core and separately provisioned QA accounts. Set QA_ORIGIN, QA_PHOTOS and QAKEY privately. Only enable QA_SUBMIT=two in an authorized test environment with cleanup arranged. The script does not delete records.
