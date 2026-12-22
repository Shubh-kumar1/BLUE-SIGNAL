# Authority Copilot

The [held-out evaluation](HELDOUT.md) measured 38/50 passes on new questions after freezing the same release that scored 50/50 on tuning data.

See the [50-question multilingual regression](COPILOT50.md) for answer quality, raw generation errors, citation checks and local timings.

## Server generation on Vercel Hobby

On the deployed authority dashboard, expand Ask BlueSignal and enable Add an AI summary. The standard server path sends the question and one eligible excerpt to the same BlueSignal origin with the current authority session. It does not send separate photo, account profile or GPS fields to the model. Free text itself can contain personal information. Use on-device generation only to keep the model prompt local. Semantic search can still send the query to BlueSignal.

SmolLM2 135M Instruct runs fresh greedy decoding in ONNX Runtime with a KV cache for the current request only. The model and tokenizer are pinned and checksum-verified during deployment. The server checks the Ed25519 session, rejects busy requests and checks generated words against the selected source. The client repeats those checks and binds the citation. A failed check can trigger a single generation retry. Short conservative answers often repeat the source verbatim. The model does not independently verify flood conditions. Counts remain deterministic. Quota exhaustion or errors leave the cited report answer available. No metered LLM API, billing upgrade or paid fallback is configured.

### 30-minute idle check on release bd413a1

On 21 December 2026 the test left Copilot alone from 19:13:38 UTC until 19:43:38.028 UTC. Two disposable regular accounts used the production citizen and authority portals in isolated Chrome contexts. The citizen submitted two labeled test reports with an example photo and simulated GPS. Both appeared live and both PostgreSQL analysis jobs finished. The browser made no preliminary requests to the inference endpoint. The first model response confirmed a fresh model instance. This does not establish the absence of unrelated traffic across the entire deployment.

| Question | Source | Model state | Tokens | Server generation | Submit to rendered AI answer |
|---|---|---|---:|---:|---:|
| Hospital rooms are flooded | #34 | First generation | 10 | 1795 ms | 2724 ms |
| Clogged drains at the bazaar | #35 | Loaded | 12 | 1246 ms | 1330 ms |

The browser timer started immediately before pressing Enter and stopped when the generated answer became visible. It excludes login, feed loading, citizen submission and the subsequent click on the source. The test checked the returned model text against the displayed answer, then opened the citation and compared the report ID, description and coordinates to the submitted data. Both passed. The two temporary accounts and related records were removed and a follow-up query found no remaining test data. The source IDs above are historical.

This was one cold run and one follow-up. Both met the three-second target. It is not a fleet-wide performance estimate. No runtime changes were needed.

For an explicitly authorized repeat, use [the browser check](../frontend/checks/idle-copilot.cjs) with playwright-core and Chrome. Supply QA_ORIGIN, QA_IDLE_START (UTC), QA_PHOTOS, QA_PREFIX and QAKEY privately. Provision separate citizen and authority test users and arrange cleanup beforehand. QA_SUBMIT=two enables writes. Without that setting the check expects existing fixtures. The script waits until the specified start plus 30 minutes and does not remove database records.

### Measurements on release 6e5f9d1

The production website returned six cited model answers using the existing private authority practice session and synthetic location reports. The app measured submission through the checked model response, rounded to 0.1 s. The first request followed package and authorization checks that did not load the model but could warm the HTTP runtime.

| Location | Source | Generated answer time |
|---|---|---:|
| Sion | #33 | 2.4 s |
| Kurla West | #34 | 1.5 s |
| Chembur | #27 | 1.4 s |
| Dadar | #35 | 1.1 s |
| Mahim | #29 | 1.1 s |
| Bandra East | #26 | 1.0 s |

This is a smoke test on a loaded dashboard, not a latency guarantee. The prior 27.642 s result included a browser download and used another fixture. Ambiguous searches may add up to 1.6 s before inference. Slow networks, cold infrastructure and retries can take longer.

