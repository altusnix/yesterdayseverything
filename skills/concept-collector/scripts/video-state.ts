import { execFile } from "node:child_process";
import { dirname, join } from "node:path";
import { findConcept } from "./concept.ts";
import type { Click } from "./concept.ts";
import { STATES } from "./schema.ts";
import { partsOf } from "./state.ts";
import type { Part } from "./state.ts";
import { loadVideos } from "./video.ts";

// A click on a storyboard or video. The commands those two skills share save it, so its checks and its log work the same as in the chat.

const VIDEOS = join(import.meta.dirname, "../../video-producer/scripts/videos.ts");
export interface PartClick extends Omit<Click, "step"> { step: Part; thumb?: number }
interface Places { data: string; library: string; episodes?: string; cache?: string }

const run = (args: string[]) => new Promise<void>((done, fail) => {
  execFile(process.execPath, [VIDEOS, ...args], { timeout: 120_000 }, (error, _, stderr) => {
    if (!error) return done();
    const text = stderr.split("\n").filter((line) => !/^\(|Warning:/.test(line)).join("\n").trim();
    fail(new Error(/PIPELINE_ENABLED is off/.test(text) ? "The video pipeline is switched off. Set PIPELINE_ENABLED=true in .env, then try again" : text || "That didn't save"));
  });
});

export async function setVideoState({ data, library, episodes, cache }: Places, { concept: slug, step, state, seen, note = "", thumb }: PartClick): Promise<{ step: Part; state: string }> {
  if (!STATES.includes(state) || (step !== "storyboard" && step !== "video") || typeof slug !== "string" || typeof note !== "string") throw new Error("That isn't a state the site uses");
  const { concept, folder } = findConcept(data, slug);
  if (folder !== "active") throw new Error("This concept is put away. Ask Claude to bring it back first");
  const now = () => {
    const video = loadVideos(episodes).find((v) => v.concept === slug);
    return { video, part: partsOf(concept, "", video).find((p) => p.part === step)! };
  };
  const { video, part } = now();
  if (!video || !episodes || part.state === "not-started" || part.state === "later") throw new Error(`There's no ${step} to change yet`);
  if (part.held) throw new Error(part.held);
  if (part.seen !== seen) throw new Error(`The ${step} changed after you opened the page. Reload it and look again`);
  const places = ["--root", dirname(episodes), "--data", data, "--assets", library, ...(cache ? ["--cache", cache] : [])];
  const said = note.trim();
  if (state === "accepted") {
    if (step === "video" && ![1, 2, 3].includes(Number(thumb))) throw new Error("Pick a thumbnail first");
    await run(["approve", video.episode, step, `--said=Accepted on the site${said && `: ${said}`}`, ...(step === "video" ? [`--thumb=${Number(thumb)}`] : []), ...places]);
  } else {
    if (part.state === "accepted") {
      if (!said) throw new Error("Say why it's being reopened");
      await run(["reopen", video.episode, step, `--why=${said}`, ...places]);
    }
    if (part.state !== "accepted" || state === "needs-approval") await run(["ready", video.episode, step, ...(state === "created" ? ["--undo"] : []), ...places]);
  }
  return { step, state: now().part.state };
}
