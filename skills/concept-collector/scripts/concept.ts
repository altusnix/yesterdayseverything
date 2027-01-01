import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { change } from "./change.ts";
import { FOLDERS, SECTIONS, STATES, STEPS, WORKING } from "./schema.ts";
import type { AssetTerm, Concept, Idea, SectionName, State, Step } from "./schema.ts";
import { markChosen } from "./start.ts";
import { stateOf } from "./state.ts";
import { readJson, today, writeJson, writeText } from "./store.ts";

type Folder = (typeof FOLDERS)[number];
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function findConcept(data: string, slug: string): { dir: string; folder: Folder; concept: Concept } {
  const folder = FOLDERS.find((f) => /^[a-z0-9-]+$/.test(slug) && existsSync(join(data, "concepts", f, slug, "concept.json")));
  if (!folder) throw new Error(`No concept called ${slug}`);
  const dir = join(data, "concepts", folder, slug);
  return { dir, folder, concept: readJson<Concept>(dir, "concept.json") };
}
/** Changes concept.json and adds a line to its history. */
function edit(data: string, slug: string, event: string | null, update: (concept: Concept, dir: string) => void): Concept {
  return change(data, (root) => {
    const { dir, concept } = findConcept(root, slug);
    update(concept, dir);
    if (event) concept.history.push({ date: today(), event });
    writeJson(dir, "concept.json", concept);
    return concept;
  });
}
function needWords(said: string, what: string): void {
  if (!said.trim()) throw new Error(`${what} needs Robyn's own words. Ask, and wait for the answer`);
}

/** What each approval covers. Anything not listed is covered by the script approval. */
const COVERS: Partial<Record<SectionName, Step>> = { direction: "pitch", uniqueness: "pitch", summary: "concept", plan: "concept" };
/** What has to be written before Robyn can approve a step. Validation checks the rest of the script step. */
const NEEDS: Record<Step, SectionName[]> = { pitch: ["uniqueness"], concept: ["summary", "plan"], script: [...SECTIONS] };
function needWritten(c: Concept, dir: string, step: Step): void {
  const missing: string[] = NEEDS[step].filter((name) => !c.sections[name]);
  if (step === "script") missing.push(...["script.md", "asset-search.json"].filter((file) => !existsSync(join(dir, file))));
  if (missing.length) throw new Error(`The ${step} isn't written yet. Missing ${missing.join(", ")}`);
  if (step === "script" && c.sections.factcheck!.result !== "pass") throw new Error("The script hasn't passed its fact-check yet");
}

export interface Write {
  title?: string; playlist?: string; alsoFits?: string[]; needsOk?: string[]; sections?: Partial<Concept["sections"]>;
  script?: string; assets?: AssetTerm[];
}
const WRITABLE = ["title", "playlist", "alsoFits", "needsOk", "sections", "script", "assets"];

/** Saves work on a concept. Refuses to touch anything Robyn already approved. */
export function writeSections(data: string, slug: string, input: Write): Concept {
  const names = Object.keys(input.sections ?? {}) as SectionName[];
  const odd = [...Object.keys(input).filter((k) => !WRITABLE.includes(k)), ...names.filter((n) => !([...SECTIONS, ...WORKING] as string[]).includes(n))];
  if (odd.length) throw new Error(`Can't write ${odd.join(", ")}. Use ${WRITABLE.join(", ")}`);
  return edit(data, slug, null, (c, dir) => {
    const locked = (step: Step) => c.approvals[step] ? step : null;
    const steps = new Set(names.map((n) => COVERS[n] ?? "script"));
    if (["title", "playlist", "alsoFits", "script", "assets"].some((k) => k in input)) steps.add("script");
    const step = c.approvals.script ? steps.size && "script" : [...steps].find(locked);
    if (step) throw new Error(`Robyn already approved the ${step}. Reopen it first: reopen ${slug} ${step}`);
    if (input.needsOk && c.needsOk.some((item) => !input.needsOk!.includes(item))) throw new Error("Only Robyn can clear something that needs an OK. Use the ok command");

    const { script, assets, sections, ...plain } = input;
    Object.assign(c, plain);
    Object.assign(c.sections, sections);
    // An old fact-check says nothing about new wording.
    if ((script !== undefined || sections?.facts) && !sections?.factcheck) c.sections.factcheck = null;
    if (script !== undefined) writeText(dir, "script.md", script.trimEnd() + "\n");
    if (assets) writeJson(dir, "asset-search.json", assets);
  });
}

/** Records Robyn's yes. The script approval also clears it for video, so everything has to be in place. */
export function approve(data: string, slug: string, step: Step, said: string): Concept {
  if (!STEPS.includes(step)) throw new Error(`Approve one of ${STEPS.join(", ")}`);
  needWords(said, "An approval");
  return edit(data, slug, `${capital(step)} approved: “${said.trim()}”`, (c, dir) => {
    if (c.approvals[step]) throw new Error(`The ${step} is already approved`);
    const earlier = STEPS.slice(0, STEPS.indexOf(step)).find((s) => !c.approvals[s]);
    if (earlier) throw new Error(`The ${earlier} has to be approved before the ${step}`);
    needWritten(c, dir, step);
    if (step === "script" && c.needsOk.length) throw new Error(`Robyn still has to OK: ${c.needsOk.join("; ")}`);
    c.approvals[step] = { by: "Robyn", date: today() };
    c.ready = null;
    if (step === "script") c.finished = today();
    if (step === "pitch") markChosen(join(dir, "../../.."), c.playlist);
  });
}

