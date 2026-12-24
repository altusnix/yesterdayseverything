import { ROOT, pipelineEnabled, testMode } from "./env.ts";
import { readEpisode } from "./episode.ts";
import type { EpisodeStatus } from "./episode.ts";
import type { Status } from "./status.ts";

export interface AgentContext {
  root: string;
  testMode: boolean;
  /** Missing only for agents that don't work on one episode. */
  episode?: EpisodeStatus;
}

interface AgentOptions {
  name: string;
  /** The status an episode must have. Leave out for agents that don't work on one episode. */
  needs?: Status;
  run: (context: AgentContext) => Promise<void>;
}

export type Agent = (slug?: string, root?: string) => Promise<void>;

/** Every agent is made here, so the PIPELINE_ENABLED check always comes first. */
export function defineAgent({ name, needs, run }: AgentOptions): Agent {
  return async (slug, root = ROOT) => {
    if (!pipelineEnabled()) throw new Error(`${name} stopped: PIPELINE_ENABLED is off`);
    if (!needs) return run({ root, testMode: testMode() });
    if (!slug) throw new Error(`${name} needs an episode slug`);
    const episode = readEpisode(root, slug);
    if (episode.status !== needs) throw new Error(`${name} needs status ${needs}, but ${slug} is ${episode.status}`);
    return run({ root, testMode: testMode(), episode });
  };
}

/** Stands in until the plan's prompt for this agent is built. */
export const notBuiltYet = (prompt: number) => async (): Promise<void> => {
  throw new Error(`Not built yet. It comes with prompt ${prompt} in the business plan`);
};
