"""Optional deployment assets, installed with the service."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = ("distilbert-base-uncased-mnli_tokenizer.json",
         "distilbert-base-uncased-mnli_model_quantized.onnx",
         "clip-vit-base-patch32_vision_model_quantized.onnx",
         "multilingual_sp.model",
         "paraphrase-multilingual-MiniLM-L12-v2_model_quantized.onnx")


def installed():
    return all((ROOT / name).is_file() for name in FILES)


def require_bundle():
    if not installed():
        raise RuntimeError("Model package incomplete. Rebuild with BLUESIGNAL_BUNDLE=1")
    return ROOT
