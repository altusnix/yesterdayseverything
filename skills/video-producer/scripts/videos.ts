import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ASSETS, check, start } from "../../../agents/intake/index.ts";
import type { Checked, Started } from "../../../agents/intake/index.ts";
import { CACHE, FITS, reviewAssets } from "../../../agents/intake/review.ts";
import type { Mark, Review } from "../../../agents/intake/review.ts";
import { credits } from "../../../agents/metadata/credits.ts";
import { VIDEOS, approveVideo, packageVideo, saveVideo, videoStatus } from "../../../agents/metadata/package.ts";
import { PARTS, markPart, reopenPart, saveQa } from "../../../agents/metadata/parts.ts";
import type { Part } from "../../../agents/metadata/parts.ts";
import { markUsed, record } from "../../../agents/metadata/record.ts";
import { titles } from "../../../agents/metadata/titles.ts";
import { defineAgent } from "../../../agents/shared/agent.ts";
import { ROOT, loadEnv, pipelineEnabled } from "../../../agents/shared/env.ts";
import { episodeDir } from "../../../agents/shared/episode.ts";
import { approveStoryboard, numberLines, storyboard } from "../../../agents/timeline/storyboard.ts";
import { render } from "../../../agents/render/index.ts";
import type { Rendered, RenderOptions } from "../../../agents/render/index.ts";
import { MUSIC, planMusic, readSound, tracks } from "../../../agents/render/sound.ts";
import type { Cue } from "../../../agents/render/sound.ts";
import { KIT } from "../../../agents/render/index.ts";
import type { Details } from "../../../agents/shared/production.ts";
import { makeThumbs } from "../../../agents/thumbs/make.ts";
import type { Option } from "../../../agents/thumbs/make.ts";
import { narrate } from "../../../agents/voice/index.ts";
import type { Narrated } from "../../../agents/voice/index.ts";
import { rules } from "../../../agents/timeline/edits.ts";
import type { Shot, Storyboard } from "../../../agents/timeline/storyboard.ts";

const HELP = `Usage: videos <command>

  check "<link>"              show which concept a link points to and the files to read. Changes nothing
  start "<link>" [--confirm "<file>"]...
                              turn the concept into an episode folder. Run it again to pick up new assets
                              --confirm  an unmatched asset Robyn said belongs to this video
  assets <slug> [--marks <file.json>]
                              check every picture against the script, and say what's missing
  status <slug>               what's done and what comes next
  titles <slug> [--pick "<title>" --pick "<title>" --pick "<title>" --said "..."]
                              check the approved titles, and save the three Robyn wants to test, main one first
  lines <slug>                the script as numbered lines, for writing shots, with Robyn's rules from past storyboards
  storyboard <slug> [--shots <file.json>] [--look press|navy|torn]
                              check the shots, save them if they pass, and show them on the concept's Storyboard tab
                              --look  change the video's one theme. It's press (Letterpress) unless Robyn says otherwise
  storyboard <slug> [--shots <file.json>] --said "..." [--rule "..." | --only-here] [--replaces 2]
                              save a change Robyn asked for, in Robyn's words
                              --rule  what to do on every storyboard from now on. --only-here  it suits just this one
                              --replaces  the number of an older rule this one takes over from
  credits <slug>              write the YouTube description with every source and image credit
  ready <slug> storyboard|video [--undo]
                              say it needs Robyn's approval, or take that back
  reopen <slug> storyboard|video --why "..."
                              clear an approval so the work can change
  qa <slug> --result pass|fail [--note "..."]...
                              save what video-qa said about this build
  approve <slug> storyboard --said "..."
                              record Robyn's yes to the storyboard
  approve <slug> video --said "..." --thumb 1
                              record Robyn's yes to the finished video and its thumbnail
  narrate <slug> [--draft] [--lines 1-5]
                              speak the script and time every line. Run it again to finish a stopped run
                              --draft  use the stand-in voice. --lines  try the voice on a few lines
  music <slug> [--cues <file.json>]
                              list the music Robyn downloaded, or save where each track starts
  render <slug> [--stills | --rough | --sample]
                              build the video and Shorts, then check them. Run it again to redo only what changed
                              --stills  one frame of every shot. --rough  those frames with the sound, to find slow spots
                              --sample  the first minute, and a time estimate
  thumbs <slug> --options <file.json>
                              make three thumbnails to choose from
  package <slug> [--details <file.json>]
                              write metadata.json and the publishing list, and say what's still missing
  save <slug>                 copy the approved video to the Videos folder. Never replaces a file

For a practice run, add --root, --data, --assets, --cache, --music and --videos with folders to use instead.`;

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
    ...list("Needs more b-roll. Send these to asset-collector:", parts.filter((p) => p.proves + p.scene < p.wanted).map((p) => `${p.name}: has ${p.proves + p.scene} of about ${p.wanted} pictures or clips`)),
    ...list("Check these:", items.filter((i) => i.mark?.fit !== "off" && i.problems.length).map((i) => `No. ${i.n}: ${i.problems.join(". ")}`)),
    ...list("Look at these, then save marks:", items.filter((i) => !i.mark).map((i) => `No. ${i.n}: ${i.entry.title.slice(0, 90)}${i.thumb ? ` (${i.thumb})` : ""}`)),
    `\nPage: ${page}`,
  ].join("\n");
}

