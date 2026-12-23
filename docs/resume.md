# BlueSignal | Resume bullets

Choose two or three that match the role. Keep the local, validation and simulation qualifiers when shortening them.

- Increased authenticated read throughput 6.26× and reduced p95 latency 85% in a [20-client local PostgreSQL test](../evaluation/PHASE6.md) by filtering profiles before vote aggregation and selecting only required dashboard fields.
- Raised flood recall from 40% to 96% at 92.31% precision on [100 validation photo–title pairs](../evaluation/RECALL.md) by adding a CLIP score threshold to the joint CLIP and DistilBERT review rule.
- Passed 48 of 50 first-attempt [English, Hindi and Hinglish Copilot checks](../evaluation/COPILOT-MULTILINGUAL.md) on synthetic reports by combining multilingual retrieval, source checks and evidence-constrained generation.
- Detected 497 of 500 [simulated 20-percentage-point accuracy drops](../evaluation/model-health-results.json) with two false alerts in 500 stable trials by comparing rolling review windows for each model version.
