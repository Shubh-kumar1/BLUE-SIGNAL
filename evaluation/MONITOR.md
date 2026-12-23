# Authority AI evaluation

Run node evaluation/monitor.mjs from the repository root. This re-scores existing predictions and runs 3,000 seeded simulations without external services. No retraining is involved. Run npm test and npm run build in frontend. For the deployed Chrome check use node checks/evaluation.cjs with the practice environment described in CHAT.md.

## Evidence and limits

The table calculates precision as TP/(TP+FP), recall as TP/(TP+FN) and F1 as 2TP/(2TP+FP+FN). Expand a model to see its counts. No combined leaderboard is appropriate across these different targets.

- [Text](MULTILINGUAL.md) uses 1,199 held-out photo titles compared to image labels, a proxy for citizen text. The classifier missed 207 positives.
- [CLIP](README.md) uses a balanced set of 100 photos.
- [Duplicates](SEMANTIC.md) uses 180 constructed pairs used for threshold selection.
- [River risk](RISK.md) uses archived confusion counts for 4,383 held-out site-days against high modeled discharge. Refresh risk-results.json by rerunning risk.py when changing the model.
- Search has ranked retrieval hits. The table does not assign classification scores to generated prose or SHAP explanations.

## Prediction drift

The authority feed supplies stored text and photo results. Only valid scores, labels, timestamps and current versions are eligible. Sort by analysis timestamp, newest first. Compare the last 100 with the preceding 100. Show up to five adjacent comparisons. No new personal data, external monitoring calls or scheduled jobs. History is reconstructed on open and refreshed with feed changes. No monitoring alerts are delivered when closed. Practice examples stay in memory.

Flag total variation distance (half the sum of absolute class proportion changes) of at least 0.20 or absolute mean winning score change of at least 0.10. These heuristic thresholds are for investigation. The model score is not calibrated. Changes in input mix, weather, season or human behavior can create drift. Verification is not an independent truth label. Measuring live accuracy degradation requires a representative adjudicated evaluation set.

Each model gets 500 stable trials, 500 trials with the first class rising from 40% to 80%, and 500 with a +0.18 score shift. Other classes share remaining probability uniformly. Stable scores are uniform from 0.55 to 0.79. Both large shifts triggered in all 2,000 simulations. Stable windows triggered 4/500 text and 7/500 photo reviews. These synthetic rates do not predict field performance or detection of small shifts. See [results](monitor-results.json).

[Multimodal flood flag validation and original agreement baseline](RECALL.md)

## Phase 5 · Reviewed performance and dashboard alerts

On a scored report, open AI review and choose an authority label for the description and/or photo based on the original evidence. Leave uncertain cases blank. Saving does not verify the report, dispatch responders or retrain the models. The authority-only API saves the latest judgment, reviewer, revision and matching prediction metadata in the existing PostgreSQL report JSON. Concurrent corrections with a stale revision return HTTP 409. Reviewers can see the prediction, so these labels are susceptible to anchoring and selection bias.

Open AI evaluation → Reviewed accuracy. Each current DistilBERT or CLIP model version has its own series. Exact accuracy measures all classes, while precision, recall and F1 use the flood class versus the rest. Undefined ratios appear as a dash. The first 99 judgments give a preliminary estimate. Up to six non-overlapping windows of 100 reviewed predictions are ordered by prediction timestamp. Stale label snapshots, old models and duplicate report IDs are excluded from accuracy. Select a disagreement to inspect the report. The practice drift example uses separate synthetic judgments.

The authority dashboard shows an in-app alert while the latest complete window falls below 80% accuracy or loses at least 10 percentage points against the prior window. Drift alerts are computed separately on scored reports, including unreviewed cases. Model alerts update with the open dashboard and clear when the current conditions resolve. There is no closed-browser alert delivery. Inspect labeling coverage, changes in event mix and recent disagreements before acting. A flagged shift does not establish failure.

### Reproduction

Run node evaluation/model-health.mjs from the project root. The [seeded results](model-health-results.json) use 500 independent simulations per scenario, each with two 100-case windows, 94% baseline correctness, 50% predicted flood share and fixed winning score. In shifted windows correctness drops to 74% and/or predicted flood share rises to 88%. The harness assigns synthetic binary outcomes to the text model. These are monitor sensitivity checks and do not estimate live AI accuracy.

| Scenario | Accuracy alerts | Drift alerts |
| --- | ---: | ---: |
| Stable | 2/500 | 2/500 |
| Accuracy loss only | 497/500 | 5/500 |
| Distribution shift only | 0/500 | 500/500 |
| Both changes | 492/500 | 500/500 |

Local computation per 200 predictions took 0.121 ms median and 0.278 ms p95, excluding network and rendering. Overlapping dashboard refreshes are correlated and can produce repeated warnings. Thresholds are operational defaults. Validate them on representative field labels before relying on them.

From frontend run npm test, node checks/evidence.cjs and npm run build. The browser check uses a mocked review save and exercises fixture isolation. From backend run python -m unittest discover -s tests -p test_api.py for the isolated API suite.
