import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Idea, Playlist } from "./schema.ts";
import { isDate, parseCsv, readJson, slugify, today, writeJson } from "./store.ts";

interface Found { title: string; series: string; note: string; date: string; from: string; used: boolean }

function fromBacklog(root: string): Found[] {
  const [header = [], ...rows] = parseCsv(readFileSync(join(root, "backlog/backlog.csv"), "utf8"));
  return rows.map((cells) => {
    const get = (name: string) => cells[header.indexOf(name)] ?? "";
    return { title: get("title"), series: get("series"), note: get("notes"), date: today(), from: `backlog/backlog.csv #${get("id")}`, used: get("status") === "published" };
  });
}

/** Reads topics written as "- Title: note" or as a ### heading with bullets, under a ## playlist. */
function fromTopics(root: string, file: string, used: boolean): Found[] {
  if (!existsSync(join(root, file))) return [];
  const found: Found[] = [];
  let series = "";
  let open: Found | undefined;
  for (const line of readFileSync(join(root, file), "utf8").split(/\r?\n/)) {
    if (line.startsWith("## ")) { series = line.slice(3).trim(); open = undefined; }
    else if (line.startsWith("### ")) found.push(open = { title: line.slice(4).trim(), series, note: "", date: today(), from: file, used });
    else if (open) { if (line.trim()) open.note += `${open.note && "\n"}${line.trim().replace(/^- /, "").replaceAll("**", "")}`; }
    else if (line.startsWith("- ") && series) {
      const [title = "", ...rest] = line.slice(2).split(": ");
      found.push({ title: title.trim(), series, note: rest.join(": ").trim(), date: today(), from: file, used });
    }
  }
  for (const topic of found) {
    const added = /\badded:? (\d{4}-\d{2}-\d{2})/i.exec(topic.note)?.[1];
    if (isDate(added)) topic.date = added!;
  }
  return found;
}

const linksIn = (note: string): string[] => [...note.matchAll(/https?:\/\/[^\s)]+/g)].map(([url]) => url);

/** Adds ideas that aren't in ideas.json yet. Only reads the backlog and topic files, and never changes an idea that's there, except to mark it used. */
export function importIdeas(data: string, root: string): { added: string[]; used: string[]; skipped: string[] } {
  const playlists = readJson<Playlist[]>(data, "playlists.json");
  const ideas = readJson<Idea[]>(data, "ideas.json");
  const result = { added: [] as string[], used: [] as string[], skipped: [] as string[] };
  for (const topic of [...fromBacklog(root), ...fromTopics(root, "topic-backlog.md", false), ...fromTopics(root, "topic-archive.md", true)]) {
    const id = slugify(topic.title);
    const known = ideas.find((i) => i.id === id);
    if (known) {
      if (topic.used && known.status !== "used") { known.status = "used"; result.used.push(id); }
      continue;
    }
    const playlist = playlists.find((p) => [p.name, ...p.otherNames].some((name) => name.toLowerCase() === topic.series.toLowerCase()));
    if (!playlist) { result.skipped.push(`${topic.title}: no playlist called ${topic.series}`); continue; }
    ideas.push({
      id, kind: "topic", title: topic.title, playlist: playlist.id, alsoFits: [], date: topic.date,
      status: topic.used ? "used" : "saved", reason: null, note: topic.note, links: linksIn(topic.note), from: topic.from, alsoCalled: [], different: [],
    });
    result.added.push(id);
  }
  writeJson(data, "ideas.json", ideas);
  return result;
}
