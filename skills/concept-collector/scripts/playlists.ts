import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { change } from "./change.ts";
import { topicPage } from "./init.ts";
import type { Playlist } from "./schema.ts";
import { readJson, slugify, writeJson } from "./store.ts";

/** Adds a playlist and its topic page. */
export function addPlaylist(data: string, name: string): string {
  const id = slugify(name);
  change(data, (dir) => {
    const playlists = readJson<Playlist[]>(dir, "playlists.json");
    const taken = playlists.find((p) => p.id === id || [p.name, ...p.otherNames].some((n) => n.toLowerCase() === name.toLowerCase()));
    if (taken) throw new Error(`There's already a playlist called ${taken.name}`);
    const playlist: Playlist = { id, name, otherNames: [], status: "on", weight: 1, lastChosen: null };
    writeJson(dir, "playlists.json", [...playlists, playlist]);
    mkdirSync(join(dir, "topics"), { recursive: true });
    writeFileSync(join(dir, "topics", `${id}.md`), topicPage(playlist), { flag: "wx" });
  });
  return id;
}

/** Renames a playlist, or changes its status or weight. Its id and its concepts stay as they are. */
export function changePlaylist(data: string, id: string, to: Partial<Pick<Playlist, "name" | "status" | "weight">>): void {
  change(data, (dir) => {
    const playlists = readJson<Playlist[]>(dir, "playlists.json");
    const playlist = playlists.find((p) => p.id === id);
    if (!playlist) throw new Error(`No playlist called ${id}. There's ${playlists.map((p) => p.id).join(", ")}`);
    if (to.name && to.name !== playlist.name) playlist.otherNames = [...playlist.otherNames.filter((n) => n !== to.name), playlist.name];
    Object.assign(playlist, to);
    writeJson(dir, "playlists.json", playlists);
  });
}
