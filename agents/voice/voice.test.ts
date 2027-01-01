import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { readProduction, sha256, writeProduction } from "../shared/production.ts";
import { narrate, scriptWords } from "./index.ts";
import type { AlignJob, Job, NarrateOptions } from "./index.ts";
import { say } from "./say.ts";
import { readWav, trim, writeWav } from "./wav.ts";

test("numbers, dates and money are spelled out for the voice", () => {
  for (const [text, spoken] of [
    ["In 1905 and 1920.", "In nineteen oh five and nineteen twenty."], ["the 1960s", "the nineteen sixties"], ["2006 or 2026", "two thousand six or twenty twenty-six"],
    ["$1.50 each", "one dollar and fifty cents each"], ["$2.5 million", "two point five million dollars"], ["$300", "three hundred dollars"], ["1,200 people", "one thousand two hundred people"],
    ["the 21st try", "the twenty-first try"], ["40%", "forty percent"], ["1934–1947", "nineteen thirty-four to nineteen forty-seven"], ["He's 24.", "He's twenty-four."], ["1900", "nineteen hundred"], ["the 12th", "the twelfth"],
  ] as const) assert.equal(say(text), spoken);
  assert.equal(say("Zed met Zedder.", { Zed: "zeed" }), "zeed met Zedder.");
});

test("a WAV reads back the same, and only the quiet ends are cut", () => {
  const file = join(mkdtempSync(join(tmpdir(), "wav-")), "a.wav");
  const samples = new Int16Array(1000).fill(5000, 400, 600);
  writeWav(file, { rate: 1000, samples });
  assert.deepEqual(readWav(file), { rate: 1000, samples });
  assert.equal(trim({ rate: 1000, samples }).samples.length, 320);
  assert.equal(trim({ rate: 1000, samples: new Int16Array(50) }).samples.length, 0);
});

const SLUG = "made-up";
const SCRIPT = "## Cold open\n\nThe house came by train [S1]. It was built in 1920 [S1].\n\n## Chapter 1\n\nThe house came by train.\n\n## Short 1\n\nIt came by train.\n";
let root = "", jobs: Job[] = [];
/** Stands in for Chatterbox: a tone about as long as the words would take. */
const speak = (seconds = (text: string, _seed: number) => text.split(" ").length / 2.5) => (job: Job) => {
  jobs.push(job);
  for (const { text, seed, out } of job.lines) writeWav(out, { rate: 24000, samples: Int16Array.from({ length: Math.round(seconds(text, seed) * 24000) }, (_, i) => 8000 * Math.sin(i / 20)) });
};
/** Stands in for the aligner: words spread evenly, and a planted fault. */
const align = (wrong: (job: AlignJob) => string | null = () => null) => (list: AlignJob[]) => {
  for (const job of list) writeFileSync(job.out, JSON.stringify({ wrong: wrong(job), words: job.text.split(" ").map((text, i) => ({ text, start: i / 2.5, end: (i + 0.9) / 2.5 })) }));
};
const run = (more: NarrateOptions = {}) => narrate(root, SLUG, { draft: true, cache: join(root, "cache"), voice: undefined, speak: speak(), align: align(), ...more });
const approve = (storyboard = true) => writeProduction(root, SLUG, {
  concept: SLUG, link: "", script: { sha256: sha256(SCRIPT), approvedOn: "", approval: 1, said: "" }, confirmedAssets: [], stages: {}, approvals: { storyboard: storyboard ? { said: "yes", date: "" } : null, video: null },
});
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "voice-"));
  jobs = [];
  delete process.env.VOICE_SAMPLE_PATH;
  mkdirSync(join(root, "episodes", SLUG), { recursive: true });
  writeFileSync(join(root, "episodes", SLUG, "script.md"), SCRIPT);
  approve();
});

test("each line gets one take and its times, and a second run makes nothing new", () => {
  const first = run();
  assert.deepEqual([first.made, first.suspect.length, jobs[0]!.lines[1]!.text], [3, 0, "It was built in nineteen twenty."]);
  const { lines, audio } = first.timings.videos.Video!;
  assert.deepEqual(lines.map((l) => [l.n, l.text]), [[1, "The house came by train."], [2, "It was built in 1920."], [3, "The house came by train."]]);
  assert.ok(Math.abs(lines[1]!.start - lines[0]!.end - 0.35) < 0.001 && Math.abs(lines[2]!.start - lines[1]!.end - 1.1) < 0.001);
  assert.deepEqual([lines[1]!.words.at(-1)!.text, lines[1]!.words.length], ["1920.", 5]);
  assert.ok(lines[1]!.words[0]!.start >= lines[1]!.start - 0.001);
  assert.equal(first.timings.videos["Short 1"]!.lines[0]!.start, 0);
  const { rate, samples } = readWav(audio);
  assert.ok(Math.abs(samples.length / rate - first.timings.videos.Video!.seconds) < 0.01, "leveling keeps the length");
  assert.ok(existsSync(join(root, "episodes", SLUG, "narration.mp3")) && readProduction(root, SLUG)!.stages.narrate);
  assert.equal(run().made, 0);
});

test("a bad take is tried again, and listed when it never comes right", () => {
  assert.deepEqual([run({ speak: speak((t, seed) => (seed === 1 ? 0.2 : t.split(" ").length / 2.5)) }).suspect, jobs.length], [[], 2]);
  root = mkdtempSync(join(tmpdir(), "voice-"));
  mkdirSync(join(root, "episodes", SLUG), { recursive: true });
  writeFileSync(join(root, "episodes", SLUG, "script.md"), SCRIPT);
  approve();
  assert.match(run({ speak: speak(() => 30) }).suspect[0]!.why, /repeated/);
});

test("a take with a skipped word is tried again", () => {
  assert.equal(run({ align: align((job) => (job.wav.endsWith("-1.wav") ? "“train” may be missing" : null)) }).suspect.length, 0);
  assert.equal(jobs.length, 2);
});

test("the script's words take the times of what was said", () => {
  const spoken = "In nineteen twenty it cost two dollars, he said.".split(" ").map((text, i) => ({ text, start: i, end: i + 1 }));
  assert.deepEqual(scriptWords("In 1920 it cost $2, he said.", spoken).map((w) => [w.text, w.start, w.end]), [["In", 0, 1], ["1920", 1, 3], ["it", 3, 4], ["cost", 4, 5], ["$2,", 5, 7], ["he", 7, 8], ["said.", 8, 9]]);
  assert.deepEqual(scriptWords("Two in 1905", [{ text: "Two", start: 0, end: 1 }, { text: "in", start: 1, end: 2 }, { text: "nineteen", start: 2, end: 3 }, { text: "five", start: 3, end: 4 }]).at(-1), { text: "1905", start: 2, end: 4 });
});

test("it stops without an approved storyboard, a voice or the approved script", () => {
  assert.throws(() => run({ draft: false }), /no recording/);
  assert.throws(() => run({ draft: false, voice: join(root, "none.wav") }), /isn't there/);
  approve(false);
  assert.throws(() => run(), /hasn't approved the storyboard/);
  const sample = run({ lines: [2, 2] });
  assert.equal(sample.timings.videos.Video!.lines.length, 1);
  assert.ok(!existsSync(join(root, "episodes", SLUG, "timings.json")), "a sample isn't the narration");
  approve();
  writeFileSync(join(root, "episodes", SLUG, "script.md"), readFileSync(join(root, "episodes", SLUG, "script.md"), "utf8") + "More.\n");
  assert.throws(() => run(), /script has changed/);
});
