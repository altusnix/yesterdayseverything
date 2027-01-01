import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FPS } from "../../render/src/types.ts";
import type { Caption, Clip, Cut } from "../../render/src/types.ts";
import { readWav, writeWav } from "../voice/wav.ts";
import type { Timings, Word } from "../voice/index.ts";
import { planMap } from "./geo.ts";
import { LIMITS, pace } from "./pacing.ts";
import type { Cutaway, Storyboard } from "./storyboard.ts";

export type Look = Cut["look"];
/** From the brand kit's README. The other playlists don't have a look yet, so Robyn picks. */
const LOOKS: Record<string, Look> = {
  Homes: "navy", Housing: "navy", "Machines and Megaprojects": "navy", Sports: "navy", Brands: "navy",
  Crimes: "torn", "Old Crimes": "torn", Disasters: "torn", "Great Lakes": "press", Places: "press",
};
export const lookFor = (playlist: string): Look | undefined => LOOKS[playlist];

/** Frames a dissolve takes, and seconds the next voice leads its picture by. */
export const DISSOLVE = 15;
const LEAD = 0.4;
/** Seconds a card holds when no line is spoken over it. The opening runs as long as the brand kit's film. */
export const HOLD = { opening: 4, chapter: 2.5, end: 10 };

export interface Media { width: number; height: number; file: string; seconds?: number }
export interface Piece { from: number; to: number; hold: number }
export type Span = [from: number, to: number];
export interface VideoTimeline extends Omit<Cut, "css"> {
  name: string; pieces: Piece[]; chapters: { name: string; at: number }[];
  /** Seconds in the finished video. `quiet` is meant to be silent, `rests` is where nobody speaks, and music stops for `drops`. */
  quiet: Span[]; rests: Span[]; drops: Span[];
  /** When each line's shot starts, counting the cards that lead into it. Music starts on these. */
  starts: Record<number, number>;
  /** When each line's shot starts, without those cards. Music stops on these, so a quiet section before one keeps its music. */
  stops: Record<number, number>;
}

const readMove = (move = ""): Clip["move"] => (/\b(still|hold|no movement)\b/i.test(move) ? "still" : /\bout\b/i.test(move) ? "out" : /\bleft\b/i.test(move) ? "left" : /\bright\b/i.test(move) ? "right" : "in");

/** Groups words into captions of two lines at most, breaking at the end of a sentence or a natural pause. */
export function captions(words: readonly Word[], frame: (seconds: number) => number, line: number): Caption[] {
  const out: Caption[] = [];
  let group: Word[] = [];
  const length = (list: readonly Word[]) => list.reduce((n, w) => n + w.text.length + 1, -1);
  const flush = () => {
    if (group.length) out.push({ from: frame(group[0]!.start), to: frame(group.at(-1)!.end), text: group.map((w) => w.text).join(" ") });
    group = [];
  };
  for (const w of words) {
    // Two balanced lines waste a little room, so a caption stays under what two full ones would hold.
    if (group.length && length([...group, w]) > line * 1.8) flush();
    group.push(w);
    if (/[.?!]["”’)]*$/.test(w.text) || (/[,;:]["”’)]*$/.test(w.text) && length(group) > line)) flush();
  }
  flush();
  // Each one stays up until the next, unless there's a real pause.
  return out.map((c, i) => ({ ...c, to: Math.max(c.from + 1, out[i + 1] && out[i + 1]!.from - c.to < FPS * 0.6 ? out[i + 1]!.from : c.to + 8) }));
}

const bare = (text: string) => text.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N} ]/gu, "").trim();
/** When the narration first says a name, in seconds. */
export function whenSaid(words: readonly Word[], name: string): number | undefined {
  const wanted = bare(name).split(/\s+/);
  return words.find((_, i) => wanted.every((w, j) => bare(words[i + j]?.text ?? "") === w))?.start;
}

/** Splits a b-roll run evenly, moving each change to the nearest word so it lands with the voice. */
export function splitRun(frames: number, count: number, words: readonly number[]): number[] {
  const at = [0];
  for (let k = 1; k < count; k++) {
    const even = (frames * k) / count;
    const room = (x: number) => x - at.at(-1)! >= FPS * 1.2 && frames - x >= FPS * 1.2 * (count - k);
    const near = words.filter((w) => Math.abs(w - even) <= FPS * 0.6 && room(w)).sort((a, b) => Math.abs(a - even) - Math.abs(b - even))[0];
    at.push(Math.round(near ?? even));
  }
  return at;
}

