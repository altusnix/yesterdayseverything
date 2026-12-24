import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readBacklog, setBacklogStatus, slugify } from "./backlog.ts";
import { checkMove } from "./status.ts";
import type { Approval, Status } from "./status.ts";

export interface EpisodeStatus {
  id: string;
  slug: string;
  title: string;
  series: string;
  status: Status;
  history: { status: Status; at: string; approval?: Approval }[];
}

export function episodeDir(root: string, slug: string): string {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error(`Not a valid episode slug: ${slug}`);
  return join(root, "episodes", slug);
}

const save = (root: string, episode: EpisodeStatus) =>
  writeFileSync(join(episodeDir(root, episode.slug), "status.json"), JSON.stringify(episode, null, 2) + "\n");

export function readEpisode(root: string, slug: string): EpisodeStatus {
  const file = join(episodeDir(root, slug), "status.json");
  if (!existsSync(file)) throw new Error(`No episode folder for ${slug}. Make one with: npm run episode:new -- <id>`);
  return JSON.parse(readFileSync(file, "utf8")) as EpisodeStatus;
}

/** Starts an episode folder from its backlog row. Never overwrites one. */
export function createEpisode(root: string, id: string): EpisodeStatus {
  const row = readBacklog(root).find((r) => r.id === id);
  if (!row) throw new Error(`No episode ${id} in backlog.csv`);
  if (row.status !== "idea") throw new Error(`Episode ${id} is already ${row.status}`);
  const slug = slugify(row.title);
  const dir = episodeDir(root, slug);
  if (existsSync(dir)) throw new Error(`episodes/${slug} already exists`);
  const episode: EpisodeStatus = {
    id, slug, title: row.title, series: row.series, status: "idea",
    history: [{ status: "idea", at: new Date().toISOString() }],
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brief.md"), `# ${row.title}\n\n- Series: ${row.series}\n- Notes: ${row.notes}\n`);
  save(root, episode);
  return episode;
}

/** The only way a status changes. Updates status.json and the backlog together. */
export function moveEpisode(root: string, slug: string, to: Status, approval?: Approval): EpisodeStatus {
  const episode = readEpisode(root, slug);
  checkMove(episode.status, to, approval);
  episode.status = to;
  episode.history.push({ status: to, at: new Date().toISOString(), ...(approval && { approval }) });
  setBacklogStatus(root, episode.id, to);
  save(root, episode);
  return episode;
}
