# Phase 4 · Incident investigation

Open the authority report list and select a report. The first suggested check is shown in the queue. The investigation panel explains the actions, provides report references and shows which checks ran. Select another report number to inspect the cited record. That navigation resets filters. Practice citizen submissions and generated practice examples are kept separate for comparisons.

## Execution

The existing server graph still saves model scores, duplicate IDs and priority. The new dashboard runs a separate LangGraph StateGraph locally on the authorized snapshot. It prioritizes the selected report and refreshes changed investigations as evidence arrives. Results are in memory and reconstructed on reopening. No tracing service, external LLM or additional API key is used. It consumes the existing dashboard weather context when available.

1. Screen for possible distress and high urgency. Keyword hits can include negations or older events.
2. Check GPS and time. Route through the model evidence tool when inputs exist. Preserve disagreements and cite the weather window when available.
3. Compare saved duplicate suggestions and nearby pins. Consider at most three other reports within 500 metres and two hours, prioritizing verified reports then distance. Unknown or inaccessible source IDs are omitted. Do not infer independent corroboration from proximity.
4. Return sourced review suggestions. Only the authority can verify reports. The graph cannot dispatch responders, contact users, merge incidents or approve reports.

The planner uses deterministic conditions and a fixed action vocabulary. It does not interpret incident text as instructions. The source of a check is the original report, its AI review, an earlier similarity result, reported pins and timestamps or Open-Meteo context. The suggestions require human judgment and can miss distress cues or relevant reports outside the snapshot.

## Local benchmark

Run `node evaluation/investigation.mjs` from the repository root. From frontend run `npm test`, `node checks/evidence.cjs` with playwright-core and Chrome, and `npm run build`.

[Recorded output](investigation-results.json) covers ten synthetic scenarios repeated at ten latitudes. Assertions compare exact action order and source IDs, including exclusions of distant and stale reports. All 100 runs passed with 270 reference occurrences. The graph placed distress review first in 30 of 30 cases, surfaced 40 model disagreements, included 20 weather checks and linked 20 duplicate checks. These are regression results, not field accuracy estimates.

Local Node timing per four-report fixture includes index construction, input preparation and graph execution. Median 2.24 ms, p95 4.77 ms, first invocation 20.85 ms. Excludes module import, model inference, network and rendering. The integration check runs the browser graph with model fixtures, follows a source and checks changed recommendations with weather success and failure.

## Live website check · a296e40

Two disposable PostgreSQL accounts were provisioned directly and signed in normally through the deployed website in separate Chrome sessions. The citizen submitted two marked simulation reports using the production form, two different cached flood photographs and browser-simulated GPS 44 metres apart. The authority tab stayed open. The test did not exercise registration or use a physical GPS receiver.

| Observation | First report | Second report |
| --- | --- | --- |
| Submit click to visible dashboard row | 3.380 s | 4.332 s |
| Transport at arrival | Polling | Polling |
| Stored photo bytes | 56,187 | 29,507 |
| Text top match, rounded | 100% | 99% |
| Photo top match, rounded | 85% | 95% |
| Saved triage | Soon | First |

Both AI jobs completed in one attempt, both embeddings were present and each report identified the other as a possible duplicate. Similarity was 95%. The second report described a simulated distress scenario and immediate human review was the first recommendation. Both recommended comparing the scene and description, checking local conditions and comparing duplicates. The displayed modeled precipitation of 0 mm did not suppress either report. Model scores are relative matches.

The live check decoded both photos, checked pin coordinates, followed the original report, AI review, weather and duplicate evidence links and opened the other incident in both directions. The similarity reference now focuses the duplicate panel. A separate read-only replay waited for asynchronous weather and checked the cited total against the panel. The reports were never marked verified. Cleanup confirmed no associated QA accounts, posts, reports, photos, vectors or jobs remained.

Run frontend/checks/live-investigation.cjs only with approved temporary accounts and a cleanup plan. Set QA_PREFIX, QA_AUTHORITY and QA_CITIZEN privately. QA_PHOTOS points at the cached flood100 directory. Only QA_SUBMIT=two posts the fixtures. Leave it unset to inspect existing fixtures. The test assumes the two photos and simulation text used here and does not perform cleanup.
