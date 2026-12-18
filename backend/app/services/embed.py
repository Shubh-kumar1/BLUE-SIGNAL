"""Single-process batch encoder. Inputs arrive through stdin, never URLs."""
import json
import os
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort
import sentencepiece as sp

if __package__:
    from .embed_assets import NAME, asset
else:
    from embed_assets import NAME, asset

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
