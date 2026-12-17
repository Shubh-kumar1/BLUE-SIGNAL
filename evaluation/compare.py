"""Paired text regression benchmark using the pinned DistilBERT checkpoint."""
import csv
from functools import lru_cache
import json
import os
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "backend/app/services"))
import cpu_inference as cpu
cache = Path(os.environ['AI_CACHE_DIR']) / 'flood100'
cpu.session = lru_cache(maxsize=1)(cpu.session)
out = []
def evaluate(group, case, truth, text):
    if group == 'holdout':
        from text_review import review
        import numpy as np
        logits = cpu.text_logits(text.encode())
        p = np.exp(logits-logits.max())
        out.append(dict(group=group, case=case, expected=truth, baseline=int(logits.argmax()),
                        predicted=int(np.argmax(review(text,p/p.sum())))))
        return
    values = (cpu.text_scores if sys.argv[1] == 'after' else cpu.text_logits)(text.encode())
    out.append(dict(group=group, case=case, expected=truth, predicted=int(values.argmax())))

for n, line in enumerate((here/'cases.txt').read_text(encoding='utf8').splitlines(),1):
    truth, text = line.split('|',1)
    evaluate('original',n,int(truth),text)
for n, line in enumerate((here/'challenge.txt').read_text(encoding='utf8').splitlines(),1):
    group, truth, text = line.split('|',2)
    evaluate(group,n,int(truth),text)
titles = {r['image_id']:r['title'].strip() for r in csv.DictReader(
    (cache/'test.csv').open(encoding='utf-8-sig', newline=''))}
for r in json.loads((here/'predictions.json').read_text()):
    evaluate('titles',r['id'],1-r['label'],titles.pop(r['id']))
if 'holdout' in sys.argv:
    for r in csv.DictReader((cache/'manual.csv').open(encoding='utf-8-sig')):
        if titles.get(r['id']):
            evaluate('holdout',r['id'],1-int(r['label']),titles[r['id']])
(here/('text-'+sys.argv[1]+'.json')).write_text(json.dumps(out,indent=1)+'\n')
