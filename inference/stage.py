"""Assemble a standalone uv project outside git for neon functions deploy."""

from pathlib import Path
import hashlib
import shutil
import sys

src = Path(__file__).resolve().parent
backend = src.parent / "backend"
services = backend / "app" / "services"
sys.path.insert(0, str(services))
import cpu_inference_assets as cpu
import embed_assets as embed

dest = Path(sys.argv[1])
dest.mkdir(exist_ok=False, parents=True)
for file in ("main.py", "workflow.py", "pyproject.toml", "uv.lock"):
    shutil.copyfile(src / file, dest / file)
for file in (
    "cpu_inference.py",
    "cpu_inference_assets.py",
    "embed.py",
    "embed_assets.py",
    "clip_prompts.npy",
    "text_rules.json",
    "text_review.py",
    "graph_core.py",
):
    shutil.copyfile(services / file, dest / file)
for file in ("login-public.pem", "matching.py"):
    shutil.copyfile(backend / "app" / file, dest / file)
assets = dest / "bluesignal_weights"
assets.mkdir()
index_only = "--index" in sys.argv
if index_only:
    (dest / "index.flag").touch()
names = []
for file in [
    cpu.asset(cpu.TEXT, "tokenizer.json"),
    cpu.asset(cpu.TEXT, "model_quantized.onnx"),
    cpu.asset(cpu.CLIP, "vision_model_quantized.onnx"),
    *(embed.asset(k) for k in embed.FILES),
]:
    if (Path(file).name in embed.FILES) == index_only:
        shutil.copy(file, assets)
        names.append(Path(file).name)
bundle = (backend / "model_bundle" / "bluesignal_weights" / "__init__.py").read_text()
(assets / "__init__.py").write_text(
    bundle[: bundle.index("FILES =")]
    + "FILES = "
    + repr(tuple(names))
    + "\n"
    + bundle[bundle.index("def installed") :]
)
if "--benchmark" in sys.argv:
    key = sys.stdin.buffer.read().strip()
    if len(key) < 32:
        raise ValueError("Missing private benchmark token")
    (dest / "benchmark.sha256").write_text(
        hashlib.sha256(key).hexdigest(), encoding="ascii"
    )