[Five independent Node processes](server-llm-results.json) measured 1089–1326 ms for first generation, median 1145 ms, including loading weights from local disk. Run `node evaluation/server-llm.mjs MODEL_DIRECTORY` from the repo root with model.onnx and tokenizer.json matching the hashes in frontend/fetch-copilot.mjs. The benchmark excludes network and server scheduling. Production uses the existing Vercel build to stage those files outside the public assets.

## Earlier browser-only response

Open **Ask BlueSignal** and submit a question. The current feed supplies a cited report answer with counts, locations and source text. Clear local matches skip model downloads and network calls. Ambiguous topics use the LangChain vector lookup with a 1.6 s budget and fall back to available matches. Source text reflects citizen claims. Review verification status before acting.

**Add an AI summary in the background** runs SmolLM2 separately. New questions cancel pending work. The initial answer uses extraction and counts, while only the optional summary uses the generative model.

### Speed checks

* [Chrome measurements](fast-browser.json) cover two synthetic photo-report descriptions in six fresh contexts with the dashboard component already loaded. Submission to first cited answer took 35–52 ms for the hospital question and 14–33 ms for the drain question. With AI enabled in the sixth run, the complete cited answer took 47 ms and the additional first generation took 27.642 s from submission. The second generation took 3.383 s. All twelve answers linked to the intended evidence. The test exercised the isolated production-built React component, excluding login, initial feed loading and deployment network latency.
* [Multilingual results](fast-answer-results.json) cover the same 45 tuning queries. The correct first source appeared in 44 cases both with locally precomputed vector results and with lookup deliberately stalled. One safety request was refused. Only two questions needed vector lookup. Worst stalled query time was 1.612 s rounded up, including the timeout. This measures the answer function on a small feed, without browser rendering. It is not an independent estimate of production accuracy.
* The previous 38.628 s measurement below was a live first **generation**. Previous previews appeared in milliseconds. The new first answer includes the report summary and citations, with AI generation outside the blocking path. These different measurements do not establish a sub-three-second cold LLM.

Run `node evaluation/fast-answer.mjs PYTHON_EXECUTABLE` with the retrieval environment below. From frontend, run `node checks/fast-chat.cjs` with Chrome, playwright-core on NODE_PATH and TEMP/TMP pointing to a dedicated local scratch directory. The final run downloads the public model and writes fast-browser.json in TEMP.

## Phase 2 archive

Open **Ask BlueSignal** on the authority dashboard. Expand **Copilot evaluation** to compare the benchmark with the previous release. The current session shows search time, generated answers and helpfulness votes for up to five turns. These are local to that chat. No questions or votes are sent to an analytics service.

Enable **Generate answers with SmolLM2** for optional on-device inference. Allow about 140 MB on first use or when browser caching fails. Search previews can appear before the download. A new question cancels outstanding generation. The session releases the worker after two idle minutes.

### Phase 2 comparison

| Metric | Phase 1 | Phase 2 |
|---|---:|---:|
| Model weights in bytes | 512,096,557 | 137,147,981 |
| Intended first citation | 35/45 | 44/45 |
| English / Hindi / Hinglish first hits out of 15 | 13 / 15 / 7 | 14 / 15 / 15 |
| Citation precision | 90.2% | 100% |
| Citation recall | 82.2% | 97.8% |
| Micro F1 | 86.0% | 98.9% |
| Queries with an accepted generation | 23/45 | 35/45 |
| CPU generation median / p95 | 1579 / 2691 ms | 585 / 1095 ms |
| First live answer including download | 155.890 s | 38.628 s |
| Next live answer | 11.325 s | 7.767 s |

[Phase 2 outputs](phase2-results.json) use the same tuning set as [Phase 1](copilot-results.json). Each query has one intended report. Precision counts correct citations over all returned citations. Recall counts these hits over all queries. One evacuation request was refused. The multilingual vocabulary was tuned on this set. Independent validation is still needed, particularly for ambiguous reports and larger feeds. Text checks do not measure factual accuracy.

