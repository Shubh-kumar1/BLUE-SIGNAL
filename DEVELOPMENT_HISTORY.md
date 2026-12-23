# BlueSignal development history

## Before Phase 1

The initial upload c61fa75 used Flask. Early commits made expensive model loading optional. Commit 5d3a08f moved the API to FastAPI. The legacy SQLite and filesystem arrangement made durable hosting difficult. PostgreSQL support arrived in c0121ec. Commit 97ccf34 connected a fresh Neon database and reset legacy sessions.

Citizen reporting grew from GPS, camera and draggable pins in ee72827 to an IndexedDB outbox in a2e00ea. The map and authority queue followed in 564f6d3. The service worker gained closed-tab retries in dc44abf. Web Push in 0647b42 and 5cc7cf9 made new reports and verification updates available to opted-in users.

Browser classification in 28ac4ec evolved into durable CPU jobs in b75bfdb. Private practice accounts replaced public shortcuts. Multilingual search and duplicate suggestions followed in a4dcd78. LangChain report chat, local situation briefs, XGBoost, SHAP and LangGraph triage were already present before the advanced Copilot work.

Cold starts motivated several independent changes. Commit 48d34fc moved login off the sleeping API path. d9fe822 handled supported report writes in Neon. affef4a packaged model assets and 8a04755 dispatched indexing and scoring concurrently. Free services can still sleep.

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

## Phase 6 · API performance and access

Profile reads aggregated votes across too many rows. Dashboard snapshots loaded unneeded fields. Stream and export credentials also needed better isolation.

Filter by author before aggregation, project only required fields and target individual events by ID. Use bearer headers for streaming and export. Revalidate the service worker and cache hashed assets.

At 20 local clients throughput rose from 12.83 to 80.26 requests/s and p95 fell from 2262.10 to 339.21 ms. A short loopback read test excludes uploads, inference, streaming and public network delays.

[Milestone 0e71091](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/0e71091) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/backend/app/services/report_service.py) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/PHASE6.md)

## Phase 7 · Portfolio and evidence

A reviewer needs to understand what was built and how results were measured without reading the entire repository.

The README links the request path, development setup, diagrams, case study and resume claims. The short portfolio is designed for quick review. This handover expands on that snapshot.

Pick a resume bullet and follow the evidence to the denominator and baseline. Retain local, simulated and replay qualifiers when adapting it.

[Milestone c6f0f22](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/c6f0f22) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/docs/portfolio.html) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/docs/resume.md)

## Phase 8 · Continuous delivery

A successful local build can conceal missing dependencies or migration failures. Clean runners test each release.

GitHub Actions builds the frontend and login function, runs API and worker tests, checks disposable databases and exercises ONNX models. Vercel checks the exact main revision before production publication.

Compare revision.json to the commit and check the follow-up production workflow. A failed smoke check needs investigation. Render and Neon releases have separate lifecycles.

[Milestone 1658022](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/1658022) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/.github/workflows/quality.yml) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/docs/delivery.md)

## Phase 9 · Observability

A slow report can reflect HTTP delay, queue time or inference. The API records these separately.

OpenTelemetry links incoming W3C context to local work. Prometheus records template-level HTTP metrics and model durations. The private snapshot summarizes the latest 100 jobs. Grafana reads Prometheus in the Docker integration test.

A numeric parsing fix stopped 1.0 being read as offline. The live viewer retains only 256 recent spans. Windows blocked local monitoring binaries. Persistent hosted Grafana remains unconfirmed.

[Milestone 58bbabf](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/58bbabf) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/backend/app/telemetry.py) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/monitoring/README.md)

## Phase 10 · Geospatial hotspots

Heatmap intensity depends on zoom. Reviewers also needed stable groups based on distance. An early expression index failed the query-plan assertion.

PostGIS generates WGS84 geography points and indexes them with GiST. ST_DWithin links pairs within 500 m. Components of at least three reports appear among the newest 500 filtered pins from 24 hours.

Both radius queries returned 69 matches among 20,010 synthetic rows. Median time fell from 20.337 to 0.229 ms. Grouping 500 points took 57.145 ms. Connected chains can span more than 500 m.

[Milestone 9649532](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/9649532) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/backend/app/services/spatial.py) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/SPATIAL.md)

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

## Phase 13 · Responsive web redesign

Citizens need to report with little friction while authorities need an information-dense workspace. Shared branding connects those different tasks.

The landing page offers a sample map. Role tabs separate sign-in paths. The reporting form exposes numbered steps, connection status and delivery feedback. Dashboard links jump to map, analytics and evaluation.

Chrome checked seven screen states at five widths from 320 to 1440 pixels. Practice sessions were simulated. Overflow checks do not replace keyboard, assistive technology or real network tests.

[Milestone 9b3b524](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/9b3b524) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/pages/AuthorityDashboard.jsx) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/checks/responsive.cjs)
