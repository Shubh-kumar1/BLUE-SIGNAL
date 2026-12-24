# Phase 21 · Recall-first candidate trials

The original score-only candidate discarded too many alerts. The new shadow trial learns a cutoff only for CLIP alerts paired with a current unrelated text label. It requires five positive examples and three false alarms below the lowest positive in this group. The cutoff is the midpoint between that positive and the highest qualifying false alarm, rounded down to a 0.05 grid. Other alerts stay unchanged. Trials require zero missed floods in training and evaluation plus fewer evaluation false alarms. Even passing trials require human assessment. Live alerts and verification are unchanged.

| 100-photo split | Method | False alarms | Missed floods | Recall | Precision |
|---|---|---:|---:|---:|---:|
| Original | CLIP | 12 | 0 | 100% | 80.6% |
| Original | Phase 20 | 4 | 7 | 86% | 91.5% |
| Original | Phase 21 | 9 | 0 | 100% | 84.7% |
| Original | Ridge probe | 8 | 2 | 96% | 85.7% |
| Stress | CLIP | 15 | 6 | 88% | 74.6% |
| Stress | Phase 21 | 12 | 6 | 88% | 78.6% |
| Stress | Ridge probe | 12 | 1 | 98% | 80.3% |

The rule cannot recover CLIP false negatives. Two training misses and six stress misses block promotion. The experimental ridge probe uses normalized CLIP features with regularization 0.1 and the lowest leave-one-out positive score as its threshold. It also fails the recall target. The original split was previously inspected. The probe was explored after seeing aggregate stress results. Future promotion needs independent evaluation. These balanced public samples use photo titles as descriptions and image labels as feedback proxies. They cannot establish field performance.

Run node evaluation/phase20.mjs and node evaluation/phase21.mjs from the root for deterministic replay. To regenerate with cached CPU models, set AI_CACHE_DIR and run evaluation/fetch.py with destination folders under it named flood100, flood-next and flood21 and offsets 0, 50 and 100 respectively. Use --skip-missing for flood21 (HTTP 404 on 5847540163). Run python evaluation/probe21.py > ci/phase21.json with UTF-8 output, then node evaluation/phase21.mjs --record. The fixture contains only scores, labels and flags. Each split has 50 positives and 50 negatives, with unique image hashes across splits.
