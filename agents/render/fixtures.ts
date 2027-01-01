import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dataFolder, finishedConcept, writeConcept } from "../../skills/concept-collector/scripts/fixtures.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import type { Studio } from "../../render/src/draw.ts";
import type { Cut } from "../../render/src/types.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { sha256, writeProduction } from "../shared/production.ts";
import { approveStoryboard, storyboard } from "../timeline/storyboard.ts";
import type { Shot } from "../timeline/storyboard.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { narrate } from "../voice/index.ts";
import { writeWav } from "../voice/wav.ts";
import { render } from "./index.ts";
import type { RenderOptions } from "./index.ts";

// A made-up episode, a made-up brand kit and a stand-in for the browser, all in a temporary folder.
export const SLUG = "a-made-up-house";
const SCRIPT = "## Cold open\n\nThe house came by train [S1]. It was built in 1920 [S1].\n\n## Chapter 1: The plan\n\nTwo people drew it [S2] [S3].\n\n## Short 1\n\nIt came by train [S1].\n";
export const SHOTS: Shot[] = [
  { type: "photo", lines: [1, 1], asset: 1, why: "The house" },
  { type: "timeline", lines: [2, 2], text: ["Built in 1920"], source: "S1", why: "The year" },
  { type: "opening", why: "After the cold open" },
  { type: "chapter", text: ["The plan"], why: "New part" },
  { type: "film", lines: [3, 3], asset: 2, start: 1, why: "The plan" },
  { type: "photo", lines: [4, 4], asset: 1, why: "The house" },
];
export const ff = (...args: string[]) => execFileSync(ffmpeg(), ["-v", "error", "-y", ...args]);
const color = (out: string, size: string, seconds: number, c = "0x1e2a72") => ff("-f", "lavfi", "-i", `color=${c}:s=${size}:r=30:d=${seconds}`, "-pix_fmt", "yuv420p", "-preset", "ultrafast", out);
export let root = "", data = "", here = "", drawn: Cut[] = [];
export const studio = async (): Promise<Studio> => ({
  film: async (cut, out) => { drawn.push(cut); color(out, `${cut.width}x${cut.height}`, cut.frames / 30); },
  still: async (_, __, out) => writeFileSync(out, "x"),
  close: async () => {},
});
export const go = (more: RenderOptions = {}) => { drawn = []; return render(root, SLUG, { look: "navy", data, cache: join(root, "cache"), kit: join(root, "kit"), studio, ...more }); };

export function setUp(): void {
  root = mkdtempSync(join(tmpdir(), "render-"));
  data = dataFolder();
  writeConcept(data, finishedConcept());
  here = join(root, "episodes", SLUG);
  const assets = join(root, "kit/assets/Navy-and-coral");
  for (const dir of [join(here, "assets"), assets, join(root, "kit/fonts")]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, "kit/tokens.css"), 'src: url("fonts/a.woff2")');
  color(join(assets, "navy-opening.mp4"), "320x180", 2);
  ff("-f", "lavfi", "-i", "color=red:s=320x180", "-frames:v", "1", join(assets, "navy-endscreen.jpg"));
  writeFileSync(join(here, "script.md"), SCRIPT);
  mkdirSync(join(root, "backlog"));
  writeFileSync(join(root, "backlog/backlog.csv"), "id,series,title,status,notes\n1,Homes,A made-up house,script_approved,\n");
  writeJson(here, "status.json", { id: "1", slug: SLUG, title: "A made-up house", series: "Homes", status: "script_approved", history: [] });
  writeFileSync(join(here, "assets/1.pgm"), "P2\n2 2\n255\n1 0 0 0\n");
  color(join(here, "assets/2.mp4"), "320x180", 6);
  const entry = (file: string) => ({ file, title: file, creator: "", date: "", collection: "Library of Congress", source_url: "https://example.com", rights_statement: "Public domain", on_screen_credit: "Archive photo, Library of Congress", confirmed_by_user: false, ai_generated: false });
  writeJson(here, "rights.json", ["assets/1.pgm", "assets/2.mp4"].map(entry));
  writeJson(here, "assets-review.json", { "assets/1.pgm": { fit: "proves", why: "x" }, "assets/2.mp4": { fit: "scene", why: "x" } });
  writeProduction(root, SLUG, { concept: SLUG, link: "", script: { sha256: sha256(SCRIPT), approvedOn: "", approval: 1, said: "" }, confirmedAssets: [], stages: {}, approvals: { storyboard: null, video: null } });
  const options = { data, cache: join(root, "cache") };
  assert.deepEqual(storyboard(root, SLUG, SHOTS, { ...options, look: "navy" }).problems, []);
  approveStoryboard(root, SLUG, "yes", options);
  narrate(root, SLUG, {
    draft: true, cache: options.cache,
    speak: (job) => { for (const { text, out } of job.lines) writeWav(out, { rate: 24000, samples: Int16Array.from({ length: Math.round((text.split(" ").length / 2.5) * 24000) }, (_, i) => 8000 * Math.sin(i / 20)) }); },
    align: (list) => { for (const job of list) writeFileSync(job.out, JSON.stringify({ wrong: null, words: job.text.split(" ").map((text, i) => ({ text, start: i / 2.5, end: (i + 0.9) / 2.5 })) })); },
  });
}
export const timeline = () => JSON.parse(readFileSync(join(here, "timeline.json"), "utf8")) as VideoTimeline[];
