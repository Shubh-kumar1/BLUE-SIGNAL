"""Single-source SmolLM2 generation. No report storage or outbound requests."""
import os
import time
import json
import threading
from http.server import BaseHTTPRequestHandler
from pathlib import Path

os.environ.update(OPENBLAS_NUM_THREADS='1', TOKENIZERS_PARALLELISM='false')
ROOT = Path(__file__).resolve().parent
MODEL = ROOT / "weights"
KEY = (ROOT / 'login-public.pem').read_bytes()
LOCK = threading.Lock()
state = None


def authority(token):
    import jwt
    claims = jwt.decode(token, KEY, algorithms=['EdDSA'], issuer='bluesignal-login-v1',
                        audience=['practice', 'bluesignal-api'],
                        options={'require': ['exp', 'iat']})
    if claims['aud'] == 'practice':
        return claims.get('practice') == 'authority'
    return claims['aud'] == 'bluesignal-api' and claims.get('role') == 'authority'


def load():
    import onnxruntime as ort
    from tokenizers import Tokenizer
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    options.add_session_config_entry('session.intra_op.allow_spinning','0')
    session = ort.InferenceSession(str(MODEL / 'model.onnx'), options, providers=['CPUExecutionProvider'])
    return session, Tokenizer.from_file(str(MODEL / 'tokenizer.json'))


def generate(question, excerpt):
    global state
    started = time.perf_counter()
    first = state is None
    if first:
        state = load()
    import numpy as np
    session, tokenizer = state
    prompt = (
        '<|im_start|>system\nSummarize the evidence in one short English sentence. Only use words from the evidence. No explanation.<|im_end|>\n'
        '<|im_start|>user\nQuestion: What happened at the school?\nEvidence: Residents report water entering the school lobby during heavy rain.\nShort answer:<|im_end|>\n'
        '<|im_start|>assistant\nWater is entering the school lobby.<|im_end|>\n'
        '<|im_start|>user\nQuestion: Vehicles stuck\nEvidence: Two cars are stuck near the market due to water on the road.\nShort answer:<|im_end|>\n'
        '<|im_start|>assistant\nTwo cars are stuck near the market.<|im_end|>\n'
        f'<|im_start|>user\nQuestion: {question}\nEvidence: {excerpt}\nShort answer:<|im_end|>\n<|im_start|>assistant\n'
    )
    ids = tokenizer.encode(prompt, add_special_tokens=False).ids
    if len(ids) > 512:
        raise ValueError()
    cache = [np.empty((1,3,0,64), dtype=np.float32)] * 60
    keys = [i.name for i in session.get_inputs()[3:]]
    offset = 0
    tokens = []
    for _ in range(26):
        length = offset + len(ids)
        logits, *cache = session.run(None, {
            'input_ids': np.array([ids], dtype=np.int64),
            'position_ids': np.arange(offset,length,dtype=np.int64)[None,:],
            'attention_mask': np.ones((1,length),dtype=np.int64),
            **dict(zip(keys,cache,strict=True))
        })
        token = int(logits[0,-1].argmax())
        if token == 2:
            break
        tokens.append(token)
        if tokenizer.decode([token]).endswith(('.', '!', '?', '\n')):
            break
        ids = [token]
        offset = length
    return dict(text=tokenizer.decode(tokens).strip(), tokens=len(tokens), first=first,
                ms=round((time.perf_counter()-started)*1000))


class handler(BaseHTTPRequestHandler):
    def reply(self, status, data=None):
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','private, no-store')
        self.end_headers()
        self.wfile.write(json.dumps(data or {}).encode())

    def do_POST(self):
        auth = self.headers.get('Authorization','')
        try:
            allowed = auth.startswith('Bearer ') and authority(auth[7:])
        except Exception:
            allowed = False
        if not allowed:
            return self.reply(403)
        try:
            size = int(self.headers.get('Content-Length','0'))
            if not 0 < size <= 2048:
                return self.reply(413)
            body = json.loads(self.rfile.read(size))
            question, excerpt = body['question'], body['excerpt']
            for value,limit in [(question,240),(excerpt,220)]:
                if not isinstance(value,str) or not 0 < len(value.strip()) <= limit or '<' in value or '>' in value:
                    raise ValueError()
        except (KeyError,TypeError,ValueError):
            return self.reply(400)
        if not LOCK.acquire(blocking=False):
            return self.reply(429)
        try:
            result = generate(' '.join(question.split()), ' '.join(excerpt.split()))
        except Exception:
            return self.reply(503)
        finally:
            LOCK.release()
        self.reply(200,result)
