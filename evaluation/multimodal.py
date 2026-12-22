"""Run on the cached flood100 set. No downloads or raw reports in the output."""
import csv, hashlib, json, os, sys, time
from pathlib import Path
from functools import lru_cache
sys.path.insert(0,str(Path('backend/app/services').resolve()))
import cpu_inference as cpu
cpu.session=lru_cache(maxsize=2)(cpu.session)
data=Path(os.environ['AI_CACHE_DIR'])/(sys.argv[1] if len(sys.argv)>1 else 'flood100')
titles={r['image_id']:r['title'].strip() for r in csv.DictReader((data/'test.csv').open(encoding='utf-8-sig'))}
rows=[]
for case in json.loads((data/'manifest.json').read_text()):
    image=(data/(case['id']+'.jpg')).read_bytes()
    assert hashlib.sha256(image).hexdigest()==case['sha256']
    start=time.perf_counter()
    t=cpu.text_scores(titles[case['id']].encode())
    logits=cpu.photo_logits(image)
    p=cpu.np.exp(logits-logits.max())
    p=p/p.sum()
    def score(arr,names):
        return dict(label=names[int(arr.argmax())],score=float(arr.max()))
    rows.append(dict(truth=case['label'],text=score(t,cpu.TEXT_LABELS),photo=score(p,cpu.PHOTO_LABELS),ms=round((time.perf_counter()-start)*1000,2)))
json.dump(rows,sys.stdout)
