# River outlook explanations

Use the data and training steps in RISK.md. Run node evaluation/shap.mjs SCRATCH from the repository root after training. Then run npm test and npm run build in frontend. checks/river.cjs tests the three markers and keyboard-accessible location controls using the private practice environment.

The exported trees include child cover divided by parent cover. The browser evaluates all 64 feature subsets, routing unknown splits down both branches in proportion to training Hessian cover. Shapley-weighted marginal differences give exact path-dependent contributions for the six inputs. The empty subset includes the model intercept. All contributions, baseline and trigger use raw log-odds. The model score threshold remains 0.43. No extra endpoint or citizen data is involved.

The reference uses XGBoost 3.4.1 predict with pred_contribs=True and approx_contribs=False. Across 4,383 held-out rows we compared six contributions and one bias per row. Maximum absolute discrepancy was below 0.000003 log-odds. All 4,383 decisions agreed. See shap-results.json for local Node timings per explanation excluding loading, rendering and weather calls.

Agreement tests the implementation, not the model's field accuracy. Correlated rainfall windows may share credit. A site threshold can identify a location. These explanations are model attributions, not causal conclusions or safety guidance.
