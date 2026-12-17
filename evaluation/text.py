"""Synthetic flood-report challenge set, distinct from the public photo task."""
from functools import lru_cache
import json
import os
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "backend/app/services"))
import cpu_inference as cpu

cache = Path(os.environ['AI_CACHE_DIR'])
assert (cache / (cpu.TEXT + '_model_quantized.onnx')).is_file()
assert (cache / (cpu.TEXT + '_tokenizer.json')).is_file()
cpu.session = lru_cache(maxsize=1)(cpu.session)
results = []
for n, row in enumerate((here/'cases.txt').read_text(encoding='utf8').splitlines(),1):
    truth, text = row.split('|',1)
    logits = cpu.text_logits(text.encode())
    scores = cpu.np.exp(logits - logits.max())
    results.append(dict(case=n,truth=int(truth),prediction=int(logits.argmax()),
                        confidence=round(float(scores.max()/scores.sum()),6)))
assert len(results) == 100
(here/'text.json').write_text(json.dumps(results,indent=2)+'\n')
