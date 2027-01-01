import { join } from "node:path";
import { parseArgs } from "node:util";
import { CACHE } from "../intake/review.ts";
import { ROOT } from "../shared/env.ts";
import { report, watch } from "./qa.ts";

// Only reads the episode, so it works with the pipeline switch off.
try {
  const { positionals: [slug], values: { root, cache } } = parseArgs({ allowPositionals: true, options: { root: { type: "string", default: ROOT }, cache: { type: "string", default: CACHE } } });
  if (!slug) throw new Error("Usage: npm run qa -- <slug>");
  const list = watch(root, slug, { cache });
  console.log(report(list, join(cache, slug, "qa/guide.txt")));
  if (list.some((w) => w.problems.length)) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
