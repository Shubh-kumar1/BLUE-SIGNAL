# BlueSignal live inference benchmark

Measured 21 December 2026 UTC, production worker source dbbeefc. The web
dispatcher and dashboard were deployed from 8a04755. The existing free Neon
project hosted two Python 3.14 functions with packaged weights. The browser
blocked all Render requests, including duplicate retrieval. The server still
signalled Render for push delivery, event streaming and fallback.

| Run and report | Text | Photo | Workflow committed | Visible in feed |
|---|---:|---:|---:|---:|
| Earlier Render cold 1 | 55.24 | 58.95 | 66.20 | 1.862 |
| Earlier Render cold 2 | 67.66 | 71.15 | 78.16 | 3.921 |
| Neon control 1 | 3.79 | 4.79 | 4.92 | 2.866 |
| Neon control 2 | 3.51 | 4.92 | 5.93 | 3.869 |
| Neon after idle 1 | 3.77 | 5.05 | 7.04 | 2.867 |
| Neon after idle 2 | 4.69 | 5.80 | 6.79 | 4.391 |

Seconds. Text and photo are cumulative milestones from PostgreSQL report
creation, measured with worker timestamps. Full workflow time uses the
database clock for both creation and job completion. Scores are persisted
together at completion. Feed time starts at submit and includes dashboard
polling. It does not measure when final scores appear.

The first report completed 59.16 seconds sooner, a reduction of 89.4% from
the earlier cold benchmark. The control-to-idle difference on Neon was
2.12 seconds for the first report. These are single pairs on different
dates with the same two photos, simulated locations and similar marked
descriptions. They do not estimate a latency guarantee or production p95.

## Evidence of independent processing

* The control pair completed by 13:53:24.907. Render logged shutdown at
  14:08:19.431. The next report arrived at 14:09:51.261 after more than
  16 minutes without test traffic.
* Both idle-run scores identified Neon as runtime. Both reports were the
  first to run in their respective scoring processes. The index function
  did not record process freshness. Both 384-dimensional vectors were saved.
* The two workflows committed at approximately 14:09:58.301 and 14:10:00.796.
  Render logged application startup complete at 14:10:15.902.
* Two isolated Chrome sessions confirmed photos, GPS pins, text and photo
  scores, First priority for the rescue scenario, and a 94% duplicate
  match at 44 metres in both directions. No push subscriptions were present.
* The first integration pair before the control run took 3.09 and 6.23 seconds.
  All six FAST QA reports and their related records and both temporary accounts
  were removed. The temporary CLI session was revoked.

See [worker setup and test method](../inference/README.md) and the
[previous Render benchmark](README.md#confirmed-render-sleep-benchmark-1819-december-2026).
