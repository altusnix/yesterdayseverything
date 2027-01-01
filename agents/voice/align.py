"""Finds when each word is said, and what was skipped or added. Reads a job file: [{"wav", "text", "out"}].

It lines the audio up with the words we know were asked for, then compares those with the letters it hears.
"""
import difflib
import json
import os
import re
import sys
import warnings

warnings.filterwarnings("ignore")
import soundfile as sf
import torch
import torchaudio.functional as F
from torchaudio.pipelines import WAV2VEC2_ASR_BASE_960H as BUNDLE

FOLDER = os.path.join(os.environ["HF_HOME"], "aligner")
if not os.path.exists(os.path.join(FOLDER, BUNDLE._path)):
    sys.exit(f"The speech aligner isn't in {FOLDER}")  # never download it from here
LABELS = BUNDLE.get_labels()
IDS = {c: i for i, c in enumerate(LABELS)}
MISSED = 4  # letters in a row that are missing or extra. Fewer than that is usually just an accent
RATE = 16000

model = BUNDLE.get_model(dl_kwargs={"model_dir": FOLDER, "progress": False}).eval()


def letters(word):
    return re.sub(r"[^A-Z']", "", word.upper().replace("’", "'"))


def heard(scores):
    ids = torch.unique_consecutive(scores.argmax(-1)[0]).tolist()
    return "".join(LABELS[i] for i in ids if LABELS[i] != "-").replace("|", " ").strip()


def wrong(asked, got):
    """The first stretch of letters that was skipped or added, or None."""
    a, b = "".join(map(letters, asked)), got.replace(" ", "")
    for tag, i, j, k, m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if (j - i) - (m - k) >= MISSED:
            return f"“{a[i:j].lower()}” may be missing"
        if (m - k) - (j - i) >= MISSED:
            return f"“{b[k:m].lower()}” may be extra"
    return None


def align(wav, text):
    sound, rate = sf.read(wav, dtype="float32")
    wave = F.resample(torch.from_numpy(sound)[None], rate, RATE)
    with torch.inference_mode():
        scores = torch.log_softmax(model(wave)[0], -1)
    asked = [w for w in text.split() if letters(w)]
    target = [IDS[c] for c in "|".join(map(letters, asked))]
    path, probs = F.forced_align(scores, torch.tensor([target], dtype=torch.int32), blank=0)
    spans = F.merge_tokens(path[0], probs[0].exp())
    step = wave.shape[1] / scores.shape[1] / RATE
    words, at = [], 0
    for w in asked:
        mine = spans[at:at + len(letters(w))]
        at += len(mine) + 1  # the bar between words
        words.append({"text": w, "start": round(mine[0].start * step, 3), "end": round(mine[-1].end * step, 3)})
    got = heard(scores)
    return {"words": words, "heard": got, "wrong": wrong(asked, got)}


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as f:
        for job in json.load(f):
            try:
                result = align(job["wav"], job["text"])
            except (RuntimeError, IndexError) as e:  # too short to hold the words
                result = {"words": [], "heard": "", "wrong": f"couldn't be lined up ({e})"}
            with open(job["out"], "w", encoding="utf-8") as out:
                json.dump(result, out)
