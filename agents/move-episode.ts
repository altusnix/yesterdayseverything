import { ROOT } from "./shared/env.ts";
import { moveEpisode } from "./shared/episode.ts";
import type { Status } from "./shared/status.ts";

// Has no way to pass an approval, so it can't set script_approved or publish_approved.
try {
  const [slug, to] = process.argv.slice(2);
  if (!slug || !to) throw new Error("Usage: npm run episode:move -- <episode-slug> <status>");
  console.log(`${slug} is now ${moveEpisode(ROOT, slug, to as Status).status}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
