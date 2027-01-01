import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ASSETS, check, start } from "../../../agents/intake/index.ts";
import type { Checked, Started } from "../../../agents/intake/index.ts";
import { CACHE, FITS, reviewAssets } from "../../../agents/intake/review.ts";
import type { Mark, Review } from "../../../agents/intake/review.ts";
import { credits } from "../../../agents/metadata/credits.ts";
import { defineAgent } from "../../../agents/shared/agent.ts";
import { ROOT, loadEnv } from "../../../agents/shared/env.ts";
import { episodeDir } from "../../../agents/shared/episode.ts";
import { approveStoryboard, numberLines, storyboard } from "../../../agents/timeline/storyboard.ts";
import { render } from "../../../agents/render/index.ts";
import type { Rendered, RenderOptions } from "../../../agents/render/index.ts";
import { narrate } from "../../../agents/voice/index.ts";
import type { Narrated } from "../../../agents/voice/index.ts";
import type { Shot, Storyboard } from "../../../agents/timeline/storyboard.ts";

const HELP = `Usage: videos <command>

  check "<link>"              show which concept a link points to and the files to read. Changes nothing
  start "<link>" [--confirm "<file>"]...
                              turn the concept into an episode folder. Run it again to pick up new assets
                              --confirm  an unmatched asset Robyn said belongs to this video
  assets <slug> [--marks <file.json>]
                              check every picture against the script, and say what's missing
  lines <slug>                the script as numbered lines, for writing shots
  storyboard <slug> [--shots <file.json>]
                              check the shots, and save them if they pass
  credits <slug>              write the YouTube description with every source and image credit
  approve <slug> storyboard --said "..."
                              record Robyn's yes to the storyboard
  narrate <slug> [--draft] [--lines 1-5]
                              speak the script and time every line. Run it again to finish a stopped run
                              --draft  use the stand-in voice. --lines  try the voice on a few lines
  render <slug> [--stills | --sample] [--look navy|torn|press]
                              build the video and Shorts, then check them. Run it again to redo only what changed
                              --stills  one frame of every shot. --sample  the first minute, and a time estimate

For a practice run, add --root, --data, --assets and --cache with folders to use instead.`;

const list = (title: string, items: readonly string[]) => (items.length ? [`\n${title}`, ...items.map((item) => `- ${item}`)] : []);
const json = <T>(file: string | undefined): T | undefined => (file ? JSON.parse(readFileSync(file, "utf8")) as T : undefined);

function details({ assets, flags }: Pick<Started, "assets" | "flags">): string[] {
  const counts = new Map<string, number>();
  for (const { asset_type: type = "Other" } of assets.use) counts.set(type, (counts.get(type) ?? 0) + 1);
  const types = [...counts].map(([type, count]) => `${type} ${count}`);
  return [
    `Assets it can use: ${assets.use.length}${types.length ? ` (${types.join(", ")})` : ""}`,
    ...list("Refused:", assets.refused.map((r) => `${r.file}: ${r.why}`)),
    ...list("Not matched to any video. Ask Robyn, then add --confirm for each one that belongs here:", assets.unmatched),
    ...list("Fact-check notes, already approved with the script:", flags),
  ];
}

const report = (s: Started): string => [
  `${s.title}\nEpisode: episodes/${s.slug}`, s.changed.length ? `Changed: ${s.changed.join(", ")}` : "Nothing changed", ...details(s),
].join("\n");

const preview = (c: Checked): string => [
  `${c.title}\nPlaylist: ${c.playlist}\nConcept: ${c.page}\nScript: ${c.scriptPage}\nScript approved ${c.approvedOn}`,
  `${c.started ? "Already started" : "Not started yet"}\nRead: ${c.files.concept}\nRead: ${c.files.script}`, ...details(c),
].join("\n");

function assetReport({ title, items, wanted, parts, page, waiting }: Review): string {
  const count = (fit: string) => items.filter((i) => i.mark?.fit === fit).length;
  return [
    `${title}: ${items.length} assets\n${Object.entries(FITS).map(([fit, name]) => `${name}: ${count(fit)}`).join(". ")}`,
    waiting.length ? `Do we have everything? Not yet: ${waiting.join("; ")}` : "Do we have everything? Yes",
    ...list("Asset list:", wanted.map((w) => `${w.term}: ${w.found.length ? `No. ${w.found.join(", ")}` : `MISSING. ${w.shows}`}`)),
    ...list("Each part of the script:", parts.map((p) => `${p.name}: ${p.proves} prove it, ${p.scene} set the scene`)),
    ...list("Check these:", items.filter((i) => i.mark?.fit !== "off" && i.problems.length).map((i) => `No. ${i.n}: ${i.problems.join(". ")}`)),
    ...list("Look at these, then save marks:", items.filter((i) => !i.mark).map((i) => `No. ${i.n}: ${i.entry.title.slice(0, 90)}${i.thumb ? ` (${i.thumb})` : ""}`)),
    `\nPage: ${page}`,
  ].join("\n");
}

