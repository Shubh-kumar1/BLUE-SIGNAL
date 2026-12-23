# BlueSignal AI systems

## Phase 1 · Cited Copilot

A busy reviewer needed a short answer with a way back to the original incident. The first generative version ran Qwen on the device, building on earlier LangChain report search.

Filter the authorized feed by place, time, urgency or explicit ID. Preserve IDs outside model output so a reviewer can reopen the cited item. Counts and refusals follow separate deterministic paths.

Ask for a report by ID, follow the citation and compare the exact wording. Browser downloads made first use slow. Phase 2 replaced this default.

[Milestone b29365e](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/b29365e) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/reportChat.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/COPILOT.md)

## Phase 2 · Faster multilingual answers

A slow first model download delayed even simple lookups. The UI can answer from a filtered snapshot before a generative summary arrives.

SmolLM2 135M runs on native Node CPU with packaged weights. The browser can also generate locally. Ambiguous queries have a bounded semantic wait. Hindi and Hinglish aliases help match English evidence.

The first V4 run passed 48/50. A Hindi shed question and a Chennai count failed. The corrected replay passed 50/50. Only the former measures the first attempt.

[Milestone 418649d](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/418649d) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/api/copilot.mjs) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/COPILOT-MULTILINGUAL.md)

## Phase 3 · Multimodal review

Requiring the photo and description to agree missed visible floods with vague titles. Reviewers needed to see conflicting signals.

Keep agreement flags. Also flag a flood photo at a relative CLIP score of at least 0.72 when a text label exists. The pin and time-aligned regional rain add context. The interface preserves disagreement.

On 100 separate balanced validation pairs, true positives rose from 20 to 48 and false positives from two to four. Inspect missed floods alongside false alarms. Public titles only approximate citizen descriptions.

[Milestone 604f5b8](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/604f5b8) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/multimodal.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/RECALL.md)

## Phase 4 · Incident investigation

A queue score cannot explain what a reviewer should check. The authority browser runs a second LangGraph graph on visible evidence.

Prioritize distress wording, then surface conflicts, missing evidence, weather and related incidents. Consider up to three nearby reports within 500 m and two hours. Rebuild suggestions when the snapshot changes.

The test repeats ten scenarios at ten latitudes. All 100 runs passed with 270 reference occurrences. Follow a reference to confirm it belongs to the incident. Proximity alone cannot prove independent corroboration.

[Milestone 9f1a31f](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/9f1a31f) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/pages/AuthorityDashboard.jsx) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/INVESTIGATION.md)

## Phase 5 · Model quality monitoring

Incident verification and model correctness answer different questions. Separate versioned text and image review labels let reviewers evaluate each model independently.

Compare rolling batches of 100 reviews. Flag accuracy below 80% or a decline of at least ten percentage points. Inspect prediction distribution shifts separately because incoming report types may change.

The monitor detected 497 of 500 simulated declines from 94% to 74% accuracy. Two of 500 stable trials triggered accuracy alerts. These are simulated in-dashboard alerts.

[Milestone 7e27a5d](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/7e27a5d) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/modelHealth.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/model-health-results.json)

## Phase 11 · Retrieval and guardrails

A near match could outrank an exact place. Untrusted text could also introduce instructions or distort a generated claim.

Rerank eligible rows using multilingual concepts, BM25, vector similarity and exact phrases. Normalize directives in questions and evidence. Check ordered terms, quantities and selected relations before accepting prose.

All 12 crafted place tests ranked correctly. The screen rejected 10/10 unsupported variants versus 6/10 before. The 12 instruction probes are development fixtures. New attacks and subtle contradictions remain possible.

[Milestone 3867e6d](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/3867e6d) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/hybrid.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/PHASE11.md)

## Phase 12 · Three-day river forecasts

The original classifier only addressed tomorrow. Authorities needed a timeline and an indication of historical error.

Three XGBoost regressors use seven completed UTC days of precipitation and modeled flow. Train through 2017, select against persistence and estimate error bands in 2018–20, then evaluate 2021–24. SHAP explains the separate threshold classifier.

Across 4,383 site-days per horizon, normalized mean absolute error fell by 34.4%, 29.4% and 26.1% respectively. Historical estimates cover Varanasi, Patna and Kalyan. They cannot establish road safety or inundation.

[Milestone b3dd005](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/b3dd005) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/outlook.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/FORECAST.md)

See [semantic search](evaluation/SEMANTIC.md), [situation briefs](evaluation/BRIEF.md), [triage](evaluation/WORKFLOW.md), [worker contract](inference/README.md) and [SHAP](evaluation/SHAP.md).
