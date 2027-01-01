import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadLibrary, setMark } from "../../skills/concept-collector/scripts/library.ts";
import { today } from "../../skills/concept-collector/scripts/store.ts";
import { RECORD } from "../../skills/concept-collector/scripts/video.ts";
import type { VideoRecord } from "../../skills/concept-collector/scripts/video.ts";
import type { AssetEntry } from "../intake/assets.ts";
import { episodeDir } from "../shared/episode.ts";
import { putJson, readProduction } from "../shared/production.ts";
import { numberLines, pictured } from "../timeline/storyboard.ts";
import type { Shot } from "../timeline/storyboard.ts";
import { THEME, THEMES } from "../shared/kit.ts";
import { mediaOf, transitionInto } from "../timeline/board.ts";
import { videoStatus } from "./package.ts";

type Saved = AssetEntry & { source_url?: string; on_screen_credit?: string; creator?: string };
type Music = { cues: { line: number; track: string | null; why: string; entry?: Saved }[] };

/** Paths are shown from the home folder, so a user name never ends up in the record. */
const tidy = (text: string) => text.replaceAll(homedir(), "~");

/** Saves where a video has got to in its episode's record.json, which its concept's page on the site reads. `what` adds a line to its log. */
export function record(root: string, slug: string, what: string | null, { missing, saved }: { missing?: string[]; saved?: string[] } = {}): boolean {
  const production = readProduction(root, slug);
  if (!production) return false;
  const here = episodeDir(root, slug);
  const read = <T>(file: string, none: T): T => (existsSync(join(here, file)) ? JSON.parse(readFileSync(join(here, file), "utf8")) as T : none);
  const text = (file: string) => (existsSync(join(here, file)) ? readFileSync(join(here, file), "utf8") : "");
  const before = read<Partial<VideoRecord>>(RECORD, {});
  const { shots } = read<{ shots: Shot[] }>("storyboard.json", { shots: [] });
  const rights = read<Saved[]>("rights.json", []);
  const marks = read<Record<string, { fit: string; why: string }>>("assets-review.json", {});
  const timings = read<{ voice?: string; videos?: Record<string, { seconds: number }> }>("timings.json", {});
  const script = text("script.md");
  const lines = script ? numberLines(script) : [];
  const nameOf = new Map(rights.map((r) => [r.file, r.title]));
  const assetsIn = (shot: Shot) => [...new Set(pictured([shot]).map((p) => String(p.asset)))];
  const uses = shots.flatMap(assetsIn);
  const { storyboard, video } = production.approvals;
  const { next, question, shorts = {} } = production.publish ?? {};
  const { done, next: step } = videoStatus(root, slug);
  const now = new Date();

  const made: VideoRecord = {
    concept: production.concept, episode: slug, updated: today(), theme: THEMES[production.look ?? THEME], done, next: step,
    approvals: [
      ...(production.script.said ? [{ what: "Script", said: production.script.said, date: production.script.approvedOn }] : []),
      ...(storyboard ? [{ what: "Storyboard", ...storyboard }] : []), ...(video ? [{ what: "Finished video", ...video }] : []),
    ],
    titles: production.titles?.tests ?? [],
    lengths: Object.entries(timings.videos ?? {}).map(([name, v]) => ({ name, seconds: v.seconds, draft: timings.voice === "draft" })),
    pictures: rights.map((r) => ({
      title: r.title, url: r.source_url ?? "", fit: marks[r.file]?.fit ?? "", why: marks[r.file]?.why ?? "", shots: uses.filter((f) => f === r.file).length,
      credit: r.on_screen_credit ?? r.creator ?? "", rights: r.rights_statement,
    })),
    missing: missing ?? before.missing ?? [],
    shots: shots.map((s, i) => ({
      type: s.type, media: [...new Set(s.cuts ? s.cuts.map((c) => mediaOf(s, c.asset)) : [mediaOf(s)])].join(" and "), transition: [i ? transitionInto(s) : "", s.transition].filter(Boolean).join(" "), lines: s.lines ? lines.slice(s.lines[0] - 1, s.lines[1]).map((l) => l.text).join(" ") : "",
      shows: [...assetsIn(s).map((f) => nameOf.get(f) ?? f), ...(s.text ?? []), ...(s.map?.places ?? []).map((p) => p.name)].join(", "), why: s.why,
    })),
    gaps: shots.filter((s) => s.type === "gap").map((s) => `Lines ${s.lines?.join(" to ")}: ${s.need}`),
    music: read<Music>("sound.json", { cues: [] }).cues.map((c) => ({ line: c.line, track: c.entry?.title ?? c.track ?? "Music stops", credit: [c.entry?.creator, c.entry?.rights_statement].filter(Boolean).join(", "), why: c.why })),
    thumbs: read<{ file: string; word: string; small?: string; why: string }[]>("thumbs/options.json", []).map((t, i) => ({ file: t.file, words: [t.small, t.word].filter(Boolean).join(" "), why: t.why, picked: production.thumb === i + 1 })),
    description: text("description.txt").trim(),
    publish: [...(next ? [{ name: "Watch next", text: next }] : []), ...(question ? [{ name: "Pinned question", text: question }] : []), ...Object.entries(shorts).map(([name, title]) => ({ name: `${name} title`, text: title }))],
    saved: (saved ?? before.saved ?? []).map(tidy),
    log: [...(before.log ?? []), ...(what ? [{ date: today(), time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`, what: tidy(what) }] : [])],
  };
  return putJson(join(here, RECORD), made);
}

/** Marks every picture the saved video uses as Used in the library. Returns any it couldn't find there. */
export function markUsed(root: string, slug: string, library: string): string[] {
  const concept = readProduction(root, slug)!.concept;
  const { shots } = JSON.parse(readFileSync(join(episodeDir(root, slug), "storyboard.json"), "utf8")) as { shots: Shot[] };
  const mine = loadLibrary(library).filter((a) => a.concept === concept && a.savedAs);
  const lost: string[] = [];
  for (const file of new Set(pictured(shots).map((p) => String(p.asset).replace(/^assets\//, "")))) {
    // The library's path starts with the playlist's folder.
    const found = mine.find((a) => a.savedAs!.split("/").slice(1).join("/") === file);
    if (!found) lost.push(file);
    else if (!found.mark.used) setMark(library, today(), { concept, uid: found.uid, mark: "used", on: true });
  }
  return lost;
}
