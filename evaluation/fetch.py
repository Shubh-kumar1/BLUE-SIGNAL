"""Cache public dataset inputs outside the repository."""
import csv
import hashlib
import io
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import requests
from PIL import Image

root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=True)
rev = "943c8e2e7801d3e3b3cc21bdf3a7cfec404fcacc"
url = f"https://huggingface.co/datasets/annghoang/flood-detection/resolve/{rev}/data/"


def get(name):
    path = root / Path(name).name
    if not path.exists():
        for i in range(3):
            try:
                response = requests.get(url + name, timeout=30)
                response.raise_for_status()
                path.write_bytes(response.content)
                break
            except requests.RequestException:
                if i == 2:
                    raise
    return path.read_bytes()


def rows(name):
    return csv.DictReader(io.StringIO(get(name).decode("utf-8-sig")))


captions = {r["image_id"]: r["title"].strip() for r in rows("test.csv")}
labels = {r["id"]: int(r["label"]) for r in rows("testset_images/manual.csv")}
hash_id = lambda k: hashlib.sha256(("blue-v1-" + k).encode()).hexdigest()
offset = int(sys.argv[2]) if len(sys.argv)>2 else 0
assert offset >= 0
sample = []
for y in [0, 1]:
    ids = sorted((k for k in labels if labels[k] == y and captions.get(k)), key=hash_id)
    print(y, len(ids), flush=True)
    assert len(ids) >= offset + 50
    sample.extend(ids[offset:offset+50])


def download(k):
    folder = "flood" if labels[k] else "not_flood"
    data = get(f"testset_images/{folder}/{k}.jpg")
    with Image.open(io.BytesIO(data)) as img:
        img.verify()
    return dict(id=k, label=labels[k], sha256=hashlib.sha256(data).hexdigest())


if "--skip-missing" in sys.argv:
    # Substitute in deterministic hash order, never based on model results.
    def available(k):
        try:
            return download(k)
        except requests.HTTPError as exc:
            if exc.response.status_code != 404:
                raise
            print("Unavailable:", k, flush=True)
            return None

    manifest = []
    with ThreadPoolExecutor(max_workers=5) as pool:
        for y in [0, 1]:
            ids = sorted((k for k in labels if labels[k] == y and captions.get(k)), key=hash_id)
            selected = []
            start = offset
            while len(selected) < 50:
                batch = ids[start:start + 50 - len(selected)]
                if not batch:
                    raise ValueError("Not enough available images")
                selected.extend(m for m in pool.map(available, batch) if m)
                start += len(batch)
            manifest.extend(selected)
else:
    with ThreadPoolExecutor(max_workers=5) as pool:
        manifest = list(pool.map(download, sample))
assert len({r["sha256"] for r in manifest}) == 100
(root / "manifest.json").write_text(json.dumps(manifest))
print("100 distinct images ready")
