import { ROOT } from "./shared/env.ts";
import { createEpisode } from "./shared/episode.ts";

try {
  const id = process.argv[2];
  if (!id) throw new Error("Usage: npm run episode:new -- <backlog id>");
  console.log(`Made episodes/${createEpisode(ROOT, id).slug}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
