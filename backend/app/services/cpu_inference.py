"""Short-lived CPU inference process. Only public weights are downloaded."""
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile

import numpy as np
import onnxruntime as ort

TEXT = "distilbert-base-uncased-mnli"
CLIP = "clip-vit-base-patch32"
REVISIONS = {TEXT: "fddd480db7392a87114a6813c6acb5ede13ff4ee", CLIP: "6b7c523703ae26e39be4b03774966f8571c7f523"}
HASHES = {
    "model_quantized.onnx": "5b7e374d8d1e44149fafa498efe80166f740914b3e53bcfa6115fb3ecaca0945",
    "vision_model_quantized.onnx": "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299",
    "text_model_quantized.onnx": "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
}
TEXT_LABELS = ["flooding or rising water", "drainage or rain concerns", "an unrelated topic"]
PHOTO_LABELS = ["a flooded street or submerged buildings", "a river, lake or sea",
                "a dry street or unrelated scene", "a screenshot, text or document"]
PROMPTS = Path(__file__).with_name("clip_prompts.npy")


def asset(model, name):
    cache = Path(os.environ.get("AI_CACHE_DIR", Path(tempfile.gettempdir()) / "blue-models"))
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / (model + "_" + name)
    if not path.exists():
        import requests
        part = "onnx/" if name.endswith(".onnx") else ""
        url = f"https://huggingface.co/Xenova/{model}/resolve/{REVISIONS[model]}/{part}{name}"
        with requests.get(url, stream=True, timeout=(10, 45)) as response:
            response.raise_for_status()
            with path.with_suffix(".part").open("wb") as output:
                for chunk in response.iter_content(256 * 1024):
                    output.write(chunk)
        path.with_suffix(".part").replace(path)
    if name == "tokenizer.json":
        expected = ("d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66" if model == TEXT
                    else "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd")
    else:
        expected = HASHES[name]
    if expected:
        with path.open("rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() != expected:
                path.unlink()
                raise ValueError("Invalid model checksum")
    return str(path)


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
    tokenizer = Tokenizer.from_file(asset(TEXT, "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256)
    model = session(TEXT, "model_quantized.onnx")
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