const standing = (root: string, title: string) => list(title, rules(root).map((r) => `${r.n}. ${r.rule} (“${r.said}”)`));
const boardReport = ({ title, shots, problems, notes, gaps, changes, tab, look }: Storyboard, saving: boolean, root: string): string => [
  `${title}: ${shots.length} shots, ${gaps.length} gaps. Theme: ${look}`,
  problems.length ? `${saving ? "Not saved. " : ""}${problems.length} to fix` : "Passes its checks",
  ...list("Fix these:", problems), ...list("Changed:", changes), ...list("Too much like a recent video:", notes), ...standing(root, "Check it against Robyn's rules:"), ...list("Gaps:", gaps.map((g) => `Lines ${g.lines?.join(" to ")}: ${g.need} Search: ${g.search}`)),
  ...(problems.length ? [] : [`\nStoryboard tab: http://localhost:8796/${tab}`]),
].join("\n");

function voiceReport({ made, reused, draft, suspect, timings, listen }: Narrated): string {
  const length = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  return [
    `${draft ? "Draft voice, not Robyn's. " : ""}${made} takes made, ${reused} already there`,
    ...Object.entries(timings.videos).map(([name, v]) => `${name}: ${length(v.seconds)}, ${v.lines.length} lines`),
    ...list("Listen to these, they may be wrong:", suspect.map((s) => `Line ${s.n}: ${s.text} (${s.why})`)), ...list("Listen:", listen),
  ].join("\n");
}

