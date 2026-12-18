import hashlib
import os
from pathlib import Path
import tempfile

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
        with requests.get("https://huggingface.co/" + source, timeout=(10, 60), stream=True) as response:
            response.raise_for_status()
            with partial.open("wb") as out:
                for part in response.iter_content(262144):
                    out.write(part)
        partial.replace(path)
    with path.open("rb") as data:
        if hashlib.file_digest(data, "sha256").hexdigest() != digest:
            path.unlink()
            raise ValueError("Unexpected embedding asset")
    return str(path)