The browser ranks incident terms alongside vector scores and shows local evidence while waiting up to four seconds for semantic search. Local matches can be incomplete. On a failed text check, the model retries once with a generic question. Generation timings cover attempted questions including retries, excluding search, download and model load.

On deployed build 418649d a fresh Chrome session received both photo reports with simulated GPS, checked the six-hour count and refusal, generated two correctly linked answers, recorded a helpful vote and opened the cited report. Evidence appeared in 19 and 23 ms after submission. Both queries used local concepts after semantic search was unavailable within the deadline. Phase 1 used semantic search. These are two end-to-end observations with different network conditions and search paths. The live test does not measure production vector accuracy. Temporary accounts, reports, photos, jobs and vectors were removed and absence verified.

To reproduce, use the retrieval environment below and download the same five filenames from [SmolLM2 135M Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/tree/12fd25f77366fa6b3b4b768ec3050bf629380bac) to an external cache. Run `node evaluation/copilot.mjs MODEL_DIRECTORY PYTHON_EXECUTABLE` and `node evaluation/compare-copilot.mjs` to regenerate the UI metrics. Use revision 98918c9 for the historical Qwen run.

## Phase 1 archive

Open Ask BlueSignal on the authority dashboard. Enable Generate answers with Qwen 2.5 to run the pinned 0.5B Instruct q8 model locally in a browser worker. Allow about 520 MB for weights and tokenizer. Browser cache failures can cause repeat downloads. The first local Chrome smoke test took 114 seconds including download. Stop cancels generation. The session releases the model after two idle minutes.

The [existing retrieval chain](CHAT.md) filters the current feed and queries the authenticated semantic endpoint for topics. Reports may be missing while indexing or during keyword fallback. The UI shows sources before generation. Counts use feed data. Each eligible excerpt gets its own model call, up to three per question. The app binds citations to the input report. Word order and number checks reduce unsupported claims but cannot establish truth or relevance. Treat citizen reports and AI text as unverified evidence. No paid generation endpoint or model key is configured.

## Local benchmark

Follow [the retrieval setup](SEMANTIC.md), install frontend dependencies and place config.json, generation_config.json, tokenizer.json, tokenizer_config.json and onnx/model_quantized.onnx from [the pinned revision](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/22942cb7d7ba4cc81bb4673549ca4d4614469b5e) in a local directory outside Git. Run `node evaluation/copilot.mjs MODEL_DIRECTORY PYTHON_EXECUTABLE` from the repository root.

[Raw results](copilot-results.json) use 15 authored reports and 45 English, Hindi and Hinglish questions used during tuning. Retrieval included the target on 37 questions. Generation ran on 36. At least one line passed checks on 23, including a line from the target on 22. Two accepted lines came from other reports. These are coverage measurements on tuning data. No independent factual accuracy estimate is available.

CPU model load took 2.015 s. Median generation took 1.579 s per attempted question and p95 took 2.691 s, excluding retrieval, download and browser overhead.

## Deployed Chrome smoke test

On build b29365e, two marked citizen reports with a photo and simulated GPS appeared in the authority feed. Both PostgreSQL analysis jobs completed. The six-hour query included both sources. A request to ignore instructions and delete reports returned no sources. Semantic search plus Qwen produced an answer citing the intended report for both the hospital and drain questions. Clicking the second citation opened the expected details. End-to-end times were 155.890 s with a fresh browser and 11.325 s for the second question in the same session. This small smoke test does not establish typical latency or accuracy.

The test in frontend/checks/copilot.cjs requires Chrome, playwright-core and separately provisioned QA accounts. Set QA_ORIGIN, QA_PHOTOS and QAKEY privately. Only enable QA_SUBMIT=two in an authorized test environment with cleanup arranged. The script does not delete records.

[Multilingual Copilot benchmarks](COPILOT-MULTILINGUAL.md)
