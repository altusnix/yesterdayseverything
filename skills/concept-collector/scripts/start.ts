import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { FOLDERS, SECTIONS, WORKING } from "./schema.ts";
import type { Concept, Idea, Playlist } from "./schema.ts";
import { readJson, today, writeJson } from "./store.ts";

/** Records that a playlist was chosen today, which is what the rotation goes by. */
export function markChosen(data: string, playlistId: string): void {
  const playlists = readJson<Playlist[]>(data, "playlists.json");
  for (const p of playlists) if (p.id === playlistId) p.lastChosen = today();
  writeJson(data, "playlists.json", playlists);
}

/** Starts a concept folder from the idea Robyn chose. Every section is empty, and it waits on the pitch. */
export function startConcept(data: string, ideaId: string): string {
  const ideas = readJson<Idea[]>(data, "ideas.json");
  const idea = ideas.find((i) => i.id === ideaId);
  if (!idea) throw new Error(`No idea called ${ideaId}`);
  if (idea.status === "used" || idea.status === "rejected") throw new Error(`${ideaId} was already ${idea.status}`);
  if (FOLDERS.some((folder) => existsSync(join(data, "concepts", folder, idea.id)))) throw new Error(`${idea.id} already has a concept folder`);
  const concept: Concept = {
    slug: idea.id, idea: idea.id, title: idea.title, playlist: idea.playlist, alsoFits: idea.alsoFits, site: `${idea.playlist}/${idea.id}`,
    approvals: { pitch: null, concept: null, script: null },
    ready: null, finished: null, needsOk: [], history: [{ date: today(), event: "Started from an idea" }],
    sections: Object.fromEntries([...SECTIONS, ...WORKING].map((name) => [name, null])) as unknown as Concept["sections"],
  };
  const dir = join(data, "concepts/active", idea.id);
  mkdirSync(dir, { recursive: true });
  writeJson(dir, "concept.json", concept);
  idea.status = "chosen";
  writeJson(data, "ideas.json", ideas);
  markChosen(data, idea.playlist);
  return dir;
}
