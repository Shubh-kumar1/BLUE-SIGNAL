# BlueSignal performance and AI evaluation

Measured locally on 18 December 2026 against [b75bfdb](https://github.com/Shubh-kumar1/BLUE-SIGNAL/tree/b75bfdb). The runs used an isolated PostgreSQL cluster, a single local API process and Chrome. No production writes, paid inference, provider credentials or cloud load tests.

![Local benchmark charts](results.svg)

## Delivery and offline recovery

The final paired run used one citizen browser and a separate authority event client. For each of **50** unique reports we disconnected the citizen, selected simulated GPS, attached a small test screenshot, saved, reloaded offline, confirmed the stored preview, reconnected, waited for delivery and disconnected and reconnected again. The authority client observed the same reports simultaneously through SSE and 2-second polling.

| Reconnect to observation | Median | p95 |
| --- | ---: | ---: |
| Authority SSE event | 27 ms | 47 ms |
| Authority polling | 1,041 ms | 1,930 ms |
| Citizen outbox cleared | 86.5 ms | 104 ms |

SSE reduced median event latency **97.4%** relative to the two-second polling baseline and arrived first on 49 of 50 reports. The clock starts just before restoring browser connectivity and ends at the JavaScript event handler or parsed polling response. It excludes map rendering. The baseline is an experimental client. Different poll intervals change the comparison.

The browser made exactly 50 submission POSTs. PostgreSQL contained 50 distinct landmarks, 50 reports and 50 JPEG records with expected GPS coordinates. No losses or duplicate rows occurred in these trials. The tests exercised foreground reconnects, including an offline reload and an extra network cycle. They did not simulate closed-browser delivery, GPS hardware, large photos or interruption during an in-flight POST.

## API performance

Authenticated localhost GETs split evenly between citizen history and authority hotspots. Each returned 50 records. One Uvicorn worker, a three-connection pool with two overflow slots, and PostgreSQL 18.6. Inference and external notifications were disabled to isolate API and delivery performance. Closed-loop client threads reused HTTP sessions. Each level used twice the concurrency in untimed warm-up requests. Latency includes JSON parsing and checking row count.

| Concurrent clients | Measured requests | Successful requests/s | Median ms | p95 ms | Errors |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 500 | 152.46 | 6.13 | 9.60 | 0 |
| 5 | 500 | 180.33 | 26.21 | 42.14 | 0 |
| 10 | 500 | 171.91 | 57.54 | 78.76 | 0 |
| 20 | 500 | 152.91 | 125.30 | 204.45 | 0 |

All 2,000 measured reads passed. Throughput peaked at five clients in this sweep. Higher concurrency increased queueing. The figures describe short local runs, not production capacity or a sustained traffic guarantee. [Initial observations](initial/) retain an earlier run without the polling client, with 2,000 additional successful reads. The initial run partly overlapped CPU inference. The headline results use the final run.

## Model evaluation

The [public flood dataset](https://huggingface.co/datasets/annghoang/flood-detection/tree/943c8e2e7801d3e3b3cc21bdf3a7cfec404fcacc/data/testset_images) supplies manual binary labels. From images with non-empty titles, we sorted IDs by SHA-256 of a fixed prefix and the ID, and took 50 per class. All 100 file hashes were distinct. No images or original titles are redistributed. The sample is enriched for positives. It cannot estimate precision at local flood prevalence. There is no claim that the images were absent from model pretraining.

Models used the shipped zero-shot prompts and quantized weights. A flood prediction means the first category won the score comparison. All other categories count as negative. No threshold was tuned. Accuracy, precision, recall and F1 are percentages for the flood class, with accuracy computed across both classes.

| Evaluation | TP | FN | FP | TN | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CLIP ViT-B/32, public photos | 48 | 2 | 13 | 37 | 85 | 78.69 | 96 | 86.49 |
| DistilBERT, titles against photo labels | 26 | 24 | 6 | 44 | 70 | 81.25 | 52 | 63.41 |
| DistilBERT, synthetic citizen messages | 32 | 18 | 12 | 38 | 70 | 72.73 | 64 | 68.09 |

The title test measures how well text anticipates photo labels. A title can omit visually evident flooding. The [100 citizen-style messages](cases.txt) were authored for this test, including negations, short messages and a few Hindi phrases. These are synthetic examples with author labels. They do not measure field accuracy. For the original three-way task, DistilBERT reached **55% accuracy**.

| Expected ↓ / Predicted → | Flood | Rain or drains | Other |
| --- | ---: | ---: | ---: |
| Flood | 32 | 17 | 1 |
| Rain or drains | 6 | 19 | 0 |
| Other | 6 | 15 | 4 |

The text classifier missed 18 of 50 synthetic floods. CLIP flagged 13 non-flood scenes. Keep human review in place and prioritize independent local-language validation. A model confidence value is a relative score among prompts, not a verified probability.

## Browser and memory comparisons

The [Chrome worker test](browser.json) used the built application worker with cached weights. After cache setup the harness blocked all non-loopback requests. Each of 50 pairs used the same photo and synthetic message for both paths. We alternated order and timed sequential text and image inference, including initialization for a fresh worker. We excluded image retrieval and verification. Median time fell **73.45%**, from **2,111.8 ms to 560.75 ms**, when reusing the loaded worker. The p95 fell from 3,197.5 to 650.2 ms. All 50 paired predictions agreed on both winning labels. The speed comparison represents the browser fallback, not server latency.

The [memory test](memory.json) compared keeping both quantized sessions loaded in one Python process with starting separate sequential processes on the first 10 paired inputs. We sampled process-tree RSS every 10 ms, including the virtual environment launcher. For sequential runs we took the larger of the two peaks. Median sampled peak fell **29.91%**, from **237.41 to 166.41 MiB**. This excludes the API host, database and OS. Sampling can miss short spikes.

## CPU experiments

On 50 paired public inputs, two fresh Python processes per input took a median **2,275.77 ms** to handle text and photo. An experimental persistent process with both ONNX sessions initialized took **219.37 ms**, a **90.36%** reduction. All 50 paired top labels matched. This comparison includes interpreter startup, model loading and process supervision on the fresh path. It excludes network downloads and database work. The benchmark alternated order and used cached model files. The timing run partly overlapped other local activity. The deployed server still uses sequential processes to conserve memory.

## Reproduction

Machine used Windows x64, Intel Core i5-12450HX, 12 logical CPUs and 11.8 GiB usable RAM. Python 3.14.7, Node 24.21, Chrome 159.0.8154.60, Playwright Core 1.66.0, FastAPI 0.168.1, Uvicorn 0.58.0, psycopg 3.3.10, ONNX Runtime 1.32.0, NumPy 2.5.5, tokenizers 0.22.2, Pillow 13.0.0 and psutil 7.2.2.

Run from the repository root in PowerShell with an isolated Python environment activated. Install PostgreSQL 18 and Chrome locally. Use a writable external cache directory. Model and dataset setup downloads public assets. The tests do not require any API key.

```powershell
cd backend
python -m pip install -r requirements.txt psutil
cd ..
npm ci --prefix frontend
npm run build --prefix frontend
$env:AI_CACHE_DIR = Join-Path $env:TEMP 'blue-eval'
$env:PGBIN = 'C:/Program Files/PostgreSQL/18/bin'
npm install --prefix $env:AI_CACHE_DIR playwright-core@1.66.0
$env:NODE_PATH = Join-Path $env:AI_CACHE_DIR 'node_modules'
python evaluation/fetch.py "$env:AI_CACHE_DIR/flood100"
python -c "import sys; sys.path.insert(0,'backend/app/services'); import cpu_inference as c; c.asset(c.TEXT,'tokenizer.json'); c.asset(c.TEXT,'model_quantized.onnx'); c.asset(c.CLIP,'vision_model_quantized.onnx')"
python evaluation/models.py
python evaluation/text.py
python evaluation/memory.py
node evaluation/browser.cjs
python evaluation/local.py
python evaluation/report.py
```

The local harness starts an ephemeral SCRAM-protected PostgreSQL cluster, runs migrations and shuts it down afterward. Ports 18421 and 14191 must be available. The browser test downloads its model assets before blocking external network requests for all timed pairs. Fresh runs overwrite measurement files. The summary script reads those files and the archived initial run. It uses the median and nearest-rank p95. For timing comparisons, close unrelated apps and repeat on the same machine.

Raw files include [per-item model predictions](predictions.json), [synthetic text output](text.json), [API observations](api.json), [reconnect timings](offline.json) and [metric calculations](report.py). Class codes in the text test are 0 for flood, 1 for rain or drains and 2 for unrelated. In the public sample the ground truth uses 1 for flood. Model output arrays contain the winning label index and its score. API rows contain endpoint, HTTP status and elapsed milliseconds.

## Packaged model benchmark

Run from the repository root with the backend environment active. Set BLUESIGNAL_BUNDLE=1
for the installation step. Installation fetches about 281 MB of pinned public model
assets unless AI_CACHE_DIR points to an existing verified download cache.

```sh
cd backend
BLUESIGNAL_BUNDLE=1 python -m pip install --no-cache-dir -r requirements.txt
cd ..
python evaluation/workflow.py --packaged
```

The packaged benchmark attaches a synthetic gray JPEG to each of six local reports
and saves results in packaged-results.json. Each inference starts a new subprocess.
The installed files are required and the download path is disabled. Timing includes
LangGraph and the SQLite vector stand-in. It excludes host startup, PostgreSQL latency
and report upload. The original workflow benchmark only includes one photo.

Render installs the same package during its build. Run pip from backend/ because
requirements.txt references the local model_bundle project. A missing package fails
startup before the new deployment receives traffic. Keep free-tier build and storage
quotas in mind. No timed pings or additional services are used.

### Paired measurements

For a baseline, set AI_CACHE_DIR to an empty temporary directory and run
`python evaluation/workflow.py --download`, then run the packaged command above
in the same environment. Each run creates an isolated local database.

| Local measurement | Download on demand | Packaged |
|---|---:|---:|
| First photo report | 35.923 s | 5.399 s |
| Median across six | 5.861 s | 5.412 s |
| Mean cached replay over 60 | 10.79 ms | 13.34 ms |

Priorities and duplicate decisions matched across the six cases. One paired
run measures download and inference costs on this machine. Results vary with
network, CPU and filesystem cache. See download-results.json and packaged-results.json.

### Live PostgreSQL check

One two-report run per revision, with the same two photos and simulated GPS.
Elapsed seconds from PostgreSQL report creation to each saved result, including
queue time. The first report was the first inference on a fresh deployment.
The browser blocked direct Render requests during submission. The server could
still reach Render. QA markers differed across runs. Neither test measured the
host wake delay after a timed idle period.

| Milestone | dfae044 | affef4a |
|---|---:|---:|
| First text score | 9.53 | 3.16 |
| First photo score | 17.40 | 6.47 |
| First job complete | 23.93 | 12.57 |
| Second job complete | 36.26 | 22.64 |

The authority dashboard showed the new rows after 1.792 and 3.408 seconds.
Both jobs saved server text and photo scores and indexed their reports. The
second report was prioritized First and matched the first at 94% similarity
and 44 m. Temporary accounts and report records were removed after testing.

## Confirmed Render sleep benchmark, 18–19 December 2026

Revision 1e21cce. Two photo reports with simulated GPS per run. Times below
are cumulative seconds from PostgreSQL report creation to saved scores and job
completion. The second report includes time behind the first in the worker queue.

| Run | Text | Photo | LangGraph complete |
|---|---:|---:|---:|
| Running worker, first | 3.22 | 6.64 | 13.35 |
| Running worker, second | 15.11 | 18.34 | 25.63 |
| Sleeping worker, first | 55.24 | 58.95 | 66.20 |
| Sleeping worker, second | 67.66 | 71.15 | 78.16 |

Render logs show shutdown at 19:06:23 UTC on Dec 18. The first report was
created at 14:44:15.175 UTC on Dec 19. The start command ran at 14:44:42.930
and FastAPI reported startup complete at 14:45:02.341. That puts 27.76 s before
the command and 19.41 s inside service startup, subject to cross-system clock skew.
A concurrent client health probe after acceptance returned JSON in 54.84 s.
These timings overlap. The observed first-job cold penalty was 52.85 s.

Chrome displayed the reports in 1.862 and 3.921 s from submission via Neon.
Both server scores and vectors were saved. The second report received First
priority and a 95% duplicate match at 44 m. The receipt markers were recorded.
Push delivery was not tested. All six QA reports and both accounts were removed.

### Method and limits

Use frontend/checks/live-workflow.cjs with QA_SLEEP=1 and QA_SUBMIT=two only
with dedicated test accounts, test photos, cleanup authorization and a confirmed
shutdown in the service logs. Browser traffic to Render is blocked during intake
to exclude early wake on login and form interaction. The Neon callback and
a separate read-only health probe can both wake Render. The final test used a
temporary Chrome DNS mapping with normal TLS because local DNS refused the
Neon hostname. No IP is pinned in production.

The previous revision timed out at six minutes with upstream 502 responses.
Those reports finished only after redeployment, so they are excluded from the
timing comparison. One successful cold run establishes recovery in this test,
not a reliable improvement percentage or an upper bound. Free hosting can still
sleep. No periodic keep-alive or paid capacity was added.
