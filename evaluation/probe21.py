"""Offline CLIP ridge probe. Run at repo root with three cached evaluation sets."""
import hashlib
import json
import os
import sys
from functools import lru_cache
from pathlib import Path
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path("backend/app/services").resolve()))
import cpu_inference as cpu

cpu.session = lru_cache(maxsize=2)(cpu.session)
seen = set()
features = []
rows = []
normalize = cpu.unit


def capture(vector):
    feature = normalize(vector)
    features.append(feature)
    return feature


for folder in ("flood100", "flood-next", "flood21"):
    root = Path(os.environ["AI_CACHE_DIR"]) / folder
    manifest = json.loads((root / "manifest.json").read_text())
    assert len(manifest) == 100
    with (root / "test.csv").open(encoding="utf-8-sig") as stream:
        import csv
        titles = {r["image_id"]: r["title"].strip() for r in csv.DictReader(stream)}
    for case in manifest:
        image = (root / (case["id"] + ".jpg")).read_bytes()
        digest = hashlib.sha256(image).hexdigest()
        assert digest == case["sha256"] and digest not in seen
        seen.add(digest)
        with patch.object(cpu, "unit", capture):
            logits = cpu.photo_logits(image)
        probs = np.exp(logits - logits.max())
        text = cpu.text_scores(titles[case["id"]].encode())
        rows.append(dict(truth=bool(case["label"]), flood=bool(logits.argmax() == 0),
                         score=float(probs.max()/probs.sum()), unrelated=bool(text.argmax() == 2)))

x = np.asarray(features, dtype=float)
y = np.array([1 if r["truth"] else -1 for r in rows[:100]])
inv = np.linalg.inv(x[:100] @ x[:100].T + 1 + .1*np.eye(100))
alpha = inv @ y
loo = y - alpha / inv.diagonal()
cut = min(loo[y == 1])
predictions = (x @ x[:100].T + 1) @ alpha
for r, score in zip(rows, predictions):
    r["probe"] = bool(score >= cut)
json.dump(rows, sys.stdout, indent=1)
