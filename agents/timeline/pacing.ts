import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readProduction } from "../shared/production.ts";

// Starting points from the playbook. references/playbook.md says which are YouTube's rules and which are only advice.
export const LIMITS = {
  /** The longest one picture holds in the first minute, and after it. */
  early: 7, still: 12,
  /** The longest stretch without something the viewer hasn't seen yet. */
  fresh: 60,
  /** The shortest a picture in a b-roll run stays up. Faster than this starts to flicker. */
  cut: 1.5,
  /** Words a second, so there's time to read on-screen words twice. */
  reading: 2.5,
  /** Seconds to take in a drawn map, and more for each place on it. */
  map: 3, place: 0.75,
};

/** One thing on screen: a picture, a close-up of one, or something drawn. */
export interface Look { shot: number; key: string; seconds: number; still: boolean; words: number; map?: number; card?: boolean }

/** Where a video drags, rushes, or shows words too briefly. Works on estimates and on real times. */
export function pace(looks: readonly Look[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  let [at, fresh] = [0, 0];
  for (const look of looks) {
    const say = (problem: string) => problems.push(`Shot ${look.shot}: ${problem}`);
    const long = `${Math.round(look.seconds)} seconds`;
    if (look.still && look.seconds > LIMITS.still) say(`holds one picture for about ${long}. The most is ${LIMITS.still}`);
    else if (look.still && at < 60 && look.seconds > LIMITS.early) say(`holds one picture for about ${long} in the first minute. The most there is ${LIMITS.early}. Split it, or use b-roll`);
    const needed = look.map === undefined ? look.words / LIMITS.reading : LIMITS.map + LIMITS.place * look.map;
    if (!look.card && needed > look.seconds + 0.05) say(look.map === undefined ? `its words need about ${Math.ceil(needed)} seconds to read twice, and it's up for ${look.seconds.toFixed(1)}` : `this map needs about ${Math.ceil(needed)} seconds to follow, and it's up for ${look.seconds.toFixed(1)}`);
    if (!seen.has(look.key)) { seen.add(look.key); fresh = at; }
    at += look.seconds;
    if (at - fresh > LIMITS.fresh) { say(`nothing new has come on screen for over ${LIMITS.fresh} seconds`); fresh = at; }
  }
  return problems;
}

/** The kinds of shot in order, with repeats in a row counted once. */
const rhythm = (types: readonly string[]) => types.filter((t, i) => t !== types[i - 1]);
function alike(a: readonly string[], b: readonly string[]): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const next = [0];
    b.forEach((y, j) => next.push(x === y ? row[j]! + 1 : Math.max(row[j + 1]!, next[j]!)));
    row = next;
  }
  return row.at(-1)! / Math.max(a.length, b.length, 1);
}

interface Kind { type: string; lines?: [number, number] }
/** How much this storyboard repeats the last three. YouTube won't pay for videos that feel made from a template. */
export function sameness(root: string, slug: string, shots: readonly Kind[]): string[] {
  const dir = join(root, "episodes");
  const others = (existsSync(dir) ? readdirSync(dir) : []).filter((s) => s !== slug && existsSync(join(dir, s, "storyboard.json")))
    .map((s) => ({ slug: s, at: readProduction(root, s)?.stages.storyboard?.at ?? "", types: (JSON.parse(readFileSync(join(dir, s, "storyboard.json"), "utf8")) as { shots: Kind[] }).shots.map((x) => x.type) }))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
  const types = shots.map((s) => s.type);
  const chapters = (list: readonly string[]) => list.filter((t) => t === "chapter").length;
  const notes = others.flatMap((o) => {
    const [mine, theirs] = [rhythm(types), rhythm(o.types)];
    if (mine.length >= 5 && mine.slice(0, 5).join() === theirs.slice(0, 5).join()) return [`Opens with the same kinds of shot, in the same order, as ${o.slug}`];
    const share = alike(mine, theirs);
    return mine.length >= 8 && share >= 0.8 ? [`${Math.round(share * 100)}% of its shot order matches ${o.slug}`] : [];
  });
  if (others.length === 3 && chapters(types) && others.every((o) => chapters(o.types) === chapters(types))) notes.push(`The last three videos also have ${chapters(types)} chapters`);
  return notes;
}
