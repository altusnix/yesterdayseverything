import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { KINDS, add, setIdea } from "./add.ts";
import type { Kind } from "./add.ts";
import { change } from "./change.ts";
import { approve, findConcept, markReady, moveConcept, okItem, reopen, writeSections } from "./concept.ts";
import type { Write } from "./concept.ts";
import { matches } from "./duplicates.ts";
import { importIdeas } from "./import.ts";
import { handled, inbox } from "./inbox.ts";
import { init } from "./init.ts";
import { addPlaylist, changePlaylist } from "./playlists.ts";
import { overview, results, suggest } from "./read.ts";
import { IDEA_STATUSES } from "./schema.ts";
import type { AssetTerm, Idea, Playlist, Step } from "./schema.ts";
import { librarySite } from "./serve.ts";
import { DEFAULT_EPISODES, DEFAULT_KIT, DEFAULT_LIBRARY, DEFAULT_SITE, buildSite } from "./site.ts";
import { startConcept } from "./start.ts";
import { DEFAULT_DATA, REPO, readJson, today } from "./store.ts";
import { sessionUsage } from "./usage.ts";
import { validate } from "./validate.ts";

const HELP = `Usage: concepts <command> [--data <folder>] [--site <folder>]

Read
  overview                              what's waiting, the inbox, past reasons and results
  suggest                               ranked playlists, saved ideas, anniversaries, what not to repeat
  compare "<title>" ...                 look for ideas that may be the same story
  results                               compare published videos, once there are five
  usage [--since <time>]                this session's tokens and estimated cost
  validate                              check every data file

Concepts
  start <idea id>                       start a concept from the topic Robyn chose
  write <slug> <file.json> [--script <file.md>] [--assets <file.json>]
                                        save sections. Use - instead of the JSON file to skip it
  ready <slug> [no]                     mark the current step as needing approval, or take that back
  approve <slug> <step> --said "..."    record Robyn's yes to the pitch, concept or script
  ok <slug> "<item>" --said "..."       record Robyn's OK on one flagged item
  reopen <slug> <step> --why "..."      clear an approval so the work can change
  move <slug> active|saved|used [--why "..."]
  drop <slug> --why "<reason>"          keep it, but never offer it again

Small jobs
  add <kind> <file.json>                add ${KINDS.join(", ")}. A file can hold one or a list
  idea <id> <status> [--why "..."]      change an idea to ${IDEA_STATUSES.join(", ")}
  playlist add "<name>"
  playlist rename <id> "<name>"
  playlist pause|resume|drop <id>
  playlist weight <id> <number>
  inbox                                 notes that haven't been handled
  handled <line> "<what happened>"      mark an inbox note as handled
  import                                add new ideas from the backlog and topic files
  init                                  make any missing data files
  site [--kit <folder>]                 check the data, then rebuild the site
  serve [--port <number>]               show the site on this Mac and save clicks in the library`;

const show = (value: unknown) => console.log(JSON.stringify(value, null, 2));
const json = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8")) as T;

function playlist(data: string, [action, id = "", value = ""]: string[]): string {
  if (!id) throw new Error(HELP);
  if (action === "add") return `Added ${addPlaylist(data, id)} and its topic page`;
  if (action === "rename" && value) changePlaylist(data, id, { name: value });
  else if (action === "weight" && value) changePlaylist(data, id, { weight: Number(value) });
  else if (action === "pause" || action === "resume" || action === "drop") changePlaylist(data, id, { status: ({ pause: "paused", resume: "on", drop: "dropped" } as const)[action] });
  else throw new Error(HELP);
  return `Changed ${id}: ${JSON.stringify(readJson<Playlist[]>(data, "playlists.json").find((p) => p.id === id))}`;
}

