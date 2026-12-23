# Phase 5 · Model quality monitoring

Incident verification and model correctness answer different questions. Separate versioned text and image review labels let reviewers evaluate each model independently.

Compare rolling batches of 100 reviews. Flag accuracy below 80% or a decline of at least ten percentage points. Inspect prediction distribution shifts separately because incoming report types may change.

The monitor detected 497 of 500 simulated declines from 94% to 74% accuracy. Two of 500 stable trials triggered accuracy alerts. These are simulated in-dashboard alerts.

[Milestone 7e27a5d](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/7e27a5d) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/modelHealth.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/model-health-results.json)

[Return to knowledge base](../KNOWLEDGE.md)
