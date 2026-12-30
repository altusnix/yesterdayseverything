"""Speaks lines with Chatterbox. Reads a job file: {"voice": path or null, "settings": {...}, "lines": [{"text", "seed", "out"}]}.

The model loads once, and each line is saved as soon as it's made, so a stopped run picks up where it left off.
"""
import json
import os
import sys
import warnings

warnings.filterwarnings("ignore")
os.environ["HF_HUB_OFFLINE"] = "1"  # never download a model from here

import soundfile as sf
import torch
from chatterbox.tts import ChatterboxTTS

with open(sys.argv[1], encoding="utf-8") as f:
    job = json.load(f)
model = ChatterboxTTS.from_pretrained("mps" if torch.backends.mps.is_available() else "cpu")
if job["voice"]:
    model.prepare_conditionals(job["voice"], exaggeration=job["settings"]["exaggeration"])
for i, line in enumerate(job["lines"], 1):
    torch.manual_seed(line["seed"])
    wav = model.generate(line["text"], **job["settings"]).squeeze(0).cpu().numpy()
    part = line["out"] + ".part"
    sf.write(part, wav, model.sr, format="WAV", subtype="PCM_16")
    os.replace(part, line["out"])
    print(f"Spoken {i} of {len(job['lines'])}", flush=True)
