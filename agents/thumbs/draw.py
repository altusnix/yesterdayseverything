"""Draws thumbnails with the brand kit's own render.py. The kit is only read.

Usage: draw.py <kit folder> <job.json>
"""
import importlib.util
import json
import subprocess
import sys
import types
from pathlib import Path

sys.dont_write_bytecode = True  # never leave files in the brand kit


def unpack(data):
    """The kit's fonts are packed with Brotli, and Node can already unpack that."""
    code = "process.stdout.write(require('zlib').brotliDecompressSync(require('fs').readFileSync(0)))"
    return subprocess.run([job["node"], "-e", code], input=data, stdout=subprocess.PIPE, check=True).stdout


kit = Path(sys.argv[1])
job = json.loads(Path(sys.argv[2]).read_text())
if importlib.util.find_spec("brotli") is None:
    shim = types.ModuleType("brotli")
    shim.decompress = unpack
    sys.modules["brotli"] = shim
spec = importlib.util.spec_from_file_location("kit_render", kit / "render.py")
render = importlib.util.module_from_spec(spec)
spec.loader.exec_module(render)
for t in job["thumbs"]:
    picture = {"obj": t["picture"]} if t["cutout"] else {"pic": t["picture"], "pic_y": t["photoY"]}
    render.save(render.thumb(job["look"], t["word"].upper(), t["small"].upper(), seed=t["seed"], **picture), t["out"])
