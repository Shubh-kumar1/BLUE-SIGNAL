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
