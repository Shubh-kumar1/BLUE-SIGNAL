# Benchmark evidence

| Task | Measurement | Scope |
|---|---|---|
| [SEMANTIC](evaluation/SEMANTIC.md) | 36/45 first hits vs 10/45 | 15 reports and 45 authored queries |
| [COPILOT-MULTILINGUAL](evaluation/COPILOT-MULTILINGUAL.md) | 48/50 first attempt vs 50/50 replay | V4 synthetic questions |
| [RECALL](evaluation/RECALL.md) | 40% to 96% recall at 92.31% final precision | 100 validation pairs |
| [INVESTIGATION](evaluation/INVESTIGATION.md) | 100/100 order and source checks | 10 scenarios across 10 latitudes |
| [PHASE6](evaluation/PHASE6.md) | 6.26x throughput, 85% lower p95 | 20 local clients |
| [SPATIAL](evaluation/SPATIAL.md) | 20.337 to 0.229 ms | Median radius query on 20,010 synthetic rows |
| [PHASE11](evaluation/PHASE11.md) | 6/10 to 10/10 unsupported answers rejected | Crafted development fixtures |
| [FORECAST](evaluation/FORECAST.md) | 34.4% lower normalized MAE | Tomorrow vs persistence, 4383 site-days |

[Model monitoring](evaluation/model-health-results.json) detected 497/500 simulated drops and alerted on 2/500 stable trials. Never combine these unrelated measures into one accuracy score.
