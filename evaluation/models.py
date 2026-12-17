"""Local evaluation. No external calls. Run from repository root."""
import csv
import json
import os
import subprocess
import sys
import time
from functools import lru_cache
from pathlib import Path

import psutil

here = Path(__file__).resolve().parent
service = here.parent / 'backend/app/services'
cache = Path(os.environ['AI_CACHE_DIR']).resolve()
data = cache / 'flood100'
sys.path.insert(0, str(service))
os.environ.update(OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1', TOKENIZERS_PARALLELISM='false')


def clock():
    return time.perf_counter()


def predict(kind, payload):
    logits = cpu.text_logits(payload) if kind == 'text' else cpu.photo_logits(payload)
    probs = cpu.np.exp(logits - logits.max())
    return int(logits.argmax()), round(float(probs.max() / probs.sum()), 6)


def cold(kind, payload):
    start = clock()
    proc = subprocess.Popen([sys.executable, str(service / 'cpu_inference.py'), kind],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    # Write large input via communicate while sampling the child and venv launcher.
    from concurrent.futures import ThreadPoolExecutor
    peak = 0
    root = psutil.Process(proc.pid)
    with ThreadPoolExecutor(1) as pool:
        future = pool.submit(proc.communicate, payload)
        while not future.done():
            try:
                rss = sum(p.memory_info().rss for p in [root, *root.children(recursive=True)])
                peak = max(peak, rss)
            except psutil.Error:
                pass
            time.sleep(0.01)
        output = future.result()[0]
    assert proc.returncode == 0
    return json.loads(output)['label'], (clock()-start)*1000, peak/2**20


if __name__ == '__main__':
    import cpu_inference as cpu
    assert all((cache / name).is_file() for name in [
        cpu.TEXT + '_tokenizer.json', cpu.TEXT + '_model_quantized.onnx',
        cpu.CLIP + '_vision_model_quantized.onnx'])
    if 'warm' in sys.argv:
        # Same production functions with session reuse enabled for this benchmark only.
        cpu.session = lru_cache(maxsize=2)(cpu.session)
        cpu.text_logits(b"test")
        cpu.photo_logits((data / (json.loads((data/'manifest.json').read_text())[0]['id']+'.jpg')).read_bytes())
        for line in sys.stdin:
            item = json.loads(line)
            started = clock()
            t = predict('text', item['title'].encode())
            p = predict('photo', (data / (item['id']+'.jpg')).read_bytes())
            print(json.dumps([t, p, (clock()-started)*1000, psutil.Process().memory_info().rss/2**20]), flush=True)
        sys.exit()
    cases = json.loads((data/'manifest.json').read_text())
    cases = [v for pair in zip(cases[:50], cases[50:]) for v in pair]
    titles = {r['image_id']:r['title'].strip() for r in csv.DictReader(
        (data/'test.csv').open(encoding='utf-8-sig', newline=''))}
    warm = subprocess.Popen([sys.executable, __file__, 'warm'], stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, text=True, encoding='utf8')
    results = []
    for i, item in enumerate(cases):
        key = item['id']
        title = titles[key]
        def reused():
            warm.stdin.write(json.dumps(dict(id=key,title=title)) + '\n')
            warm.stdin.flush()
            return json.loads(warm.stdout.readline())
        if i % 2 == 0:
            t, p, ms, rss = reused()
        if i < 50:
            text, tms, trss = cold('text', title.encode())
            photo, pms, prss = cold('photo', (data / (key+'.jpg')).read_bytes())
        if i % 2:
            t, p, ms, rss = reused()
        row = dict(**item, text=t, photo=p, warm_ms=round(ms,2), retained_mib=round(rss,2))
        if i < 50:
            assert cpu.TEXT_LABELS[t[0]] == text and cpu.PHOTO_LABELS[p[0]] == photo
            row.update(cold_ms=round(tms+pms,2), peak_mib=round(max(trss,prss),2))
        results.append(row)
        if i % 10 == 9:
            print(i+1, flush=True)
    warm.stdin.close()
    assert warm.wait() == 0
    (here / 'predictions.json').write_text(json.dumps(results, indent=2)+'\n')
