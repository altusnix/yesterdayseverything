import { createHash } from "node:crypto";
import { STATES, STEPS } from "./schema.ts";
import type { Concept, State, Step } from "./schema.ts";
import type { Video } from "./video.ts";

/** The next step Robyn hasn't approved, or null once all three are. */
export const waitingStep = (concept: Concept): Step | null => STEPS.find((step) => !concept.approvals[step]) ?? null;

/** The step a concept is on and how far along it is. It comes from the approvals, so the two can't disagree. */
export function stateOf(concept: Concept): { step: Step; state: State } {
  const step = waitingStep(concept);
  return step ? { step, state: concept.ready === step ? "needs-approval" : "created" } : { step: "script", state: "accepted" };
}

/** Everything Robyn approves on the way to a finished video. The last two belong to storyboard-producer and video-producer. */
export const PARTS = [...STEPS, "storyboard", "video"] as const;
export type Part = (typeof PARTS)[number];
export const PART_STATES = [...STATES, "not-started", "later"] as const;
export type PartState = (typeof PART_STATES)[number];
export interface PartNow { part: Part; state: PartState; date: string | null; seen: string; /** Why its buttons aren't there, when they can't be used. */ held: string | null }

/** Every script approval is counted, so a storyboard made from an older one is noticed. */
export const scriptApprovals = (concept: Concept): number => concept.history.filter((h) => h.event.startsWith("Script approved: ")).length;
export const videoStamp = (video: Video): string => createHash("sha256").update(JSON.stringify(video)).digest("hex").slice(0, 16);

/** Each part's own state, in order. A part comes later until the one before it is accepted. */
export function partsOf(concept: Concept, conceptStamp: string, video: Video | undefined): PartNow[] {
  const now = stateOf(concept);
  const stale = video?.scriptApproval !== undefined && video.scriptApproval !== scriptApprovals(concept);
  const held = stale ? "The script was approved again, so Claude has to bring it into the video first." : video?.saved.length ? "The video is saved as finished, so this can’t change here." : null;
  let open = true;
  return PARTS.map((part): PartNow => {
    const own = part === "storyboard" || part === "video";
    const real: PartState = own ? (stale ? "created" : video?.states?.[part] ?? "not-started") : concept.approvals[part] ? "accepted" : now.step === part ? now.state : "later";
    const state = open ? real : "later";
    open &&= state === "accepted";
    const date = state !== "accepted" ? null : own ? video!.approvals.find((a) => a.what === (part === "video" ? "Finished video" : "Storyboard"))?.date ?? null : concept.approvals[part]!.date;
    return { part, state, date, seen: own ? (video ? videoStamp(video) : "") : conceptStamp, held: own ? held : null };
  });
}
/** The part being worked on now: the first one that isn't accepted, or the video once they all are. */
export const currentPart = (parts: PartNow[]): PartNow => parts.find((p) => p.state !== "accepted") ?? parts.at(-1)!;
