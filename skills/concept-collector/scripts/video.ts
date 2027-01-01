import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { bullets, copyButton, day, empty, entries, html, label, labels, link, paragraphs, plural, section, table } from "./html.ts";
import type { Html } from "./html.ts";

// What the video-producer skill has done with a concept. It writes record.json in the episode's folder, and the site only reads it.

export const RECORD = "record.json";
export interface VideoEvent { date: string; time: string; what: string }
export interface VideoRecord {
  concept: string; episode: string; updated: string; theme: string; done: string[]; next: string;
  approvals: { what: string; said: string; date: string }[];
  titles: string[];
  lengths: { name: string; seconds: number; draft: boolean }[];
  pictures: { title: string; url: string; fit: string; why: string; shots: number; credit: string; rights: string }[];
  missing: string[];
  shots: { type: string; media: string; transition: string; lines: string; shows: string; why: string }[];
  gaps: string[];
  music: { line: number; track: string; credit: string; why: string }[];
  /** File names inside the episode folder. */
  thumbs: { file: string; words: string; why: string; picked: boolean }[];
  description: string;
  publish: { name: string; text: string }[];
  saved: string[];
  log: VideoEvent[];
}
export interface Video extends VideoRecord { folder: string }

const recordsIn = (episodes: string | undefined): string[] =>
  episodes && existsSync(episodes) ? readdirSync(episodes, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(episodes, e.name, RECORD))).map((e) => join(episodes, e.name)).sort() : [];
export const recordFiles = (episodes: string | undefined): string[] => recordsIn(episodes).map((dir) => join(dir, RECORD));

/** One damaged record never takes the rest of the site down. */
export const loadVideos = (episodes: string | undefined): Video[] => recordsIn(episodes).flatMap((folder) => {
  try { return [{ ...JSON.parse(readFileSync(join(folder, RECORD), "utf8")) as VideoRecord, folder }]; }
  catch (error) { console.error(`Skipped ${join(folder, RECORD)}. ${error instanceof Error ? error.message : error}`); return []; }
});

/** Every thumbnail, with its name on the site. */
export const thumbFiles = (v: Video): { from: string; name: string }[] =>
  v.thumbs.map((t, i) => ({ from: join(v.folder, t.file), name: `${v.episode}-${i + 1}.jpg` })).filter((t) => existsSync(t.from));

const length = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const FIT: Record<string, string> = { proves: "Proves the story", scene: "Sets the scene", off: "Off topic" };
const fold = (summary: string, body: Html) => html`<details class="more"><summary>${summary}</summary>${body}</details>`;

/** The body of a concept's Video tab. */
export function videoPage(v: Video | undefined, up: string): Html {
  if (!v) return empty("No video started yet. Once the script is approved and the pictures are saved, give Claude this concept’s link.");
  const images = new Map(thumbFiles(v).map((t) => [t.from, t.name]));
  const used = v.pictures.filter((p) => p.shots > 0);
  const pictures = (list: Video["pictures"]) => table("Pictures", ["Picture", "How it fits", "Shots", "Credit", "Rights"], list.map((p) => [
    /^https?:\/\//.test(p.url) ? link(p.url, p.title) : p.title, html`${FIT[p.fit] ?? "Not checked yet"}${p.why && html`<br><span class="small">${p.why}</span>`}`, p.shots, p.credit, p.rights]));
  return html`
${section("video-status", "Where it is", html`<p><b>Next:</b> ${v.next}</p><p><b>Theme:</b> ${v.theme}</p>${v.done.length > 0 && bullets(v.done)}<p class="small">Updated ${day(v.updated)}</p>`)}
${section("video-approvals", "Your approvals", v.approvals.length ? entries(v.approvals.map((a) => ({ title: a.what, tags: labels(label(`Approved by Robyn, ${day(a.date)}`, "navy")), body: html`<blockquote><p>“${a.said}”</p></blockquote>` }))) : empty("Nothing approved yet. The storyboard comes first, then the finished video."))}
${v.titles.length > 0 && section("video-titles", "Titles to test", bullets(v.titles.map((t, i) => html`${t}${i === 0 && " (main title)"}`)))}
${v.thumbs.length > 0 && section("video-thumbs", "Thumbnails", html`<ul class="cards assets">${v.thumbs.map((t, i) => html`<li><div class="picture">${images.has(join(v.folder, t.file)) ? html`<img src="${up}site-files/videos/${images.get(join(v.folder, t.file))!}" alt="Thumbnail that says ${t.words}">` : html`<p>No preview</p>`}</div><h3>${i + 1}. ${t.words}</h3>${t.picked && labels(label("Picked", "coral"))}<p>${t.why}</p></li>`)}</ul>`)}
${section("video-pictures", "Pictures", html`<p>${plural(used.length, "picture")} used of ${v.pictures.length}. ${link("assets.html", "See the assets")}</p>${v.missing.length > 0 && html`<h3>Still missing</h3>${bullets(v.missing)}`}${v.pictures.length > 0 && fold("Show every picture", pictures(v.pictures))}`)}
${section("video-storyboard", "Storyboard", v.shots.length ? html`<p>${plural(v.shots.length, "shot")}, ${plural(v.gaps.length, "gap")}</p>${v.gaps.length > 0 && bullets(v.gaps)}${fold("Show every shot", table("Shots", ["Shot", "Frame", "Transition in", "Said", "Shows", "Why"], v.shots.map((s, i) => [i + 1, s.media, s.transition, s.lines, s.shows, s.why])))}` : empty("Not made yet."))}
${v.lengths.length > 0 && section("video-voice", "Narration", html`${v.lengths.some((l) => l.draft) && labels(label("Stand-in voice, not Robyn’s", "coral"))}${table("Narration", ["Part", "Length"], v.lengths.map((l) => [l.name, length(l.seconds)]))}`)}
${v.music.length > 0 && section("video-music", "Music", table("Music", ["Starts at line", "Track", "Credit", "Why"], v.music.map((m) => [m.line, m.track, m.credit, m.why])))}
${v.description && section("video-description", "YouTube description with credits", paragraphs(v.description), copyButton("description", v.description))}
${v.publish.length > 0 && section("video-publish", "For upload day", entries(v.publish.map((p) => ({ title: p.name, body: paragraphs(p.text) }))))}
${v.saved.length > 0 && section("video-files", "Finished files", bullets(v.saved))}
${section("video-log", "Log", v.log.length ? table("Log", ["Date", "Time", "What happened"], [...v.log].reverse().map((e) => [day(e.date), e.time, e.what])) : empty("Nothing logged yet."))}`;
}

export const videoSummary = (v: Video | undefined): Html =>
  v ? html`<p><b>Next:</b> ${v.next}</p><p>${link("video.html", "See the video’s progress")}</p>` : empty("No video started yet.");
