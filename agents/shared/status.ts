export const STATUSES = [
  "idea",
  "researched",
  "scripted",
  "script_approved",
  "produced",
  "uploaded_private",
  "publish_approved",
  "scheduled",
  "published",
] as const;

export type Status = (typeof STATUSES)[number];

/** Robyn's approval: the script approved in concept-collector, a merged script pull request, or the approved upload. */
export interface Approval {
  by: string;
  link: string;
  /** The day Robyn gave it, when that's earlier than the move. */
  date?: string;
}

const GATES: readonly Status[] = ["script_approved", "publish_approved"];

// TODO (prompt 10): confirm the approval with GitHub. For now this only checks that one was given.
/** Throws unless the move is the next step, or a Gate 2 rejection back to produced. */
export function checkMove(from: Status, to: Status, approval?: Approval): void {
  if (from === "uploaded_private" && to === "produced") return;
  if (!STATUSES.includes(from) || STATUSES.indexOf(to) !== STATUSES.indexOf(from) + 1) {
    throw new Error(`Status can't move from ${from} to ${to}`);
  }
  if (GATES.includes(to) && !(approval?.by.trim() && approval.link.trim())) {
    throw new Error(`Only Robyn can set ${to}. It needs who approved it and a link to the approval`);
  }
}
