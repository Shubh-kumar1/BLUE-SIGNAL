import hashlib
import os
from pathlib import Path
import tempfile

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
    # Installed wheel contents were SHA-256 checked at build and are shipped
    # with the code. Never download into or modify the installed package.
    if os.getenv("BLUESIGNAL_PACKAGED") == "1":
        from bluesignal_weights import require_bundle, FILES as packaged_files
        if path.name not in packaged_files or path.parent.resolve() != require_bundle():
            raise ValueError("Unexpected packaged model path")
        return str(path)
    if not path.exists():
        import requests
        partial = path.with_suffix(f".{os.getpid()}.part")
        part = "onnx/" if name.endswith(".onnx") else ""
        url = f"https://huggingface.co/Xenova/{model}/resolve/{REVISIONS[model]}/{part}{name}"
        with requests.get(url, stream=True, timeout=(10, 45)) as response:
            response.raise_for_status()
            with partial.open("wb") as output:
                for chunk in response.iter_content(256 * 1024):
                    output.write(chunk)
        partial.replace(path)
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