const boardReport = ({ title, shots, problems, gaps, page }: Storyboard, saving: boolean): string => [
  `${title}: ${shots.length} shots, ${gaps.length} gaps`,
  problems.length ? `${saving ? "Not saved. " : ""}${problems.length} to fix` : "Passes its checks",
  ...list("Fix these:", problems), ...list("Gaps:", gaps.map((g) => `Lines ${g.lines?.join(" to ")}: ${g.need} Search: ${g.search}`)),
  ...(problems.length ? [] : [`\nPage: ${page}`]),
].join("\n");

function voiceReport({ made, reused, draft, suspect, timings, listen }: Narrated): string {
  const length = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  return [
    `${draft ? "Draft voice, not Robyn's. " : ""}${made} takes made, ${reused} already there`,
    ...Object.entries(timings.videos).map(([name, v]) => `${name}: ${length(v.seconds)}, ${v.lines.length} lines`),
    ...list("Listen to these, they may be wrong:", suspect.map((s) => `Line ${s.n}: ${s.text} (${s.why})`)), ...list("Listen:", listen),
  ].join("\n");
}

function renderReport({ files, problems, draft, look, made, reused, seconds, speed }: Rendered, mode: RenderOptions["mode"]): string {
  const minutes = (s: number) => (s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`);
  return [
    `${draft ? "Draft voice, not Robyn's. " : ""}Look: ${look}. Length with Shorts: ${minutes(seconds)}`,
    ...(mode === "stills" ? [`${files.length - 1} shots drawn`] : [`${made} parts drawn, ${reused} already there`]),
    ...(mode === "sample" && speed ? [`The whole thing should take about ${minutes(seconds * speed)} to draw`] : []),
    ...(mode === "full" ? [problems.length ? `${problems.length} to fix` : "Passes its checks"] : []),
    ...list("Fix these:", problems), ...list("Files:", files),
  ].join("\n");
}

/** Everything that works on a started episode goes through here, so the pipeline switch and status are always checked. */
const forEpisode = (name: string, slug: string, root: string, run: () => void | Promise<void>) => defineAgent({ name, needs: "script_approved", run: async () => run() })(slug, root);

try {
  const { positionals: [command, first = "", second = ""], values } = parseArgs({
    allowPositionals: true,
    options: {
      said: { type: "string", default: "" }, confirm: { type: "string", multiple: true, default: [] }, marks: { type: "string" }, draft: { type: "boolean", default: false }, lines: { type: "string" }, shots: { type: "string" }, stills: { type: "boolean", default: false }, sample: { type: "boolean", default: false }, look: { type: "string" },
      root: { type: "string", default: ROOT }, data: { type: "string" }, assets: { type: "string", default: ASSETS }, cache: { type: "string", default: CACHE },
    },
  });
  loadEnv();
  const { root, data, cache } = values;
  const jobs: Record<string, () => unknown> = {
    check: () => console.log(preview(check(first, root, values))),
    start: async () => console.log(report(await start(first, root, values))),
    assets: () => forEpisode("assets", first, root, () => console.log(assetReport(reviewAssets(root, first, { marks: json<Record<string, Mark>>(values.marks), data, cache })))),
    lines: () => {
      let section = "";
      for (const l of numberLines(readFileSync(`${episodeDir(root, first)}/script.md`, "utf8"))) {
        if (l.section !== section) console.log(`\n## ${section = l.section}`);
        console.log(`${l.n}. (${l.seconds.toFixed(1)}s) ${l.text}`);
      }
    },
    storyboard: () => forEpisode("storyboard", first, root, () => {
      const board = storyboard(root, first, json<Shot[]>(values.shots), { data, cache });
      console.log(boardReport(board, !!values.shots));
      if (board.problems.length) process.exitCode = 1;
    }),
    credits: () => forEpisode("credits", first, root, () => {
      const c = credits(root, first, { data });
      console.log([`${c.bytes} of 5000 bytes. ${c.required} licensed credits, ${c.others} others`, ...(c.shortened ? ["Too long with every credit, so the unlicensed ones are named by collection. credits.md has them all"] : []),
        ...list("Check these:", c.problems), ...list("Files:", c.files)].join("\n"));
    }),
    narrate: () => forEpisode("narrate", first, root, () => {
      const range = /^(\d+)(?:-(\d+))?$/.exec(values.lines ?? "");
      if (values.lines && !range) throw new Error("--lines takes a number or a range, such as 1-5");
      console.log(voiceReport(narrate(root, first, { draft: values.draft, cache, lines: range ? [Number(range[1]), Number(range[2] ?? range[1])] : undefined })));
    }),
    render: () => forEpisode("render", first, root, async () => {
      const mode = values.stills ? "stills" : values.sample ? "sample" : "full";
      const made = await render(root, first, { mode, look: values.look as RenderOptions["look"], data, cache, log: console.log });
      console.log(renderReport(made, mode));
      if (made.problems.length) process.exitCode = 1;
    }),
    approve: () => {
      if (second !== "storyboard") throw new Error(HELP);
      return forEpisode("approve", first, root, () => { approveStoryboard(root, first, values.said, { data, cache }); console.log("Recorded Robyn's approval of the storyboard"); });
    },
  };
  const job = command && Object.hasOwn(jobs, command) ? jobs[command] : undefined;
  if (!job || !first) throw new Error(HELP);
  await job();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
