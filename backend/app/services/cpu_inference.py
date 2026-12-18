"""Short-lived CPU inference process. Only public weights are downloaded."""
import io
import json
import os
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort

if __package__:
    from .cpu_inference_assets import TEXT, CLIP, TEXT_LABELS, PHOTO_LABELS, PROMPTS, asset
else:
    from cpu_inference_assets import TEXT, CLIP, TEXT_LABELS, PHOTO_LABELS, PROMPTS, asset

def session(model, name):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    opts.add_session_config_entry("session.disable_prepacking", "1")
    return ort.InferenceSession(asset(model, name), opts, providers=["CPUExecutionProvider"])


def unit(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


def build_prompts():
    # Offline build step only. The service never loads the CLIP text encoder.
    from tokenizers import Tokenizer
    tokenizer = Tokenizer.from_file(asset(CLIP, "tokenizer.json"))
    model = session(CLIP, "text_model_quantized.onnx")
    vectors = []
    for label in PHOTO_LABELS:
        ids = tokenizer.encode("This is a photo of " + label).ids
        vectors.append(model.run(None, {"input_ids": np.array([ids], dtype=np.int64)})[0][0])
    np.save(PROMPTS, unit(np.stack(vectors)), allow_pickle=False)


def text_logits(data):
    from tokenizers import Tokenizer
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=1) as pool:
        tokenizer_file = pool.submit(asset, TEXT, "tokenizer.json")
        model = session(TEXT, "model_quantized.onnx")
        tokenizer = Tokenizer.from_file(tokenizer_file.result())
    tokenizer.enable_truncation(max_length=256)
    scores = []
    for label in TEXT_LABELS:
        ids = tokenizer.encode(data.decode("utf8")[:1500], "This report describes " + label + ".").ids
        inputs = np.array([ids], dtype=np.int64)
        logits = model.run(None, {"input_ids": inputs, "attention_mask": np.ones_like(inputs)})[0]
        scores.append(logits[0, 0])  # This checkpoint uses entailment index 0.
    return np.array(scores)


def photo_logits(data):
    from PIL import Image, ImageOps
    with Image.open(io.BytesIO(data)) as image:
        if image.width * image.height > 16000000 or min(image.size) < 1:
            raise ValueError("Image exceeds inference limits")
        image.draft("RGB", (512, 512))
        crop = ImageOps.fit(ImageOps.exif_transpose(image).convert("RGB"), (224, 224),
                            method=Image.Resampling.BICUBIC)
    pixels = np.asarray(crop, dtype=np.float32) / 255
    pixels -= [0.48145466, 0.4578275, 0.40821073]
    pixels /= [0.26862954, 0.26130258, 0.27577711]
    model = session(CLIP, "vision_model_quantized.onnx")
    vector = model.run(None, {"pixel_values": pixels.transpose(2, 0, 1)[None]})[0][0]
    return 100 * (np.load(PROMPTS, allow_pickle=False) @ unit(vector))


def text_scores(data):
    from text_review import review
    values = text_logits(data)
    probs = np.exp(values - values.max())
    return np.array(review(data.decode('utf8')[:1500], probs/probs.sum()))


if __name__ == "__main__":
    if sys.argv[1] == "build-prompts":
        build_prompts()
    else:
        data = sys.stdin.buffer.read()
        if sys.argv[1] == "text":
            labels, probabilities = TEXT_LABELS, text_scores(data)
        else:
            labels, values = PHOTO_LABELS, photo_logits(data)
            probabilities = np.exp(values - values.max())
        print(json.dumps({"label": labels[int(probabilities.argmax())],
                          "score": float(probabilities.max() / probabilities.sum())}, allow_nan=False))