/** Turns the storyboard and the narration's times into exact frames, one timeline for each video. */
export function buildTimeline(board: Storyboard, timings: Timings, look: Look, media: (asset: string) => Media, opening: number = HOLD.opening): VideoTimeline[] {
  const of = new Map(board.lines.map((l) => [l.n, l]));
  let last = "Video";
  const placed = board.shots.map((shot, i) => {
    const near = shot.type === "end" ? undefined : board.shots.slice(i).find((s) => s.lines);
    return { shot, i, video: (last = near ? of.get(near.lines![0])!.video : last) };
  });
  return Object.entries(timings.videos).map(([name, { lines, seconds }]) => {
    const tall = name !== "Video";
    const index = new Map(lines.map((l, i) => [l.n, i]));
    /** Where one line hands over to the next: the middle of the pause. */
    const after = (n: number) => { const i = index.get(n)!; const next = lines[i + 1]; return next ? (lines[i]!.end + next.start) / 2 : seconds; };
    const pieces: Piece[] = [];
    const clips: Clip[] = [];
    const [quiet, rests, drops]: [Span[], Span[], Span[]] = [[], [], []];
    const starts: Record<number, number> = {};
    const stops: Record<number, number> = {};
    let [spoken, held, section] = [0, 0, lines[0]?.section ?? ""];
    let lead: number | null = null;
    const mine = placed.filter((p) => p.video === name);
    for (const [k, { shot, i }] of mine.entries()) {
      const earlier = held;
      const say = (problem: string): never => { throw new Error(`Shot ${i + 1}: ${problem}`); };
      if (shot.type === "gap") return say("is still a gap");
      const from = Math.round((spoken + held) * FPS);
      if (shot.lines) {
        const following = mine[k + 1]?.shot;
        // The next picture can wait a moment after its first words.
        const end = following?.into === "sound-first" ? lines[index.get(following.lines![0])!]!.start + LEAD : after(shot.lines[1]);
        pieces.push({ from: spoken, to: end, hold: 0 });
        for (let n = shot.lines[0]; n <= shot.lines[1]; n++) {
          stops[n] = from / FPS;
          starts[n] = n === shot.lines[0] && lead !== null ? lead : from / FPS;
        }
        lead = null;
        if (shot.beat) drops.push([from / FPS - shot.beat, end + held]);
        spoken = end;
        if (following?.beat && following.lines) {
          const hold = Math.round(following.beat * FPS) / FPS;
          pieces.push({ from: spoken, to: spoken, hold });
          quiet.push([spoken + held, spoken + held + hold]);
          held += hold;
        }
        section = of.get(shot.lines[0])!.section;
      } else {
        // A chapter card stays up long enough to read twice.
        const length = shot.type === "opening" ? opening : shot.type === "b-roll" ? shot.seconds! : shot.type === "chapter" ? Math.max(HOLD.chapter, (shot.text ?? []).join(" ").split(/\s+/).length / LIMITS.reading) : HOLD.end;
        const hold = Math.round(length * FPS) / FPS;
        lead ??= from / FPS;
        rests.push([from / FPS, from / FPS + hold]);
        if (shot.type !== "b-roll") quiet.push([from / FPS, from / FPS + hold]);
        pieces.push({ from: spoken, to: spoken, hold });
        held += hold;
        if (shot.type === "chapter") section = of.get(board.shots.slice(i).find((s) => s.lines)?.lines?.[0] ?? 0)?.section ?? section;
      }
      const frames = Math.round((spoken + held) * FPS) - from;
      const words = shot.lines ? lines.filter((l) => l.n >= shot.lines![0] && l.n <= shot.lines![1]).flatMap((l) => l.words) : [];
      const said = (place: string) => { const at = whenSaid(words, place); return at === undefined ? undefined : Math.max(0, Math.round((at + earlier) * FPS) - from); };
      const get = (asset: number | string, start = 0, length = frames): Media => {
        const found = media(String(asset));
        if (found.seconds && found.seconds < start + length / FPS) say(`needs ${(length / FPS).toFixed(1)} seconds of film, and there are ${(found.seconds - start).toFixed(1)}`);
        return found;
      };
      const show = (found: Media) => (found.seconds === undefined ? { picture: { file: found.file, width: found.width, height: found.height } } : { film: found.file });
      const labels = (label: string | null | undefined): Clip["labels"] => (label?.split(" · ") ?? []).map((text) => ({ text, kind: text === "AI reconstruction" ? "ai" : text.startsWith("Source: ") ? "source" : "credit" }));
      const middle = ([x, y, w, h]: NonNullable<Cutaway["crop"]>): [number, number] => [x + w / 2, y + h / 2];
      if (shot.into === "match") clips.at(-1)!.move = "still";
      const dissolve = shot.into === "dissolve" && { dissolve: DISSOLVE };
      if (shot.type === "b-roll") {
        const cuts = shot.cuts ?? [];
        const at = splitRun(frames, cuts.length, words.map((w) => Math.round((w.start + earlier) * FPS) - from));
        cuts.forEach((cut, n) => {
          const length = (at[n + 1] ?? frames) - at[n]!;
          const found = get(cut.asset, cut.start, length);
          clips.push({
            from: from + at[n]!, frames: length, section, type: found.seconds === undefined ? "photo" : "film", move: readMove(cut.move ?? ["in", "out"][n % 2]), focus: cut.crop ? middle(cut.crop) : [0.5, 0.5], fill: false, start: cut.start ?? 0,
            grey: !cut.color, text: [], ...show(found), ...(cut.crop && { crop: cut.crop }), ...(!n && dissolve), labels: labels(shot.labels?.[n]),
          });
        });
        continue;
      }
      clips.push({
        from, frames, section, type: shot.type, move: readMove(shot.move), focus: shot.focus ?? (shot.crop ? middle(shot.crop) : [0.5, 0.5]), fill: shot.fill ?? false, start: shot.start ?? 0,
        grey: shot.type === "photo" && !shot.color, text: shot.text ?? [], ...(shot.asset !== undefined && show(get(shot.asset, shot.start))),
        ...(shot.type === "opening" && { film: "opening.mp4" }), ...(shot.highlight && { highlight: shot.highlight }), ...(shot.pins && { pins: shot.pins }), ...(shot.crop && { crop: shot.crop }), ...dissolve,
        ...(shot.map && { map: planMap(shot.map, tall, frames, said, clips.at(-1)?.type !== "drawn-map") }), labels: labels(shot.label),
      });
    }
    /** A moment in the narration, moved along by the cards before it. */
    const frame = (s: number) => {
      let extra = 0;
      for (const p of pieces) if (p.hold && p.from <= s) extra += p.hold;
      return Math.round((s + extra) * FPS);
    };
    const chapters = [...new Set(clips.map((c) => c.section))].map((s) => ({ name: s, at: clips.find((c) => c.section === s)!.from / FPS }));
    const text = captions(lines.flatMap((l) => l.words), frame, tall ? 32 : 60);
    return { name, look, draft: timings.voice === "draft", width: tall ? 1080 : 1920, height: tall ? 1920 : 1080, frames: Math.round((spoken + held) * FPS), clips, captions: text, pieces, chapters, quiet, rests, drops, starts, stops };
  });
}

