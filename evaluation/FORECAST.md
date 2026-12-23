# Three-day discharge forecast

Open Authority → Flood map → River risk and select a site. Experimental research uses the [same historical sources and attribution](RISK.md), Open-Meteo precipitation and GloFAS modeled discharge under CC BY 4.0. All inference runs in the browser using existing data requests. No citizen data enters the model.

Three direct XGBoost regressors estimate change from yesterday's modeled discharge to each of the next three UTC dates after today. Each uses seven completed days of rainfall and flow, lagged differences, the calendar month and a site-specific threshold. A separate classifier and its SHAP explanation remain available for tomorrow. Its classification may disagree with the continuous estimate.

Train on 2000–17 target dates. Use 2018–20 to select the model or persistence per site and to estimate the 90th percentile absolute error for the displayed ranges. Test on 2021–24. All nine site-horizon combinations selected XGBoost. Negative flow estimates and lower bounds are clipped to zero.

| Target | Persistence MAE | Model MAE | Reduction |
| --- | ---: | ---: | ---: |
| Tomorrow | 2.368% | 1.553% | 34.4% |
| Day 2 | 3.344% | 2.362% | 29.4% |
| Day 3 | 4.198% | 3.103% | 26.1% |

MAE is absolute discharge error divided by the site's 2000–17 high-flow threshold, averaged across 4,383 site-days per horizon. See [per-site errors in m³/s and interval coverage](forecast-results.json). Persistence carries forward yesterday's flow. Consecutive days are correlated. Historical revisions and operational input delays can change results. These data do not measure street inundation, observed floods or safety. Ranges are empirical and can miss extremes.

Use the cached datasets and Python environment described in RISK.md. Run `python evaluation/forecast.py SCRATCH`, then `node evaluation/forecast-parity.mjs SCRATCH/forecast-parity.json`. The parity test compares 432 sampled predictions against Python within 0.000001 of the local threshold.
