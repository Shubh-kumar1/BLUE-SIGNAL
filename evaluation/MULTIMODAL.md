# Multimodal evidence for photo reports

The authority feed automatically combines the existing CLIP ViT-B/32 photo classification with DistilBERT and multilingual rules. The agreement flag is a rule on the two winning labels. It cannot verify an image's origin, water depth, severity or a report's truth. A conflicting or missing signal never hides a report or changes verification.

While an authority dashboard is open, reports with a photo, usable pin and timestamp within seven days receive weather context. The browser sends coordinates rounded to 0.1 degrees to [Open-Meteo](https://open-meteo.com/en/pricing) using its free non-commercial endpoint. No key, paid fallback, photo, text or report identifier is included. The provider sees the requesting browser's IP. Weather is modeled precipitation for the 24 completed hours ending at the report timestamp rounded down to the UTC hour. For delayed uploads the recorded time can differ from the incident time. Missing hours are unavailable, never interpreted as zero. Attribution [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Model scores keep their existing storage behavior. The dashboard derives the combined assessment and caches regional weather in memory for one hour. It retries weather errors after ten minutes. Rainfall is contextual evidence only. No weather threshold can establish or dismiss street flooding.

## Reproduction and limits

Use the [cached evaluation assets](README.md) with AI_CACHE_DIR configured. Run from repository root, substituting an output path outside Git.

    python evaluation/multimodal.py > paired.json
    node evaluation/multimodal.mjs paired.json

From frontend run npm test and node checks/evidence.cjs with playwright-core and Chrome. The browser integration uses synthetic model outputs and checks both successful and unavailable weather. A separate live request for grid 19.1, 72.9 returned 240 hourly entries. No real citizen reports were sent for this test.

[Results](multimodal-results.json) use 100 hash-checked images, 50 positive and 50 negative, with original titles as a proxy for descriptions. This is an existing benchmark, not independent field validation. For this comparison only, every case lacking agreement is counted as a negative prediction.

| Flag | TP | FP | FN | TN | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CLIP flood | 48 | 13 | 2 | 37 | 78.69% | 96% | 86.49% |
| Both signal flooding | 25 | 2 | 25 | 48 | 92.59% | 50% | 64.94% |

The paired local CPU inference median was 127.19 ms and p95 was 138.32 ms with cached weights and reusable sessions. Network, weather and upload time are excluded. There are no labeled GPS or weather outcomes in this set. The agreement flag trades recall for precision and must not replace independent model scores or manual review.

[Updated review rule and separate validation results](RECALL.md)
