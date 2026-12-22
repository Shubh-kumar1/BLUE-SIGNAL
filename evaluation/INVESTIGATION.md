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
