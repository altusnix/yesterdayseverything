import type { Idea } from "./schema.ts";

const SMALL = new Set("a an and are as at be became but by did do does ever for from get got had has have how in into is it its last make made more most new night no not of off on one or our out over so than that the their them then there they this to two up was way we were what when where which who why will with you your".split(" "));
/** Words too common on this channel to mean two stories are the same. */
const COMMON = new Set("american america bridge canada chicago city detroit first great history island lake michigan ohio park river state story town world year".split(" "));

interface Word { root: string; name: boolean }
/** The words that matter in a title, cut to a rough root so "moved" and "moving" match. */
function wordsIn(title: string): Word[] {
  return (title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[\p{L}\p{N}]+(?:['’]\p{L}+)?/gu) ?? []).flatMap((word) => {
    const lower = word.toLowerCase().replace(/['’].*$/, "");
    if (SMALL.has(lower) || lower.length < 2) return [];
    const root = lower.length > 3 ? lower.replace(/(ings?|ed|es|s|e)$/, "") : lower;
    return COMMON.has(lower.replace(/s$/, "")) || COMMON.has(root) ? [] : [{ root, name: /^\p{Lu}/u.test(word) }];
  });
}

export interface Match { id: string; title: string; status: Idea["status"]; shared: string[] }

/** Ideas that may be the same story: they share an unusual name, or at least two words and half the title. Claude makes the final call. */
export function matches(title: string, ideas: readonly Idea[]): Match[] {
  const seen = new Map<string, number>();
  const known = ideas.map((idea) => {
    const titles = [idea.title, ...idea.alsoCalled].map(wordsIn);
    for (const root of new Set(titles.flat().map((w) => w.root))) seen.set(root, (seen.get(root) ?? 0) + 1);
    return { idea, titles };
  });
  const mine = new Set(wordsIn(title).map((w) => w.root));
  return known.flatMap(({ idea, titles }) => {
    let shared: string[] = [];
    let close = false;
    for (const words of titles) {
      const roots = new Set(words.map((w) => w.root));
      const both = [...roots].filter((root) => mine.has(root));
      const named = words.some((w) => w.name && mine.has(w.root) && seen.get(w.root)! <= 3);
      if (named || (both.length >= 2 && both.length >= Math.min(roots.size, mine.size) / 2)) close = true;
      if (both.length > shared.length) shared = both;
    }
    return close ? [{ id: idea.id, title: idea.title, status: idea.status, shared }] : [];
  }).sort((a, b) => b.shared.length - a.shared.length);
}
