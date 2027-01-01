import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { readJson, today } from "../../skills/concept-collector/scripts/store.ts";
import { fileName, filesHash, madeFrom } from "../render/index.ts";
import { episodeDir, moveEpisode, readEpisode } from "../shared/episode.ts";
import { hashFile, put, putJson, readProduction, writeProduction } from "../shared/production.ts";
import type { Details, Production } from "../shared/production.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { credits } from "./credits.ts";
import { checkTitle } from "./titles.ts";

/** Robyn's folder for finished videos. */
export const VIDEOS = join(homedir(), "Desktop/Yesterdays Everything/Videos");
/** Mid-roll ads need eight minutes. The first break waits for the story to pay something off. */
const ADS = { least: 480, first: 180, apart: 240, last: 120 };

/** Natural places for an ad: where nobody is speaking between parts. */
export function adBreaks(video: VideoTimeline): number[] {
  const length = video.frames / 30;
  if (length < ADS.least) return [];
  const out: number[] = [];
  for (const [from] of video.rests) if (from >= ADS.first && from <= length - ADS.last && from - (out.at(-1) ?? -ADS.apart) >= ADS.apart) out.push(Math.round(from * 10) / 10);
  return out;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export interface Packaged {
  /** What has to be done before Robyn can approve the video. */
  blocking: string[];
  /** What's left to fill in before it's uploaded. */
  later: string[];
  files: string[];
  /** Something Robyn would read is different from last time. */
  changed: boolean;
}

/** Every finished video for an episode, if it's built and hasn't changed since it passed its checks. */
export function finished(here: string, production: Production): { videos: VideoTimeline[]; files: string[]; wrong: string | null } {
  if (!production.stages.render || !existsSync(join(here, "timeline.json"))) return { videos: [], files: [], wrong: "The video isn't built yet, or it didn't pass its checks. Run videos render" };
  const videos = readJson<VideoTimeline[]>(here, "timeline.json");
  const files = videos.map((v) => join(here, `render${fileName(v.name)}.mp4`));
  if (files.some((f) => !existsSync(f)) || filesHash(files) !== production.stages.render.inputs) return { videos, files, wrong: "The video files have changed since they passed their checks. Run videos render again" };
  if (production.stages.madeFrom?.inputs !== madeFrom(here)) return { videos, files, wrong: "The storyboard, voice or music has changed since the video was built. Run videos render again" };
  return { videos, files, wrong: null };
}

/** Writes everything YouTube asks for: description, credits, metadata.json and a list to follow. */
export function packageVideo(root: string, slug: string, { data = join(root, "concept-data"), details }: { data?: string; details?: Details } = {}): Packaged {
  let production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const here = episodeDir(root, slug);
  const { concept } = findConcept(data, production.concept);
  const { videos, wrong } = finished(here, production);
  if (details) production = { ...production, publish: { ...production.publish, ...details } };
  const credit = credits(root, slug, { data });
  const { titles, publish = {} } = production;
  const shorts = videos.filter((v) => v.name !== "Video");
  const thumbs = existsSync(join(here, "thumbs/options.json")) ? readJson<{ file: string }[]>(here, "thumbs/options.json").map((t) => t.file) : [];
  const blank = (p: string) => p.startsWith("Still to fill in");
  const blocking = [
    wrong, videos.some((v) => v.draft) && "It has the stand-in voice. It needs Robyn's",
    !wrong && production.qa?.inputs !== production.stages.render!.inputs && "video-qa hasn't checked this build yet",
    !wrong && production.qa?.inputs === production.stages.render!.inputs && production.qa.result === "fail" && "video-qa found things to fix",
    !titles && "Robyn hasn't picked three titles", thumbs.length !== 3 && "There aren't three thumbnails yet",
    !publish.question && "The pinned comment needs a question", !publish.next && "Pick one video to watch next, or say there isn't one yet",
    ...shorts.flatMap((v) => (publish.shorts?.[v.name] ? checkTitle(publish.shorts[v.name]!).problems.map((p) => `The title for ${v.name} ${p}`) : [`${v.name} needs a title`])),
    ...credit.problems.filter((p) => !blank(p)),
  ].filter((p): p is string => typeof p === "string");
  const later = [...credit.problems.filter(blank), "The episode page link in the pinned comment", ...(shorts.length ? ["The video's link in each Short's description, once it's uploaded"] : [])];

  const main = videos.find((v) => v.name === "Video");
  const breaks = main ? adBreaks(main) : [];
  const pinned = [publish.question, "Sources and full notes: [episode page link]. Spot an error? Reply here and I'll fix the notes and pin the correction."].filter(Boolean).join("\n\n");
  const metadata = {
    title: titles?.main ?? concept.title, testTitles: titles?.tests ?? [], thumbnails: thumbs, description: credit.description, tags: concept.sections.youtube?.tags ?? [],
    containsSyntheticMedia: credit.synthetic, madeForKids: false, adBreaks: breaks, chapters: main?.chapters ?? [], captions: "captions.srt", nextVideo: publish.next ?? null, pinnedComment: pinned,
    shorts: shorts.map((v) => ({ file: `render${fileName(v.name)}.mp4`, captions: `captions${fileName(v.name)}.srt`, title: publish.shorts?.[v.name] ?? null, description: `Full story: [video link]\n\n${credit.shorts[v.name] ?? ""}\n\nNarrated by an AI model of my voice.` })),
  };
  const list = [
    `# Publishing list: ${metadata.title}`, "",
    "- [ ] Upload it as private and let every size finish processing",
    `- [ ] Title and test titles:${metadata.testTitles.map((t) => `\n  - ${t}`).join("") || " not picked yet"}`,
    `- [ ] Test the three thumbnails: ${thumbs.join(", ") || "not made yet"}`,
    "- [ ] Paste `description.txt`. Chapters start at 0:00",
    "- [ ] Add `captions.srt`. It matches the script word for word",
    `- [ ] Altered or synthetic content setting: ${metadata.containsSyntheticMedia ? "Yes, it uses an AI-made picture" : "No. A clone of your own voice doesn't need it"}`,
    "- [ ] Made for kids: No. Check that this is right for the topic",
    "- [ ] Paid promotion: No, unless there's a sponsor",
    `- [ ] Ad breaks, once the channel earns: ${breaks.length ? breaks.map(clock).join(", ") : "none. They need a video of 8 minutes or more with a pause between parts"}`,
    `- [ ] End screen: ${publish.next ?? "pick one next video"}`,
    `- [ ] Pinned comment:\n\n  > ${pinned.replaceAll("\n\n", "\n  >\n  > ")}`,
    ...metadata.shorts.map((s) => `- [ ] ${s.file}: “${s.title ?? "no title yet"}”. Set the full video as its related video`),
    "- [ ] Check YouTube's copyright result", "- [ ] Reply to early comments for the first hour, and leave the title and thumbnail alone while the test runs", "",
    "Still to fill in:", ...later.map((l) => `- ${l}`), "",
  ].join("\n");
  // New wording means Robyn hasn't approved this package yet.
  const changed = [putJson(join(here, "metadata.json"), metadata), put(join(here, "publish.md"), list)].some(Boolean);
  writeProduction(root, slug, changed ? { ...production, approvals: { ...production.approvals, video: null } } : production);
  return { blocking, later, changed, files: [join(here, "metadata.json"), join(here, "publish.md"), ...credit.files] };
}

/** Records Robyn's yes to the finished video, its text and one thumbnail. It doesn't approve publishing. */
export function approveVideo(root: string, slug: string, said: string, thumb: number, { data }: { data?: string } = {}): void {
  if (!said.trim()) throw new Error("An approval needs Robyn's own words. Ask, and wait for the answer");
  if (![1, 2, 3].includes(thumb)) throw new Error("Add --thumb with the number Robyn picked, 1, 2 or 3");
  const { blocking, changed } = packageVideo(root, slug, { data });
  if (blocking.length) throw new Error(`The video isn't ready to approve:\n${blocking.map((b) => `- ${b}`).join("\n")}`);
  if (changed) throw new Error("The title, description or publishing list has changed since Robyn saw it. Show it again, then ask");
  const production = readProduction(root, slug)!;
  if (production.approvals.video) throw new Error("The video is already approved");
  writeProduction(root, slug, { ...production, thumb, ready: { ...production.ready, video: undefined }, approvals: { ...production.approvals, video: { said: said.trim(), date: today() } } });
}

/** Copies the approved video to Robyn's Videos folder and moves the episode to produced. Never replaces a file. */
export function saveVideo(root: string, slug: string, { data, videos: to = VIDEOS }: { data?: string; videos?: string } = {}): string[] {
  const { blocking } = packageVideo(root, slug, { data });
  const production = readProduction(root, slug)!;
  if (blocking.length) throw new Error(`The video isn't ready to save:\n${blocking.map((b) => `- ${b}`).join("\n")}`);
  if (!production.approvals.video) throw new Error("Robyn hasn't approved this video yet");
  const here = episodeDir(root, slug);
  const { videos } = finished(here, production);
  const extra = join(to, slug);
  const copies: [string, string][] = [
    ...videos.flatMap((v): [string, string][] => [[join(here, `render${fileName(v.name)}.mp4`), join(to, `${slug}${fileName(v.name)}.mp4`)], [join(here, `captions${fileName(v.name)}.srt`), join(extra, `captions${fileName(v.name)}.srt`)]]),
    ...["metadata.json", "publish.md", "description.txt", "credits.md"].map((f): [string, string] => [join(here, f), join(extra, f)]),
    ...readdirSync(join(here, "thumbs")).filter((f) => f.endsWith(".jpg")).map((f): [string, string] => [join(here, "thumbs", f), join(extra, f === `option-${production.thumb}.jpg` ? "thumbnail.jpg" : f)]),
  ];
  const same = (a: string, b: string) => existsSync(b) && hashFile(a) === hashFile(b);
  const needed = copies.filter(([a, b]) => !same(a, b));
  const taken = needed.filter(([, b]) => existsSync(b)).map(([, b]) => b);
  if (taken.length) throw new Error(`These are already there and different, so nothing was copied. Ask Robyn what to do with them:\n${taken.map((t) => `- ${t}`).join("\n")}`);
  for (const [a, b] of needed) {
    mkdirSync(dirname(b), { recursive: true });
    copyFileSync(a, `${b}.part`);
    if (!same(a, `${b}.part`)) throw new Error(`${b} didn't copy correctly`);
    renameSync(`${b}.part`, b);
  }
  moveEpisode(root, slug, "produced");
  return copies.map(([, b]) => b);
}

/** What's done and what comes next, so any session can pick a video up. */
export function videoStatus(root: string, slug: string): { done: string[]; next: string } {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const here = episodeDir(root, slug);
  const has = (f: string) => existsSync(join(here, f));
  const { videos, wrong } = finished(here, production);
  const voice = has("timings.json") ? readJson<{ voice: string; script: string }>(here, "timings.json") : null;
  const steps: [string, boolean, string][] = [
    ["Script approved", readEpisode(root, slug).status !== "scripted", "Robyn approves the script in concept-collector"],
    ["Pictures checked", has("assets-review.json"), "Look at every picture: videos assets"],
    ["Titles picked", !!production.titles, "Robyn picks three titles: videos titles"],
    ["Storyboard made", has("storyboard.json"), "Make the storyboard: videos storyboard"],
    ["Storyboard approved", !!production.approvals.storyboard, "Robyn approves the storyboard"],
    [voice?.voice === "draft" ? "Narrated with the stand-in voice" : "Narrated", voice?.script === production.script.sha256, "Narrate it: videos narrate"],
    ["Video built and checked", !wrong, "Build it: videos render"],
    ["Final voice", !videos.some((v) => v.draft), "Narrate it in Robyn's voice, then build it again"],
    ["Thumbnails made", has("thumbs/options.json"), "Make thumbnails: videos thumbs"],
    ["QA passed", production.qa?.result === "pass" && production.qa.inputs === production.stages.render?.inputs, "Have video-qa check it, then save what it said: videos qa"],
    ["Publishing list written", has("metadata.json"), "Write the publishing list: videos package"],
    ["Video approved", !!production.approvals.video, "Robyn approves the finished video"],
    ["Saved to the Videos folder", readEpisode(root, slug).status === "produced", "Save it: videos save"],
  ];
  const first = steps.find(([, ok]) => !ok);
  return { done: steps.filter(([, ok]) => ok).map(([name]) => name), next: first?.[2] ?? "Nothing. It's ready for the upload step" };
}