/** Clears an approval and any after it, so the work can change. Robyn has to approve again. */
export const reopen = (data: string, slug: string, step: Step, why: string): Concept =>
  edit(data, slug, `${capital(step)} reopened: ${why}`, (c) => {
    if (!STEPS.includes(step) || !c.approvals[step]) throw new Error(`The ${step} isn't approved, so there's nothing to reopen`);
    if (!why.trim()) throw new Error("Say why it's being reopened");
    for (const s of STEPS.slice(STEPS.indexOf(step))) c.approvals[s] = null;
    c.ready = null;
    c.finished = null;
  });

/** Says the current step is ready for Robyn, or takes that back. It never approves anything. */
export function markReady(data: string, slug: string, ready = true): Concept {
  const { step, state } = stateOf(findConcept(data, slug).concept);
  return edit(data, slug, ready ? `${capital(step)} needs approval` : `${capital(step)} moved back to created`, (c, dir) => {
    if (state === "accepted") throw new Error("Every step is approved. Reopen one first");
    if ((state === "needs-approval") === ready) throw new Error(`The ${step} is already ${ready ? "waiting for approval" : "at created"}`);
    if (ready) needWritten(c, dir, step);
    c.ready = ready ? step : null;
  });
}

/** Changes whenever the concept does, so a click on an old page can't approve work Robyn hasn't seen. */
export function stampOf(dir: string): string {
  const hash = createHash("sha256");
  for (const file of ["concept.json", "script.md", "asset-search.json"]) hash.update(existsSync(join(dir, file)) ? readFileSync(join(dir, file)) : "").update("\0");
  return hash.digest("hex").slice(0, 16);
}

export interface Click { concept: string; step: Step; state: State; seen: string; note?: string }
/** Saves Robyn's click on the site. Accepted is an approval, and moving back from it reopens that step. */
export function setState(data: string, { concept: slug, step, state, seen, note = "" }: Click): { step: Step; state: State } {
  if (!STATES.includes(state) || !STEPS.includes(step) || typeof slug !== "string" || typeof note !== "string") throw new Error("That isn't a state the site uses");
  const { dir, folder, concept } = findConcept(data, slug);
  if (folder !== "active") throw new Error("This concept is put away. Ask Claude to bring it back first");
  if (stampOf(dir) !== seen) throw new Error("This concept changed after you opened the page. Reload it and look again");
  const approved = Boolean(concept.approvals[step]);
  if (!approved && stateOf(concept).step !== step) throw new Error(`The concept isn't on the ${step} step`);
  if (state === "accepted") approve(data, slug, step, `Accepted on the site${note.trim() && `: ${note.trim()}`}`);
  else {
    if (approved) reopen(data, slug, step, note.trim());
    if (!approved || state === "needs-approval") markReady(data, slug, state === "needs-approval");
  }
  return stateOf(findConcept(data, slug).concept);
}

/** Clears one thing that needed Robyn's OK, such as naming a living person. */
export function okItem(data: string, slug: string, item: string, said: string): Concept {
  needWords(said, "An OK");
  return edit(data, slug, `Robyn OK’d “${item}”: “${said.trim()}”`, (c) => {
    if (!c.needsOk.includes(item)) throw new Error(`That isn't on the list. It has: ${c.needsOk.join("; ") || "nothing"}`);
    c.needsOk = c.needsOk.filter((x) => x !== item);
  });
}

const IDEA_STATUS: Record<Folder, Idea["status"]> = { active: "chosen", saved: "saved", used: "used" };

/** Moves a concept between active, saved and used. Dropping one saves it and marks its idea rejected, so it's never offered again. */
export function moveConcept(data: string, slug: string, to: Folder, { note = "", drop = false }: { note?: string; drop?: boolean } = {}): void {
  if (!FOLDERS.includes(to)) throw new Error(`Move it to one of ${FOLDERS.join(", ")}`);
  if (drop && !note.trim()) throw new Error("Ask Robyn for a one-word reason first");
  change(data, (root) => {
    const { dir, folder, concept } = findConcept(root, slug);
    if (to === "used" && !concept.finished) throw new Error(`${slug} isn't finished, so it can't be used yet`);
    if (folder === to && !drop) throw new Error(`${slug} is already in ${to}`);
    concept.history.push({ date: today(), event: drop ? `Dropped: ${note}` : `Moved from ${folder} to ${to}${note && `: ${note}`}` });
    writeJson(dir, "concept.json", concept);
    if (folder !== to) renameSync(dir, join(root, "concepts", to, slug));
    const ideas = readJson<Idea[]>(root, "ideas.json");
    for (const idea of ideas) if (idea.id === concept.idea) {
      idea.status = drop ? "rejected" : IDEA_STATUS[to];
      idea.reason = note.trim() || null;
    }
    writeJson(root, "ideas.json", ideas);
    if (to === "active") markChosen(root, concept.playlist);
  });
}
