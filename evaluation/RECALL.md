# Multimodal flood review flag

The original [agreement rule](MULTIMODAL.md) requires both top labels to suggest flooding. The revised dashboard keeps those flags and adds a possible flood when the top CLIP label indicates flooding with a relative score of at least 0.72 and a text label is available. Explicit disagreements remain visible. Missing model results, screenshots and natural water alone do not activate this second path. A flag never verifies a report. Weather and GPS provide context only.

## Paired comparison

| Sample | Rule | TP | FP | FN | TN | Precision | Recall | F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Development | Agreement | 25 | 2 | 25 | 48 | 92.59% | 50% | 64.94% |
| Development | Revised | 46 | 3 | 4 | 47 | 93.88% | 92% | 92.93% |
| Validation | Agreement | 20 | 2 | 30 | 48 | 90.91% | 40% | 55.56% |
| Validation | CLIP alone | 50 | 12 | 0 | 38 | 80.65% | 100% | 89.29% |
| Validation | Revised | 48 | 4 | 2 | 46 | 92.31% | 96% | 94.12% |

We inspected the CLIP scores on the original 100 examples to choose the cutoff. The [decision logic](https://github.com/Shubh-kumar1/BLUE-SIGNAL/commit/ee0969a) was committed before scoring the next 100. Validation uses the next 50 images per class in the same fixed hash order with disjoint IDs and SHA-256 hashes. No weights were retrained. The relative score is not a calibrated flood probability.

The target is the image's manual label. Public photo titles stand in for incident descriptions. Both samples have 50% flood prevalence. Live precision may be lower, especially when floods are rare. The samples come from one [dataset](https://huggingface.co/datasets/annghoang/flood-detection) and do not exclude similar scenes or overlap with earlier text-only evaluations. Two missed floods and four false alarms remain on validation. All reports remain available for review.

## Reproduce

Use the cached models and environment in [setup](README.md). Run from the repository root with AI_CACHE_DIR set to a local cache. Paired outputs contain scores and labels only. The final command runs both rules on identical inputs and writes [results](recall-results.json).

    python evaluation/fetch.py "$env:AI_CACHE_DIR/flood100"
    python evaluation/fetch.py "$env:AI_CACHE_DIR/flood-next" 50
    python evaluation/multimodal.py flood100 > "$env:AI_CACHE_DIR/base.json"
    python evaluation/multimodal.py flood-next > "$env:AI_CACHE_DIR/next.json"
    node evaluation/recall.mjs "$env:AI_CACHE_DIR/base.json" "$env:AI_CACHE_DIR/next.json"

From frontend run npm test and node checks/evidence.cjs with Chrome and playwright-core.
