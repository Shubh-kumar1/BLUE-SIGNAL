# BlueSignal multilingual text evaluation

Compared the original frozen DistilBERT MNLI model with a hybrid classifier that blends the same model with Hindi, Hinglish and English cues. No training or weight changes were made. Both paths used the same ONNX checkpoint. The hybrid strips a generic form title for cue matching and checks negation, forecasts, contrasting clauses, water depth and non-emergency language. A matching cue receives 60% weight and therefore decides the winning category. Without a cue, longer or non-ASCII messages receive a 35% prior for the other class. The outputs are heuristic match scores, not calibrated probabilities.

## Paired results

| Text input | N | Baseline | Hybrid | Change |
| --- | ---: | ---: | ---: | ---: |
| Original synthetic reports, 3-way accuracy | 100 | 55% | 93% | +38 pp |
| Hindi, 3-way accuracy | 30 | 33.33% | 100% | +66.67 pp |
| Hinglish, 3-way accuracy | 30 | 33.33% | 100% | +66.67 pp |
| Ambiguous English, 3-way accuracy | 30 | 36.67% | 93.33% | +56.67 pp |
| Combined new challenge, 3-way accuracy | 90 | 34.44% | 97.78% | +63.34 pp rounded |
| Previously used photo titles, binary accuracy | 100 | 70% | 70% | unchanged |
| Additional held-out photo titles, binary accuracy | 1,199 | 73.48% | 75.48% | +2.00 pp |

The 190 authored messages and the original 100 titles informed rule development. Use them as regression checks only. The 90 new messages were balanced across flood, weather/drainage and unrelated classes within each language group. The original 100 were split 50/25/25. The first version of the rules fell to 66% on the original titles, and we then revised the rules. Original title flood F1 declined from 63.41 to 62.50.

On the remaining **1,199 photo titles**, flood F1 increased from **52.11 to 56.25**. True positives increased from 173 to 189, false positives fell from 95 to 87, and 207 of 396 positives were still missed. This set includes all remaining nonempty titles with manual image labels from the [same public source](https://huggingface.co/datasets/annghoang/flood-detection/tree/943c8e2e7801d3e3b3cc21bdf3a7cfec404fcacc/data). It was scored after the rule revision and excluded the original 100 IDs. It measures title-to-image agreement, not independent Hindi or Hinglish performance. A multilingual field evaluation needs independently labeled citizen reports. Keep humans responsible for verification.

## Reproduce

Use the setup in [the original evaluation](README.md). Run the following commands from the repository root with the evaluation environment active.

```powershell
python evaluation/compare.py before
python evaluation/compare.py after holdout
python evaluation/comparison_report.py
```

[Before](text-before.json) and [after](text-after.json) contain predictions. The after file includes both predictions for the holdout. See [comparison metrics](comparison.json), [original messages](cases.txt), and [new development cases](challenge.txt). Labels 0, 1, 2 mean flood, weather/drainage, and other. For public titles, class 0 is positive and every other prediction is negative. The original performance suite is pinned to commit 9823db6 for reproducibility.
