# Phase 9 · Observability

A slow report can reflect HTTP delay, queue time or inference. The API records these separately.

OpenTelemetry links incoming W3C context to local work. Prometheus records template-level HTTP metrics and model durations. The private snapshot summarizes the latest 100 jobs. Grafana reads Prometheus in the Docker integration test.

A numeric parsing fix stopped 1.0 being read as offline. The live viewer retains only 256 recent spans. Windows blocked local monitoring binaries. Persistent hosted Grafana remains unconfirmed.

[Milestone 58bbabf](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/58bbabf) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/backend/app/telemetry.py) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/monitoring/README.md)

[Return to knowledge base](../KNOWLEDGE.md)
