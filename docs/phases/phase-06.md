# Phase 6 · API performance and access

Profile reads aggregated votes across too many rows. Dashboard snapshots loaded unneeded fields. Stream and export credentials also needed better isolation.

Filter by author before aggregation, project only required fields and target individual events by ID. Use bearer headers for streaming and export. Revalidate the service worker and cache hashed assets.

At 20 local clients throughput rose from 12.83 to 80.26 requests/s and p95 fell from 2262.10 to 339.21 ms. A short loopback read test excludes uploads, inference, streaming and public network delays.

[Milestone 0e71091](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/0e71091) · [Implementation](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/backend/app/services/report_service.py) · [Evidence](https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/9b3b524/evaluation/PHASE6.md)

[Return to knowledge base](../KNOWLEDGE.md)
