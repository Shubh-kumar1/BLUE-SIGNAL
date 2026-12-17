"""Single-process batch encoder. Inputs arrive through stdin, never URLs."""
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile

import numpy as np
import onnxruntime as ort
import sentencepiece as sp

NAME = "paraphrase-multilingual-MiniLM-L12-v2"
FILES = {
    "multilingual_sp.model": (
        f"sentence-transformers/{NAME}/resolve/e8f8c211226b894fcb81acc59f3b34ba3efd5f42/sentencepiece.bpe.model",
        "cfc8146abe2a0488e9e2a0c56de7952f7c11ab059eca145a0a727afce0db2865"),
    NAME + "_model_quantized.onnx": (
        f"Xenova/{NAME}/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/onnx/model_quantized.onnx",
        "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc")
}


def asset(name):
    directory = Path(os.getenv("AI_CACHE_DIR", Path(tempfile.gettempdir()) / "blue-models"))
    directory.mkdir(exist_ok=True, parents=True)
    path = directory / name
    source, digest = FILES[name]
    if not path.exists():
        import requests
        with requests.get("https://huggingface.co/" + source, timeout=(10, 60), stream=True) as response:
            response.raise_for_status()
            with path.with_suffix(".partial").open("wb") as out:
                for part in response.iter_content(262144):
                    out.write(part)
        path.with_suffix(".partial").replace(path)
    with path.open("rb") as data:
        if hashlib.file_digest(data, "sha256").hexdigest() != digest:
            path.unlink()
            raise ValueError("Unexpected embedding asset")
    return str(path)


def encode(texts):
    tok = sp.SentencePieceProcessor(model_file=asset("multilingual_sp.model"))
    # XLM-R reserves 0/2 for sequence boundaries and 3 for unknown.
    tokens = [[0] + [i+1 if i else 3 for i in tok.encode(s)[:126]] + [2] for s in texts]
    del tok
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    opts.add_session_config_entry("session.disable_prepacking", "1")
    model = ort.InferenceSession(asset(NAME + "_model_quantized.onnx"), opts,
                                 providers=["CPUExecutionProvider"])
    output = []
    for sequence in tokens:
        ids = np.array([sequence], dtype=np.int64)
        hidden = model.run(None, {"input_ids": ids, "attention_mask": np.ones_like(ids),
                                  "token_type_ids": np.zeros_like(ids)})[0]
        vector = hidden[0].mean(axis=0)
        output.append((vector / np.linalg.norm(vector)).tolist())
    return output


if __name__ == "__main__":
    print(json.dumps(encode(json.load(sys.stdin.buffer)), allow_nan=False))
