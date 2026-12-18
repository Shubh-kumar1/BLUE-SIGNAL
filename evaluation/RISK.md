# Experimental river outlook

For noncommercial research only. [Open-Meteo weather](https://open-meteo.com/en/docs/historical-weather-api) and [GloFAS via Open-Meteo](https://open-meteo.com/en/docs/flood-api), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Only the three fixed site coordinates are requested from the keyless endpoints. No citizen data or paid fallback. The browser caches the result for up to an hour within a UTC day.

Predict whether tomorrow's modeled daily river discharge reaches the site's 98th percentile estimated from 2000–17. Features are the last completed UTC day's discharge relative to threshold, two-day relative change, precipitation totals over 1, 3 and 7 days, and the site threshold. The threshold is a statistical proxy. This does not estimate observed flood probability, water depth, road safety or inundation. Regional model cells can miss local rivers. The Guwahati candidate was dropped because median modeled flow was only 0.75 m³/s, raising a grid alignment concern.

XGBoost trained on 19,701 site-days, tuned the score cutoff on 2018–20 F1, then evaluated 2021–24. See risk-results.json for site scores. Pooled F1 82.13% vs 79.09% for carrying forward yesterday's threshold status. False alarms 12 vs 23, misses 25 vs 23. Consecutive days are correlated. This retrospective proxy benchmark uses historical weather and seamless modeled discharge, not archived as-issued forecasts. Operational inputs can differ. Site selection was exploratory and metrics do not generalize to other locations.

## Reproduce

Use Python with numpy 2.5.5, scipy 1.18.1 and xgboost 3.4.1. Save responses in a scratch directory as risk-flood.json and risk-archive.json. Historical products may be revised.

- [Discharge](https://flood-api.open-meteo.com/v1/flood?daily=river_discharge&latitude=25.31,25.63,26.19,19.26&longitude=83.02,85.14,91.74,73.13&start_date=2000-01-01&end_date=2024-12-31)
- [Precipitation](https://archive-api.open-meteo.com/v1/archive?daily=precipitation_sum&latitude=25.31,25.63,26.19,19.26&longitude=83.02,85.14,91.74,73.13&start_date=2000-01-01&end_date=2024-12-31)

Run python evaluation/risk.py SCRATCH followed by node evaluation/parity.mjs SCRATCH/risk-parity.json. From frontend run npm test and npm run build. Use checks/river.cjs with the private practice environment described in CHAT.md for Chrome verification.
