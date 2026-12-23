# Phase 12 · Three-day river forecasts

The original classifier only addressed tomorrow. Authorities needed a timeline and an indication of historical error.

Three XGBoost regressors use seven completed UTC days of precipitation and modeled flow. Train through 2017, select against persistence and estimate error bands in 2018–20, then evaluate 2021–24. SHAP explains the separate threshold classifier.

Across 4,383 site-days per horizon, normalized mean absolute error fell by 34.4%, 29.4% and 26.1% respectively. Historical estimates cover Varanasi, Patna and Kalyan. They cannot establish road safety or inundation.

[Milestone b3dd005](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/b3dd005) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/frontend/src/utils/outlook.js) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/FORECAST.md)

[Return to knowledge base](../KNOWLEDGE.md)