try {
  const { positionals: [command, ...rest], values } = parseArgs({
    allowPositionals: true,
    options: {
      data: { type: "string", default: DEFAULT_DATA }, site: { type: "string", default: DEFAULT_SITE }, kit: { type: "string", default: DEFAULT_KIT },
      library: { type: "string", default: DEFAULT_LIBRARY }, episodes: { type: "string", default: DEFAULT_EPISODES }, port: { type: "string", default: "8795" },
      session: { type: "string" }, since: { type: "string" }, said: { type: "string", default: "" }, why: { type: "string", default: "" },
      script: { type: "string" }, assets: { type: "string" },
    },
  });
  const { data, said, why } = values;
  const [first = "", second = ""] = rest;
  const need = (...given: string[]) => { if (given.some((g) => !g)) throw new Error(HELP); };

  switch (command) {
    case "overview": show(overview(data)); break;
    case "suggest": show(suggest(data, today())); break;
    case "results": show(results(data)); break;
    case "inbox": show(inbox(data)); break;
    case "compare": {
      need(first);
      const ideas = readJson<Idea[]>(data, "ideas.json");
      show(rest.map((title) => ({ title, mayRepeat: matches(title, ideas) })));
      break;
    }
    case "usage": {
      const session = values.session ?? process.env.CLAUDE_CODE_SESSION_ID;
      if (!session) throw new Error("Which session? Add --session <id>");
      show(sessionUsage(session, { since: values.since }));
      break;
    }
    case "validate": {
      const { errors, warnings } = validate(data);
      for (const line of warnings) console.log(`Warning: ${line}`);
      for (const line of errors) console.error(`Problem: ${line}`);
      if (errors.length) throw new Error(`${errors.length} problems found`);
      console.log("Everything passes");
      break;
    }
    case "start":
      need(first);
      change(data, (dir) => startConcept(dir, first));
      console.log(`Started ${findConcept(data, first).dir}`);
      break;
    case "write":
      need(first, second);
      writeSections(data, first, {
        ...(second === "-" ? {} : json<Write>(second)),
        ...(values.script && { script: readFileSync(values.script, "utf8") }), ...(values.assets && { assets: json<AssetTerm[]>(values.assets) }),
      });
      console.log(`Saved ${first}`);
      break;
    case "approve": {
      need(first, second);
      const { finished } = approve(data, first, second as Step, said);
      console.log(`Recorded Robyn's approval of the ${second}${finished ? ". It's cleared for video. The storyboard comes next" : ""}`);
      break;
    }
    case "ready": need(first); markReady(data, first, second !== "no"); console.log(second === "no" ? `${first} is back at created` : `${first} needs Robyn's approval`); break;
    case "ok": need(first, second); okItem(data, first, second, said); console.log(`Recorded Robyn's OK on ${second}`); break;
    case "reopen": need(first, second); reopen(data, first, second as Step, why); console.log(`Reopened the ${second}. It needs Robyn's approval again`); break;
    case "move": need(first, second); moveConcept(data, first, second as "active", { note: why }); console.log(`Moved ${first} to ${second}`); break;
    case "drop": need(first); moveConcept(data, first, "saved", { note: why, drop: true }); console.log(`Dropped ${first}. It's kept in saved`); break;
    case "add": need(first, second); console.log(`Added ${add(data, first as Kind, json(second)).join(", ")}`); break;
    case "idea": need(first, second); setIdea(data, first, second as Idea["status"], why || null); console.log(`${first} is now ${second}`); break;
    case "playlist": console.log(playlist(data, rest)); break;
    case "handled": need(first, second); handled(data, Number(first), second); console.log(`Marked line ${first} as handled`); break;
    case "import": {
      const { added, used, skipped } = change(data, (dir) => importIdeas(dir, REPO));
      console.log(`Added ${added.length} ideas and marked ${used.length} used`);
      for (const line of skipped) console.log(`Skipped ${line}`);
      break;
    }
    case "init": { const made = init(data); console.log(made.length ? `Made ${made.join(", ")}` : "Nothing was missing"); break; }
    case "site": {
      const { pages, notOurs } = buildSite({ data, site: values.site, kit: values.kit, library: values.library, episodes: values.episodes });
      console.log(`Built ${pages} pages. Open ${values.site}/index.html`);
      for (const file of notOurs) console.log(`Left alone, because this script didn't make it: ${file}`);
      break;
    }
    case "serve":
      librarySite({ data, site: values.site, kit: values.kit, library: values.library, episodes: values.episodes })
        .on("error", (error: NodeJS.ErrnoException) => { console.error(error.code === "EADDRINUSE" ? `Port ${values.port} is busy. Something else is already using it` : error.message); process.exitCode = 1; })
        .listen(Number(values.port), "127.0.0.1", () => console.log(`The site is at http://localhost:${values.port}\nPress Control-C to stop`));
      break;
    default: throw new Error(HELP);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
