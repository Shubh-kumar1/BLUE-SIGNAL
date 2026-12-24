# Phase 20 | Feedback-driven active learning

Open **Authority dashboard → AI evaluation → Active learning**. Select a queued report, inspect its evidence, and use the authority assessment under AI review. The Phase 19 API persists the decision in PostgreSQL. The queue and trial refresh in the dashboard as the feed changes. The practice dashboard can display a fixed offline comparison without writing labels.

## Review selection

Text and photo are evaluated separately. A review must match the current report, model version, prediction and analysis timestamp. One current review counts per report and modality. Stale or invalid labels are excluded. The dashboard scores remaining examples using 55% normalized uncertainty, 30% smoothed historical binary error frequency for the same predicted class and score band, and 15% cross-modal disagreement. These are ranking weights, not calibrated probabilities. Four slots prioritize the score and one explores an older incident. The same report cannot occupy two slots. Emergency triage, alerts and verification are unchanged.

## Candidate training

The browser fits a one-split binary flood classifier on the current authority feed. For each modality the original winning flood label must also exceed or equal a learned score cutoff. The cutoff grid ranges from 0.05 to 0.95 in steps of 0.05, plus the unchanged model. Prefer the lowest cutoff giving the best training accuracy with at most a five-point training recall drop. This can reduce false alarms but cannot recover an existing missed flood.

After 100 eligible reviews, the earlier roughly 80% train the cutoff. Later reviews test it. Timestamp ties stay together. Both windows must have at least five examples of each binary class. A trial needs higher held-out accuracy, no extra missed floods and no F1 loss to qualify for human evaluation. No candidate is automatically promoted. Neither neural network weights nor production predictions are overwritten. Calculations use the current feed in memory, without a new hosted worker. Selection bias, related incidents and repeatedly examining a moving holdout limit the conclusions. Obtain independent prospective validation before changing production behavior.

## Offline benchmark

Run `node evaluation/phase20.mjs` from the repository root. CI replays and compares the saved [results](phase20-results.json). The [development predictions](predictions.json) and [separate validation set](../ci/validation.json) each have 100 labeled images from the [earlier photo evaluation](RECALL.md). These are reused research data, not new live feedback. Image labels stand in for authority decisions. Text evidence is used only for the queue disagreement signal.

| Validation metric | Existing CLIP flood label | Candidate cutoff 0.65 |
| --- | ---: | ---: |
| Accuracy | 88% | 89% |
| Precision | 80.65% | 91.49% |
| Recall | 100% | 86% |
| F1 | 89.29% | 88.66% |
| False alarms | 12 | 4 |
| Missed floods | 0 | 7 |

The pipeline rejected the candidate because recall and F1 fell. The live baseline remains unchanged.

In a separate review-budget simulation, the queue began with development feedback. Four rounds of five reviews revealed the validation labels only after selecting each batch. It surfaced 9 of 12 errors, compared with 7 in the first 20 records and a random-sampling expectation of 2.4. Dataset order substitutes for age. This is a single replay. It measures review yield, not a gain in model accuracy.

A local Chrome exercise with FastAPI and disposable PostgreSQL tested 101 synthetic authority decisions, the chronological split, review navigation, persistence on reload and unchanged verification. Production did not have Phase 19 feedback at the start of this evaluation.
