import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readWav, writeWav } from "../voice/wav.ts";
import { captions, layAudio, lookFor, srt } from "./timeline.ts";

const words = (text: string, gap = 0) => text.split(" ").map((t, i) => ({ text: t, start: i * (0.3 + gap), end: i * (0.3 + gap) + 0.28 }));
const frame = (s: number) => Math.round(s * 30);

test("captions break at sentences, stay short and never overlap", () => {
  const text = "The house came by train. It was built in 1920, and two people who never met each other each said that they had drawn the plan themselves before anyone else.";
  const list = captions(words(text), frame, 32);
  assert.equal(list.map((c) => c.text).join(" "), text);
  assert.equal(list[0]!.text, "The house came by train.");
  assert.ok(list.every((c, i) => c.text.length <= 64 && c.to > c.from && (!i || c.from >= list[i - 1]!.to)));
  assert.ok(captions(words("One. Two.", 3), frame, 32)[0]!.to < frame(2), "a caption leaves during a long pause");
});

test("subtitle files use the standard times", () => {
  assert.equal(srt([{ from: 0, to: 45, text: "Hi" }, { from: 30 * 3661, to: 30 * 3662, text: "Bye" }]), "1\n00:00:00,000 --> 00:00:01,500\nHi\n\n2\n01:01:01,000 --> 01:01:02,000\nBye\n");
});

test("quiet is added under cards, and the voice moves along with it", () => {
  const dir = mkdtempSync(join(tmpdir(), "audio-"));
  writeWav(join(dir, "in.wav"), { rate: 1000, samples: new Int16Array(3000).fill(1, 0, 1000).fill(2, 1000) });
  layAudio(join(dir, "in.wav"), [{ from: 0, to: 1, hold: 0 }, { from: 1, to: 1, hold: 2 }, { from: 1, to: 3, hold: 0 }], join(dir, "out.wav"));
  const { samples } = readWav(join(dir, "out.wav"));
  assert.deepEqual([samples.length, samples[999], samples[1000], samples[2999], samples[3000], samples[4999]], [5000, 1, 0, 0, 2, 2]);
});

test("looks come from the brand kit's playlists", () => {
  assert.deepEqual(["Homes", "Disasters", "Places", "Ships"].map(lookFor), ["navy", "torn", "press", undefined]);
});
