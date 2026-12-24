import type { Agent } from "./shared/agent.ts";
import { loadEnv } from "./shared/env.ts";

const AGENTS = ["research", "script", "factcheck", "assets", "voice", "thumbs", "metadata", "upload", "analytics"];
const [name = "", slug] = process.argv.slice(2);

try {
  if (!AGENTS.includes(name)) throw new Error(`Usage: npm run agent -- <${AGENTS.join("|")}> <episode-slug>`);
  loadEnv();
  const { default: agent } = (await import(`./${name}/index.ts`)) as { default: Agent };
  await agent(slug);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
