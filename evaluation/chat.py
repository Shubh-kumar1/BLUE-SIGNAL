"""Read a batch of chatbot queries, return real pgvector rankings on synthetic data."""
import json, os, sys, subprocess
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / 'backend'))
os.environ['DATABASE_URL'] = 'sqlite:///unused.db'
from app import semantic
from app.services.embed import encode

docs, queries = json.loads(sys.stdin.buffer.read())
payload = dict(vectors=encode(docs + queries), n=len(docs), sql=semantic.SEARCH)
sys.stdout.buffer.write(subprocess.check_output(['node', here/'vector.cjs'], input=json.dumps(payload).encode()))
