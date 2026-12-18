"""Build the deployment wheel using the same pinned URLs and hashes as inference."""
import os
from pathlib import Path
import shutil
import sys
import time

from setuptools import setup
from setuptools.command.build_py import build_py


class BuildWeights(build_py):
    def run(self):
        super().run()
        dest = Path(self.build_lib) / "bluesignal_weights"
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from bluesignal_weights import FILES
        (dest / "schema_head.txt").unlink(missing_ok=True)
        for name in FILES:
            (dest / name).unlink(missing_ok=True)
        if os.getenv("RENDER") != "true" and os.getenv("BLUESIGNAL_BUNDLE") != "1":
            return
        from alembic.script import ScriptDirectory
        head = ScriptDirectory(str(Path(__file__).resolve().parents[1] / "alembic")).get_current_head()
        if not head:
            raise RuntimeError("Missing Alembic head")
        (dest / "schema_head.txt").write_text(head, encoding="utf8")
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app" / "services"))
        import cpu_inference_assets as cpu
        import embed_assets as embed
        import requests
        for get, args in [(cpu.asset, (cpu.TEXT, "tokenizer.json")),
                          (cpu.asset, (cpu.TEXT, "model_quantized.onnx")),
                          (cpu.asset, (cpu.CLIP, "vision_model_quantized.onnx")),
                          *((embed.asset, (name,)) for name in embed.FILES)]:
            for attempt in range(3):
                try:
                    asset = Path(get(*args))
                    break
                except (requests.RequestException, ValueError):
                    if attempt == 2:
                        raise
                    time.sleep(2 ** attempt)
            shutil.copyfile(asset, dest / asset.name)
        if not all((dest / name).is_file() for name in FILES):
            raise RuntimeError("Unexpected model manifest")


setup(cmdclass={"build_py": BuildWeights})
