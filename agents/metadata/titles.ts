import { join } from "node:path";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { readProduction, writeProduction } from "../shared/production.ts";

const HARD_LIMIT = 70;
/** Phones cut longer titles off. */
const AIM = { least: 30, most: 60 };
const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

/** What has to change, and what's only worth a look. */
export function checkTitle(title: string): { problems: string[]; notes: string[] } {
  const problems: string[] = [];
  const notes: string[] = [];
  if (title.length >= HARD_LIMIT) problems.push(`is ${title.length} characters. It has to be under ${HARD_LIMIT}`);
  else if (title.length > AIM.most) notes.push(`is ${title.length} characters, so phones may cut it off. Aim for 50 to ${AIM.most}`);
  if (/[<>]/.test(title)) problems.push("has < or >, which YouTube refuses");
  if ((title.match(/\b\p{Lu}{4,}\b/gu) ?? []).length > 1 || (title === title.toUpperCase() && /\p{L}/u.test(title))) problems.push("is in all capitals");
  if (title.length < AIM.least) notes.push("is very short. Check that it makes a clear promise");
  return { problems, notes };
}

export interface Titles { main: string; options: { title: string; approved: boolean; problems: string[]; notes: string[] }[]; tests: string[]; notes: string[] }

/** Checks the approved titles, and saves the three Robyn wants to test. New wording needs Robyn's yes. */
export function titles(root: string, slug: string, { pick = [], said = "", data = join(root, "concept-data") }: { pick?: readonly string[]; said?: string; data?: string } = {}): Titles {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const { concept } = findConcept(data, production.concept);
  const approved = [...new Set([concept.title, ...(concept.sections.titles?.options ?? [])])];
  if (pick.length) {
    const fresh = pick.filter((t) => !approved.includes(t));
    if (new Set(pick).size !== 3) throw new Error("Pick three different titles. YouTube tests up to three");
    if (!said.trim()) throw new Error("Robyn picks the titles. Ask, then add --said with Robyn's own words");
    const bad = pick.flatMap((t) => checkTitle(t).problems.map((p) => `“${t}” ${p}`));
    if (bad.length) throw new Error(bad.join("\n"));
    writeProduction(root, slug, { ...production, titles: { main: pick[0]!, tests: [...pick], said: said.trim(), fresh }, approvals: { ...production.approvals, video: null } });
  }
  const tests = pick.length ? [...pick] : production.titles?.tests ?? [];
  const notes = tests.flatMap((a, i) => tests.slice(0, i).flatMap((b) => {
    const [x, y] = [words(a), words(b)];
    const same = [...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size);
    return same > 0.7 ? [`“${b}” and “${a}” are nearly the same. A test needs a real difference`] : [];
  }));
  return { main: tests[0] ?? concept.title, options: [...new Set([...approved, ...tests])].map((title) => ({ title, approved: approved.includes(title), ...checkTitle(title) })), tests, notes };
}
