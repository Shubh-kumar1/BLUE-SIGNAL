# Phase 19 | Authority feedback

Select a real report and open AI review. For each completed DistilBERT text or CLIP photo prediction, agree or choose a different class and optionally select a reason. Save only after inspecting the evidence. Leave uncertain decisions blank. Review history shows the latest 20 revisions. The practice feed cannot submit feedback.

The authority-only GET and PUT endpoints use /api/auth/authority/hotspots/{report_id}/reviews/{kind}. A PUT includes the displayed prediction, analysis timestamp, model version, review revision, chosen label and optional reason code. The server obtains the reviewer ID from the authenticated account. It locks the report before validating its prediction and revision, returning 409 on conflict. After a conflict, refresh and inspect the latest prediction before deciding again.

Migration 0009_feedback adds prediction_feedback with a primary key of report ID, text/photo kind and revision. Each accepted change appends a decision and updates the existing feed projection in the same transaction. Deleting a report cascades to its history. Pre-migration reviews remain readable and their last saved state is copied when edited. Older overwritten states cannot be reconstructed. Review history is separate from report verification, urgency, notifications and original model output.

Reviewed accuracy uses the latest valid decision per report and model. Recurring corrections show the most frequent repeated class changes in the current window, up to three. Review agreement is subject to selection and anchoring bias. Saving feedback never retrains the model or confirms that the authority is correct.

## Benchmark

Local PostgreSQL 18 on Windows, isolated databases, FastAPI TestClient, sequential requests. Each version used 20 synthetic reports with fixed scores for both modalities. Each of 40 decisions was edited once. A stale analysis timestamp was deliberately submitted before each edit. The original version ignored that timestamp, so those requests themselves completed the edits. The new version required a fresh retry. Latency covers the initial PUT only and excludes the network.

| Check | 41482d4 | Phase 19 |
| --- | ---: | ---: |
| Initial reviews saved | 40/40 | 40/40 |
| Citizen writes denied | 40/40 | 40/40 |
| Obsolete review revisions rejected | 40/40 | 40/40 |
| Obsolete prediction timestamps rejected | 0/40 | 40/40 |
| Both revisions readable by API | 0/40 | 40/40 |
| Median write time | 12.92 ms | 14.27 ms |
| p95 write time | 16.13 ms | 21.53 ms |

For reproduction, use an empty disposable PostgreSQL database on 127.0.0.1 with a name starting with bs_feedback_test_. Set DATABASE_URL, use the backend test dependencies and run alembic upgrade head from backend. Run python tests/feedback_bench.py once per new database. For the baseline run the same script by absolute path from the older backend with --baseline. The test inserts synthetic data. Never use a production database.

A separate local Chrome component exercise submitted a correction to FastAPI, reloaded the PostgreSQL result, recorded agreement and read both revisions. Original confidence and verification stayed unchanged. These measurements test review integrity and persistence. They do not measure prediction accuracy gains.
