import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import type { Source } from "../../skills/concept-collector/scripts/schema.ts";
import { readJson } from "../../skills/concept-collector/scripts/store.ts";
import type { AssetEntry } from "../intake/assets.ts";
import { episodeDir } from "../shared/episode.ts";
import { put, readProduction } from "../shared/production.ts";
import { MAP_CREDIT } from "../timeline/geo.ts";

/** YouTube's limit for a description, in bytes. It also refuses < and >. https://developers.google.com/youtube/v3/docs/videos */
export const MOST_BYTES = 5000;

export type Credited = AssetEntry & { creator?: string; date?: string; collection?: string; source_url?: string; on_screen_credit?: string };

/** The Creative Commons license in some rights wording, with its link, or null when there isn't one. */
export function license(rights: string): { name: string; url: string | null } | null {
  const found = /(?:\bcc|creative commons)[\s-]*(?:by|attribution)([\s-]*(?:sa\b|share[\s-]?alike))?[^\d]{0,15}(\d\.\d)?/i.exec(rights)
    ?? /creativecommons\.org\/licenses\/by(-sa)?\/(\d\.\d)/i.exec(rights);
  if (!found) return null;
  const [, alike, version] = found;
  return { name: `CC BY${alike ? "-SA" : ""}${version ? ` ${version}` : ""}`, url: version ? `https://creativecommons.org/licenses/by${alike ? "-sa" : ""}/${version}/` : null };
}

/** The credit shown on screen. Creative Commons work always names its creator and license. */
export function onScreen(entry: Credited): string | null {
  if (entry.ai_generated) return "AI reconstruction";
  const cc = license(entry.rights_statement);
  if (!entry.on_screen_credit || !cc) return entry.on_screen_credit ?? null;
  return [entry.on_screen_credit, entry.creator && !entry.on_screen_credit.includes(entry.creator) && entry.creator, cc.name].filter(Boolean).join(", ");
}

const clean = (text: string) => text.replaceAll("<", "‹").replaceAll(">", "›");
const bytes = (text: string) => Buffer.byteLength(text, "utf8");

/** One full credit: title, creator, date, collection, license or rights, link. */
function line(entry: Credited, moved: boolean): string {
  const cc = license(entry.rights_statement);
  const title = entry.title.replace(/^Filler:\s*/, "").split(/,\s*/).slice(0, entry.title.startsWith("Filler:") ? 4 : undefined).join(", ");
  const rights = entry.ai_generated ? "AI-made image" : cc ? `${cc.name}${cc.url ? ` (${cc.url})` : ""}${moved ? ", panned and zoomed" : ""}` : entry.rights_statement.replace(/\s+/g, " ").slice(0, 160);
  return [title, entry.creator, entry.date, entry.collection, rights, entry.source_url].filter(Boolean).map((p) => String(p).replace(/\.$/, "")).join(". ");
}

export interface Credits { description: string; bytes: number; required: number; others: number; shortened: boolean; problems: string[]; files: string[] }

/** Builds the YouTube description from the approved one, with every source and every asset the storyboard uses. */
export function credits(root: string, slug: string, { data = join(root, "concept-data") }: { data?: string } = {}): Credits {
  const production = readProduction(root, slug);
  const here = episodeDir(root, slug);
  if (!production || !existsSync(join(here, "storyboard.json"))) throw new Error("Credits come from the pictures the storyboard uses, so make the storyboard first");
  const { shots } = readJson<{ shots: { type?: string; asset?: string; move?: string }[] }>(here, "storyboard.json");
  const { concept } = findConcept(data, production.concept);
  const approved = concept.sections.description?.text;
  if (!approved) throw new Error("The concept has no description. That's a job for concept-collector");

  const problems: string[] = [];
  const used = readJson<Credited[]>(here, "rights.json").filter((e) => shots.some((s) => s.asset === e.file));
  const lines = used.map((entry) => ({ entry, cc: license(entry.rights_statement), text: line(entry, shots.some((s) => s.asset === entry.file && s.move)) }));
  for (const { entry, cc } of lines) {
    if (cc && !entry.creator) problems.push(`${entry.title}: ${cc.name} needs the creator's name`);
    if (cc && !cc.url) problems.push(`${entry.title}: the license version is missing, so it can't be linked`);
    if (!entry.source_url) problems.push(`${entry.title}: no link to where it came from`);
  }
  const cited = new Set(readFileSync(join(here, "script.md"), "utf8").match(/\bS\d+(?=\])/g));
  for (const s of readJson<Source[]>(data, "sources.json")) if (cited.has(s.id) && !approved.includes(s.url)) problems.push(`The script uses ${s.id} (${s.title}), but the description doesn't list it`);
  const blanks = approved.match(/\[[^\]\n]+\]/g);
  if (blanks) problems.push(`Still to fill in: ${[...new Set(blanks)].join(", ")}`);

  const required = lines.filter((l) => l.cc).map((l) => l.text);
  const rest = lines.filter((l) => !l.cc);
  const place = (block: string) => {
    const at = approved.search(/^About this video:/m);
    return clean(at < 0 ? `${approved.trimEnd()}\n\n${block}\n` : `${approved.slice(0, at)}${block}\n\n${approved.slice(at)}`.trimEnd() + "\n");
  };
  const heading = "Image and film credits";
  const maps = shots.some((s) => s.type === "drawn-map") ? [MAP_CREDIT] : [];
  let description = lines.length || maps.length ? place([heading, ...required, ...rest.map((l) => l.text), ...maps].join("\n")) : clean(approved);
  const shortened = bytes(description) > MOST_BYTES;
  if (shortened) {
    // Licensed work keeps its full credit. The rest is named by collection, and listed in full in credits.md.
    const groups = [...new Set(rest.map((l) => (l.entry.collection ?? "Unknown").split(",")[0]!))];
    description = place([heading, ...required, groups.length && `Also from: ${groups.join(", ")}`, ...maps].filter(Boolean).join("\n"));
    if (bytes(description) > MOST_BYTES) problems.push(`The description is ${bytes(description)} bytes and YouTube allows ${MOST_BYTES}. Ask Robyn what to shorten. Never drop a source or a licensed credit`);
  }
  put(join(here, "description.txt"), description);
  put(join(here, "credits.md"), [`# Credits: ${concept.title}`, "## Must be credited", ...(required.length ? required.map((t) => `- ${t}`) : ["- None"]), "## Also used", ...(rest.length || maps.length ? [...rest.map((l) => l.text), ...maps].map((t) => `- ${t}`) : ["- None"])].join("\n") + "\n");
  return { description, bytes: bytes(description), required: required.length, others: rest.length, shortened, problems, files: [join(here, "description.txt"), join(here, "credits.md")] };
}
