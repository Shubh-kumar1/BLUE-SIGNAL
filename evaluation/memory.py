"""Compare peak process RSS with sequential and co-resident sessions."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from functools import lru_cache

import psutil

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent/'backend/app/services'))
cache = Path(os.environ['AI_CACHE_DIR'])
os.environ.update(OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1', TOKENIZERS_PARALLELISM='false')


def measure(key, mode):
    p = subprocess.Popen([sys.executable, __file__, key, mode])
    root = psutil.Process(p.pid)
    peak = 0
    while p.poll() is None:
        try:
            peak = max(peak,sum(x.memory_info().rss for x in [root,*root.children(recursive=True)]))
        except psutil.Error:
            pass
        time.sleep(.01)
    assert p.returncode==0 and peak>0
    return round(peak/2**20,2)


if len(sys.argv)==3:
    import cpu_inference as cpu
    cpu.session = lru_cache(maxsize=2)(cpu.session)
    key, mode = sys.argv[1:]
    if mode in ('both','text'):
        cpu.text_logits(b"Water is rising on the main road.")
    if mode in ('both','photo'):
        cpu.photo_logits((cache/'flood100'/(key+'.jpg')).read_bytes())
else:
    cases = json.loads((here/'predictions.json').read_text())[:10]
    values = []
    for i, row in enumerate(cases):
        order = ['both','text','photo']
        if i%2:
            order.reverse()
        values.append(dict(id=row['id'], **{mode:measure(row['id'],mode) for mode in order}))
    (here/'memory.json').write_text(json.dumps(values,indent=2)+'\n')