/** Where a video drags once the real times are known. */
export const slowSpots = (video: VideoTimeline): string[] => pace(video.clips.map((c, i) => ({
  shot: i + 1, key: c.map || !(c.picture || c.film) ? `clip ${i}` : `${c.picture?.file ?? c.film} ${c.crop ?? ""}`, seconds: c.frames / FPS, still: !!c.picture, words: c.text.join(" ").split(/\s+/).filter(Boolean).length,
  card: ["opening", "chapter", "end"].includes(c.type), ...(c.map && { map: c.map.places.length }),
}))).map((p) => p.replace(/^Shot (\d+)/, (_, n: string) => `${video.name}, clip ${n} at ${stamp(video.clips[Number(n) - 1]!.from).slice(3, 8)}`));

/** The narration with quiet added under each card, so sound and picture stay together. */
export function layAudio(narration: string, pieces: readonly Piece[], out: string): void {
  const { rate, samples } = readWav(narration);
  const total = pieces.reduce((n, p) => n + p.hold, 0);
  const all = new Int16Array(samples.length + Math.round(total * rate));
  let at = 0;
  for (const p of pieces) {
    const part = samples.subarray(Math.round(p.from * rate), Math.round(p.to * rate));
    all.set(part.subarray(0, all.length - at), at);
    at += part.length + Math.round(p.hold * rate);
  }
  writeWav(out, { rate, samples: all.subarray(0, Math.min(at, all.length)) });
}

const stamp = (frame: number) => {
  const ms = Math.round((frame / FPS) * 1000);
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return `${two(ms / 3.6e6)}:${two((ms / 6e4) % 60)}:${two((ms / 1000) % 60)},${String(ms % 1000).padStart(3, "0")}`;
};
export const srt = (list: readonly Caption[]): string => list.map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join("\n");

export const readTimings = (here: string): Timings => JSON.parse(readFileSync(join(here, "timings.json"), "utf8")) as Timings;
