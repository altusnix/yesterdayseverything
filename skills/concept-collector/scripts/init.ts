import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { FIELDS, FOLDERS, TOPIC_PARTS } from "./schema.ts";
import type { Playlist } from "./schema.ts";
import { readJson, toCsvLine } from "./store.ts";

const INBOX = `# Inbox

Paste links, notes and ideas under the line, any time. Your text is never deleted. Each run marks what it handled.

---
`;

export const topicPage = ({ name }: Playlist): string =>
  [`# ${name}`, ...TOPIC_PARTS.map((part) => `## ${part}\n\n- Placeholder: not written yet.`)].join("\n\n") + "\n";

/** Makes any missing file or folder, plus a page for each playlist. Never overwrites one. */
export function init(data: string): string[] {
  const made: string[] = [];
  const add = (file: string, text: string) => {
    const path = join(data, file);
    if (existsSync(path)) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    made.push(file);
  };
  for (const file of ["playlists.json", "ideas.json", "sources.json", "calendar.json", "corrections.json"]) add(file, "[]\n");
  add("keywords.csv", toCsvLine(FIELDS["keywords.csv"]));
  add("logs/youtube.csv", toCsvLine(FIELDS["logs/youtube.csv"]));
  add("logs/runs.jsonl", "");
  add("inbox.md", INBOX);
  // Git doesn't keep empty folders, so each one holds a small file.
  for (const folder of FOLDERS) add(`concepts/${folder}/.gitkeep`, "");
  for (const playlist of readJson<Playlist[]>(data, "playlists.json")) add(`topics/${playlist.id}.md`, topicPage(playlist));
  return made;
}
