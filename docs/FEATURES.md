# BlueSignal feature inventory

## Citizen journey

- Responsive web landing page, registration, role-based sign-in and private local practice workspaces.
- GPS, manual Leaflet pin, place name, flood type and description.
- Optional camera or photo upload with browser resizing and JPEG conversion.
- A [single report](../evaluation/PHASE24.md) can carry a description, photo, video and voice note on supported browsers for real accounts. With video or audio, text and GPS go first.
- Community feed, profiles, votes, personal reports, verification status and opt-in push updates.
- [Offline reporting](../evaluation/PHASE22.md) with IndexedDB, cached app shell, outbox, retry, background sync where supported, saved landmarks, coastline overview, battery saver, emergency text and encrypted QR handoff. A powered, prepared device is required. No SMS or offline dispatch.

## Authority journey

- Restricted accounts, new report notifications, live map and report queue, filtering, sorting, priority review, map clusters, hotspot summaries and analytics.
- Inspect source reports, pin, photos, available clips, confidence, similar reports and human verification status. Export CSV or JSON.
- Multilingual semantic search and duplicate suggestions using MiniLM, pgvector, proximity and time. PostGIS supports spatial queries.
- Incident investigation, evidence and suggested next steps with LangGraph. Verification remains a human decision.
- Cited Copilot and situation briefs. English, Hindi and Hinglish retrieval combines lexical and semantic matches, reranking and checks for unsupported answers and malicious instructions. SmolLM2 can generate answers. Check sources and distinguish fallback answers.
- DistilBERT text and CLIP photo review with weather and location context. Check evidence runs local CLIP on sampled frames and Whisper Tiny plus text classification on speech. Disagreements require human review.
- XGBoost high-flow risk at selected sites, SHAP explanations of the classifier and separate three-day modeled river forecasts with uncertainty. These are not official warnings.

## Quality and operations

- Authority feedback with revision history, agreement and corrections, precision, recall, F1, prediction drift and model health alerts.
- Active learning queue and offline evaluation of candidate thresholds. No automatic production promotion.
- React, Vite, FastAPI, PostgreSQL, Neon functions, Vercel and Render. Session tokens, role checks, invitation-gated authority registration and isolated practice data.
- GitHub Actions, Docker checks, database migrations, AI regression, citation and latency tests, release checks and encrypted backup and restore workflows.
- OpenTelemetry instrumentation, Prometheus metrics and Grafana configuration. Continuous hosted Grafana is not assumed.

See the [handbook](BlueSignal-Handbook.pdf) and [limitations](../PROJECT_ROADMAP.md). Field reliability, rescue coordination and unlimited cloud capacity are outside the demonstrated scope.

## Evidence source checks

[Review reused media and location discrepancies](../evaluation/PHASE26.md). Review flags never decide verification.

[Texture screen](../evaluation/PHASE28.md) adds a local review cue. The previous [photo evaluation](../evaluation/PHASE27.md) found low sensitivity for synthetic scenes. Request original evidence even when there is no warning.