function renderReport({ files, problems, notes, draft, look, made, reused, seconds, speed }: Rendered, mode: RenderOptions["mode"]): string {
  const minutes = (s: number) => (s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`);
  return [
    `${draft ? "Draft voice, not Robyn's. " : ""}Look: ${look}. Length with Shorts: ${minutes(seconds)}`,
    ...(mode === "stills" ? [`${files.length - 1} shots drawn`] : mode === "rough" ? [notes.length ? `${notes.length} slow or rushed spots` : "No slow spots found"] : [`${made} parts drawn, ${reused} already there`]),
    ...(mode === "sample" && speed ? [`The whole thing should take about ${minutes(seconds * speed)} to draw`] : []),
    ...(mode === "full" ? [problems.length ? `${problems.length} to fix` : "Passes its checks"] : []),
    ...list("Fix these:", problems), ...list("Worth a look:", notes), ...list("Files:", files),
  ].join("\n");
}

/** Everything that works on a started episode goes through here, so the pipeline switch and status are always checked. */
const forEpisode = (name: string, slug: string, root: string, run: () => void | Promise<void>) => defineAgent({ name, needs: "script_approved", run: async () => run() })(slug, root);

const length = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const quoted = (said: string) => `“${said}”`;
/** These only look, so they leave no record. */
const READS = ["check", "lines", "status"];
/** Keeps the video's page up to date. A problem here never undoes the work it's logging. */
function log(...args: Parameters<typeof record>): void {
  try { record(...args); } catch (error) { console.error(`The work is saved, but it isn't on the concept's page: ${error instanceof Error ? error.message : error}`); }
}

try {
  const { positionals: [command, first = "", second = ""], values } = parseArgs({
    allowPositionals: true,
    options: {
      why: { type: "string", default: "" }, undo: { type: "boolean", default: false }, result: { type: "string" }, note: { type: "string", multiple: true, default: [] },
      said: { type: "string", default: "" }, confirm: { type: "string", multiple: true, default: [] }, marks: { type: "string" }, draft: { type: "boolean", default: false }, lines: { type: "string" }, shots: { type: "string" }, stills: { type: "boolean", default: false }, sample: { type: "boolean", default: false }, rough: { type: "boolean", default: false }, cues: { type: "string" }, options: { type: "string" }, details: { type: "string" }, thumb: { type: "string" }, rule: { type: "string" }, "only-here": { type: "boolean", default: false }, replaces: { type: "string" }, pick: { type: "string", multiple: true, default: [] }, look: { type: "string" },
      root: { type: "string", default: ROOT }, data: { type: "string" }, assets: { type: "string", default: ASSETS }, cache: { type: "string", default: CACHE }, music: { type: "string", default: MUSIC }, videos: { type: "string", default: VIDEOS },
    },
  });
  loadEnv();
  const { root, data, cache } = values;
  // What goes in the log on the concept's page, and anything only this run knows.
  let slug = first;
  let event: string | null = null;
  const extra: { missing?: string[]; saved?: string[] } = {};
  const part = (): Part => { if (!PARTS.includes(second as Part)) throw new Error(HELP); return second as Part; };
  const jobs: Record<string, () => unknown> = {
    check: () => console.log(preview(check(first, root, values))),
    start: async () => {
      const s = await start(first, root, values);
      slug = s.slug;
      if (s.changed.length) event = `Brought in the concept with ${many(s.assets.use.length, "picture")} it can use. Changed: ${s.changed.join(", ")}`;
      console.log(report(s));
    },
    assets: () => forEpisode("assets", first, root, () => {
      const review = reviewAssets(root, first, { marks: json<Record<string, Mark>>(values.marks), data, cache });
      extra.missing = review.wanted.filter((w) => !w.found.length).map((w) => `${w.term}: ${w.shows}`);
      if (values.marks) event = `Checked the pictures against the script. ${Object.entries(FITS).map(([fit, name]) => `${name}: ${review.items.filter((i) => i.mark?.fit === fit).length}`).join(". ")}. Missing: ${extra.missing.length}`;
      console.log(assetReport(review));
    }),
    lines: () => {
      const kept = standing(root, "Robyn's rules from past storyboards. Follow every one:");
      if (kept.length) console.log(kept.join("\n").trim());
      let section = "";
      for (const l of numberLines(readFileSync(`${episodeDir(root, first)}/script.md`, "utf8"))) {
        if (l.section !== section) console.log(`\n## ${section = l.section}`);
        console.log(`${l.n}. (${l.seconds.toFixed(1)}s) ${l.text}`);
      }
    },
    storyboard: () => forEpisode("storyboard", first, root, () => {
      const asked = values.said || values.rule || values["only-here"] || values.replaces ? { said: values.said, rule: values.rule, onlyHere: values["only-here"], replaces: values.replaces ? Number(values.replaces) : undefined } : undefined;
      const board = storyboard(root, first, json<Shot[]>(values.shots), { data, cache, asked, look: values.look as Storyboard["look"] | undefined });
      console.log(boardReport(board, !!values.shots, root));
      if (values.shots) event = board.problems.length ? `Tried a storyboard with ${many(board.shots.length, "shot")}. Not saved, ${board.problems.length} to fix` : `Saved the storyboard: ${many(board.shots.length, "shot")}, ${many(board.gaps.length, "gap")}`;
      if (asked && !board.problems.length) event = `Changed the storyboard as Robyn asked: ${quoted(values.said)}${board.changes.length ? `. ${board.changes.join(". ")}` : ""}`;
      else if (board.changes.length && !board.problems.length) event = `${event ?? "Changed the storyboard"}. ${board.changes.join(". ")}`;
      if (board.problems.length) process.exitCode = 1;
    }),
    credits: () => forEpisode("credits", first, root, () => {
      const c = credits(root, first, { data });
      event = `Wrote the YouTube description and credits: ${c.required} licensed, ${c.others} others`;
      console.log([`${c.bytes} of 5000 bytes. ${c.required} licensed credits, ${c.others} others`, ...(c.shortened ? ["Too long with every credit, so the unlicensed ones are named by collection. credits.md has them all"] : []),
        ...list("Check these:", c.problems), ...list("Files:", c.files)].join("\n"));
    }),
    narrate: () => forEpisode("narrate", first, root, () => {
      const range = /^(\d+)(?:-(\d+))?$/.exec(values.lines ?? "");
      if (values.lines && !range) throw new Error("--lines takes a number or a range, such as 1-5");
      const made = narrate(root, first, { draft: values.draft, cache, lines: range ? [Number(range[1]), Number(range[2] ?? range[1])] : undefined });
      event = `${range ? `Tried the voice on lines ${values.lines}` : "Narrated the script"}${made.draft ? " in the stand-in voice" : " in Robyn’s voice"}: ${many(made.made, "new take")}, ${made.reused} kept${made.suspect.length ? `, ${made.suspect.length} to listen to` : ""}`;
      console.log(voiceReport(made));
    }),
    render: () => forEpisode("render", first, root, async () => {
      const mode = values.stills ? "stills" : values.rough ? "rough" : values.sample ? "sample" : "full";
      const made = await render(root, first, { mode, data, cache, music: values.music, log: console.log });
      event = `${{ stills: "Drew a still of every shot", rough: "Made the rough version", sample: "Made the first-minute sample", full: "Built the video and Shorts" }[mode]} in the ${made.look} look, ${length(made.seconds)} long with Shorts. ${made.problems.length ? `${made.problems.length} to fix` : made.notes.length ? `${made.notes.length} worth a look` : "Nothing to fix"}`;
      console.log(renderReport(made, mode));
      if (made.problems.length) process.exitCode = 1;
    }),
    status: () => { const { done, next } = videoStatus(root, first); console.log([...list("Done:", done), `\nNext: ${next}`].join("\n").trim()); },
    titles: () => forEpisode("titles", first, root, () => {
      const t = titles(root, first, { pick: values.pick, said: values.said, data });
      if (values.pick.length) event = `Robyn picked three titles to test: ${t.tests.map(quoted).join(", ")}`;
      console.log([...list("Titles:", t.options.map((o) => `${o.title} (${o.title.length})${o.approved ? "" : ", new wording"}${[...o.problems, ...o.notes].map((n) => `. It ${n}`).join("")}`)), ...list("Robyn picked:", t.tests), ...list("Worth a look:", t.notes)].join("\n").trim());
    }),
    music: () => forEpisode("music", first, root, () => {
      const cues = json<Cue[]>(values.cues);
      const { use, problems } = tracks(values.music);
      const sound = cues ? planMusic(root, first, cues, values.music) : readSound(episodeDir(root, first));
      if (cues) event = `Planned the music: ${many(cues.filter((c) => c.track).length, "track start")}`;
      console.log([use.length ? "" : `No music to use yet. Robyn saves tracks in ${values.music}`, ...list("Tracks:", use.map((t) => `${t.file}: ${t.title}, ${t.rights_statement}`)), ...list("Can't be used yet:", problems), ...list(cues ? "Saved:" : "Planned:", sound.cues.map((c) => `Line ${c.line}: ${c.track ?? "music stops"}`))].join("\n").trim());
    }),
    thumbs: () => forEpisode("thumbs", first, root, () => {
      if (!values.options) throw new Error("thumbs needs --options with three ideas");
      const made = makeThumbs(root, first, json<Option[]>(values.options)!, { data, cache, kit: KIT });
      event = "Made three thumbnails to choose from";
      console.log([...list("Thumbnails:", made.files), `\nPage: ${made.page}`].join("\n").trim());
    }),
    package: () => forEpisode("package", first, root, () => {
      const made = packageVideo(root, first, { data, details: json<Details>(values.details) });
      event = made.blocking.length ? `Wrote the publishing list. ${made.blocking.length} to do before Robyn can approve` : "Wrote the publishing list. Ready for Robyn to watch";
      console.log([made.blocking.length ? "Not ready for Robyn's approval yet" : "Ready for Robyn to watch and approve", ...list("Do these first:", made.blocking), ...list("Fill these in before uploading:", made.later), ...list("Files:", made.files)].join("\n"));
    }),
    save: () => forEpisode("save", first, root, () => {
      extra.saved = saveVideo(root, first, { data, videos: values.videos });
      event = `Saved the finished video to ${values.videos}`;
      const lost = markUsed(root, first, values.assets);
      console.log([...list("Saved:", extra.saved), ...list("Not found in the Library, so not marked Used:", lost)].join("\n").trim());
    }),
    ready: () => forEpisode("ready", first, root, () => {
      markPart(root, first, part(), !values.undo, { data, cache });
      event = values.undo ? `Moved the ${second} back to created` : `The ${second} needs Robyn's approval`;
      console.log(event);
    }),
    reopen: () => forEpisode("reopen", first, root, () => {
      reopenPart(root, first, part(), values.why);
      event = `Reopened the ${second}: ${quoted(values.why.trim())}`;
      console.log(`Reopened the ${second}. It needs Robyn's approval again`);
    }),
    qa: () => forEpisode("qa", first, root, () => {
      saveQa(root, first, values.result, values.note);
      event = values.result === "pass" ? "QA passed" : `QA found ${many(values.note.length, "thing")} to fix`;
      console.log(event);
    }),
    approve: () => {
      if (second === "video") return forEpisode("approve", first, root, () => { approveVideo(root, first, values.said, Number(values.thumb), { data }); event = `Robyn approved the finished video and thumbnail ${values.thumb}: ${quoted(values.said)}`; console.log("Recorded Robyn's approval of the video. Publishing still needs its own yes"); });
      if (second !== "storyboard") throw new Error(HELP);
      return forEpisode("approve", first, root, () => { approveStoryboard(root, first, values.said, { data, cache }); event = `Robyn approved the storyboard: ${quoted(values.said)}`; console.log("Recorded Robyn's approval of the storyboard"); });
    },
  };
  if (values.look && command !== "storyboard") throw new Error("A video has one theme. Change it with videos storyboard --look");
  const job = command && Object.hasOwn(jobs, command) ? jobs[command] : undefined;
  if (!job || !first) throw new Error(HELP);
  try { await job(); } catch (error) {
    if (!READS.includes(command!) && pipelineEnabled()) log(root, slug, `${command} stopped: ${(error instanceof Error ? error.message : String(error)).split("\n")[0]!.replace(/:$/, "")}`, extra);
    throw error;
  }
  if (!READS.includes(command!)) log(root, slug, event, extra);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
