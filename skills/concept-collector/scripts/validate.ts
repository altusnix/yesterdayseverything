import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FIELDS, FOLDERS, IDEA_STATUSES, PURPOSES, SECTIONS, SOURCED_PARTS, STATUSES, STEPS, TAGS, TOPIC_PARTS, WORKING } from "./schema.ts";
import type { AssetTerm, CalendarEntry, Concept, Correction, Fact, Idea, Playlist, Run, Source } from "./schema.ts";
import { waitingStep } from "./state.ts";
import { isDate, parseCsv, readJson } from "./store.ts";

export interface Report { errors: string[]; warnings: string[] }
type File = keyof typeof FIELDS;

const WRITERS = ["ai", "robyn", "source"];
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isUrl = (value: unknown) => typeof value === "string" && /^https?:\/\/\S+$/.test(value);
const isScore = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;
const isCount = (value: unknown) => typeof value === "number" && value >= 0;
const tagsIn = (text: string) => [...new Set([...text.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]!))];
/** Counts spoken words, leaving out source tags. */
export const wordCount = (text: string) => text.replace(/\[S\d+\]/g, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const count = (text: string) => text.replace(/\B(?=(\d{3})+$)/g, ",");

export function validate(data: string): Report {
  const errors: string[] = [];
  const warnings: string[] = [];
  const check = (ok: unknown, message: string): void => { if (!ok) errors.push(message); };

  const has = (file: string, dir = data, label = file): boolean => {
    const found = existsSync(join(dir, file));
    check(found, `${label} is missing`);
    return found;
  };
  const load = <T>(file: string, dir = data, label = file): T | null => {
    if (!has(file, dir, label)) return null;
    try { return readJson<T>(dir, file); } catch (error) { errors.push(`${label} isn't valid JSON: ${(error as Error).message}`); return null; }
  };
  /** Reports missing and unknown fields. Returns whether the row is safe to read. */
  const fieldsOk = (row: unknown, file: File, label: string): boolean => {
    if (typeof row !== "object" || row === null || Array.isArray(row)) { errors.push(`${label} isn't an entry with fields`); return false; }
    const missing = FIELDS[file].filter((f) => !(f in row));
    const unknown = Object.keys(row).filter((f) => !(FIELDS[file] as readonly string[]).includes(f));
    check(!missing.length, `${label} is missing ${missing.join(", ")}`);
    check(!unknown.length, `${label} has unknown fields: ${unknown.join(", ")}`);
    return !missing.length;
  };
  /** Every id in a file, even from entries with a missing field, so one mistake is only reported once. */
  const ids: Partial<Record<File, Set<string>>> = {};
  const loadList = <T extends { id: string }>(file: File): T[] => {
    const rows = load<T[]>(file);
    if (!rows) return [];
    if (!Array.isArray(rows)) { errors.push(`${file} isn't a list`); return []; }
    ids[file] = new Set(rows.flatMap((row) => row?.id ?? []));
    const good = rows.filter((row, i) => fieldsOk(row, file, `${file} ${(row as T | null)?.id ?? `entry ${i + 1}`}`));
    good.forEach((row, i) => {
      check(isText(row.id), `${file} entry ${i + 1}: id is empty`);
      check(good.findIndex((r) => r.id === row.id) === i, `${file} ${row.id}: this id is used twice`);
    });
    return good;
  };

  const playlists = loadList<Playlist>("playlists.json");
  const sources = new Map(loadList<Source>("sources.json").map((s) => [s.id, s]));
  const inPlaylists = (id: string, label: string) => check(ids["playlists.json"]?.has(id), `${label}: no playlist called ${id}`);
  const inSources = (id: string, label: string) => check(ids["sources.json"]?.has(id), `${label}: ${id} isn't in sources.json`);

  const names = playlists.flatMap((p) => [p.name, ...p.otherNames].map((n) => n.toLowerCase()));
  check(new Set(names).size === names.length, "playlists.json: a name is used twice");
  for (const p of playlists) {
    const at = `playlists.json ${p.id}`;
    check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id), `${at}: id needs lowercase words joined by hyphens`);
    check(isText(p.name), `${at}: name is empty`);
    check(STATUSES.includes(p.status), `${at}: status must be one of ${STATUSES.join(", ")}`);
    check(typeof p.weight === "number" && p.weight > 0, `${at}: weight must be more than 0`);
    check(p.lastChosen === null || isDate(p.lastChosen), `${at}: lastChosen isn't a date`);
  }
  for (const s of sources.values()) {
    const at = `sources.json ${s.id}`;
    check(/^S\d+$/.test(s.id), `${at}: id must look like S1`);
    check(isText(s.title), `${at}: title is empty`);
    check(isUrl(s.url), `${at}: url isn't a link`);
    check(["primary", "secondary"].includes(s.type), `${at}: type must be primary or secondary`);
    check(s.score === null || isScore(s.score), `${at}: score must be 1 to 5, or null`);
    check(s.score === null || isText(s.scoreReason), `${at}: score needs a reason`);
    check(s.lastOpened === null || isDate(s.lastOpened), `${at}: lastOpened isn't a date`);
  }
  for (const idea of loadList<Idea>("ideas.json")) {
    const at = `ideas.json ${idea.id}`;
    check(["topic", "pitch"].includes(idea.kind), `${at}: kind must be topic or pitch`);
    check(isText(idea.title), `${at}: title is empty`);
    for (const id of [idea.playlist, ...idea.alsoFits]) inPlaylists(id, at);
    check(isDate(idea.date), `${at}: date isn't a date`);
    check(IDEA_STATUSES.includes(idea.status), `${at}: status must be one of ${IDEA_STATUSES.join(", ")}`);
    check(idea.links.every(isUrl), `${at}: a link isn't a link`);
    check(idea.different.every((d) => isText(d.from) && isText(d.why)), `${at}: say what it's different from, and why`);
  }
  for (const entry of loadList<CalendarEntry>("calendar.json")) {
    const at = `calendar.json ${entry.id}`;
    inPlaylists(entry.playlist, at);
    inSources(entry.source, at);
    check(isDate(entry.date), `${at}: date isn't a date`);
    check(isText(entry.event), `${at}: event is empty`);
  }

  const folders = FOLDERS.flatMap((folder) => {
    const dir = join(data, "concepts", folder);
    if (!has(`concepts/${folder}`)) return [];
    return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => ({ slug: e.name, dir: join(dir, e.name) }));
  });
  const sites = new Set<string>();
  for (const [i, { slug, dir }] of folders.entries()) {
    check(folders.findIndex((f) => f.slug === slug) === i, `${slug} is in two folders`);
    try { checkConcept(slug, dir); } catch (error) { errors.push(`${slug}: a section has the wrong shape: ${(error as Error).message}`); }
  }

  for (const c of loadList<Correction>("corrections.json")) {
    const at = `corrections.json ${c.id}`;
    check(folders.some((f) => f.slug === c.concept), `${at}: no concept called ${c.concept}`);
    inSources(c.source, at);
    check(isDate(c.date), `${at}: date isn't a date`);
    check(isText(c.wrong) && isText(c.fix), `${at}: say what was wrong and the fix`);
  }

  for (const { id } of playlists) checkTopicPage(`topics/${id}.md`);

  checkCsv("keywords.csv", (row, at) => {
    check(isText(row.term), `${at}: term is empty`);
    if (row.playlist) inPlaylists(row.playlist, at);
    check(!row.concept || folders.some((f) => f.slug === row.concept), `${at}: no concept called ${row.concept}`);
    check(isDate(row.date), `${at}: date isn't a date`);
    check((PURPOSES as readonly string[]).includes(row.purpose!), `${at}: purpose must be one of ${PURPOSES.join(", ")}`);
    check(["yes", "no"].includes(row.reuse!), `${at}: reuse must be yes or no`);
  });
  checkCsv("logs/youtube.csv", (row, at) => {
    check(folders.some((f) => f.slug === row.concept), `${at}: no concept called ${row.concept}`);
    check(isUrl(row.link), `${at}: link isn't a link`);
    check(isDate(row.published), `${at}: published isn't a date`);
    for (const f of ["views", "watch_hours", "ctr_percent", "retention_percent"]) check(!row[f] || isCount(Number(row[f])), `${at}: ${f} isn't a number`);
  });
  if (has("logs/runs.jsonl")) readFileSync(join(data, "logs/runs.jsonl"), "utf8").split("\n").forEach((text, i) => {
    if (!text.trim()) return;
    const at = `logs/runs.jsonl line ${i + 1}`;
    let run: Run;
    try { run = JSON.parse(text) as Run; } catch { errors.push(`${at} isn't valid JSON`); return; }
    if (!fieldsOk(run, "logs/runs.jsonl", at)) return;
    const none = (value: unknown) => value === "not available";
    check(isDate(run.date), `${at}: date isn't a date`);
    check(none(run.tokens) || (typeof run.tokens === "object" && run.tokens && Object.values(run.tokens).every(isCount)), `${at}: tokens must be counts or "not available"`);
    check(none(run.costEstimateUsd) || isCount(run.costEstimateUsd), `${at}: costEstimateUsd must be a number or "not available"`);
  });
  has("inbox.md");
  if (!existsSync(join(data, "README.md"))) warnings.push("README.md is missing");
  return { errors, warnings };

  function checkCsv(file: "keywords.csv" | "logs/youtube.csv", each: (row: Record<string, string>, at: string) => void): void {
    if (!has(file)) return;
    const [header = [], ...rows] = parseCsv(readFileSync(join(data, file), "utf8"));
    const columns: readonly string[] = FIELDS[file];
    if (header.join() !== columns.join()) { errors.push(`${file} needs these columns: ${columns.join(", ")}`); return; }
    rows.forEach((cells, i) => {
      const at = `${file} line ${i + 2}`;
      if (cells.length !== columns.length) errors.push(`${at} has ${cells.length} columns, not ${columns.length}`);
      else each(Object.fromEntries(columns.map((name, c) => [name, cells[c]!])), at);
    });
  }

  function checkTopicPage(file: string): void {
    if (!has(file)) return;
    const parts = readFileSync(join(data, file), "utf8").split(/^## /m).slice(1).map((part) => {
      const [title = "", ...lines] = part.split("\n");
      return { title: title.trim(), lines };
    });
    for (const title of TOPIC_PARTS) check(parts.some((p) => p.title === title), `${file} has no "${title}" part`);
    for (const { title, lines } of parts) for (const line of lines) {
      const tags = [...line.matchAll(/\[(S\d+)\](?:\(([^)]*)\))?/g)];
      for (const [, id, url] of tags) {
        inSources(id!, file);
        check(!sources.has(id!) || sources.get(id!)!.url === url, `${file}: ${id} needs the same link as sources.json`);
      }
      if (SOURCED_PARTS.includes(title) && line.startsWith("- ")) {
        check(tags.length || /^- (Lead|Placeholder):/.test(line), `${file}: needs a source, or "Lead:" in front: ${line.slice(2)}`);
      }
    }
  }

  function checkConcept(slug: string, dir: string): void {
    const c = load<Concept>("concept.json", dir, `${slug}/concept.json`);
    if (!c || !fieldsOk(c, "concept.json", `${slug}/concept.json`)) return;
    const s = c.sections;
    const need = (ok: unknown, message: string) => check(ok, `${slug}: ${message}`);

    const known: readonly string[] = [...SECTIONS, ...WORKING];
    for (const name of known) need(name in s, `sections is missing ${name}`);
    for (const name of Object.keys(s)) need(known.includes(name), `there's no section called ${name}`);
    need(c.slug === slug, "slug doesn't match its folder");
    for (const id of [c.playlist, ...c.alsoFits]) inPlaylists(id, slug);
    need(/^[a-z0-9-]+\/[a-z0-9-]+$/.test(c.site) && !sites.has(c.site), "site needs its own playlist/slug path");
    sites.add(c.site);
    for (const title of [c.title, ...(s.titles?.options ?? [])]) {
      need(isText(title) && title.length < 70, `title must be under 70 characters: ${title}`);
      need(title !== title.toUpperCase() || !/[A-Z]{4}/.test(title), `title can't be all capitals: ${title}`);
    }
    STEPS.forEach((step, i) => {
      const approval = c.approvals[step];
      if (!approval) return;
      need(approval.by === "Robyn", `only Robyn can give the ${step} approval`);
      need(isDate(approval.date), `the ${step} approval has no date`);
      need(i === 0 || c.approvals[STEPS[i - 1]!], `the ${step} approval came before the ${STEPS[i - 1]} approval`);
    });
    need(c.ready === null || c.ready === waitingStep(c), `ready has to be null or the step that comes next, not ${c.ready}`);
    for (const [name, section] of Object.entries(s)) {
      if (section && "by" in section) need(WRITERS.includes(section.by), `${name} doesn't say who wrote it`);
    }

    const listed = new Set(s.sources ?? []);
    for (const id of listed) inSources(id, slug);
    const cites = (id: string, at: string) => {
      need(listed.has(id), `${at} uses ${id}, which isn't in its sources`);
      if (sources.has(id)) need(sources.get(id)!.lastOpened, `${at} uses ${id}, which was never opened`);
    };
    for (const fact of s.facts ?? []) checkFact(fact);
    for (const entry of s.timeline ?? []) {
      need(isText(entry.date) && typeof entry.approximate === "boolean", `timeline entry "${entry.event}" needs a date, and approximate set to true or false`);
      need(entry.sources.length, `timeline entry "${entry.event}" has no source`);
      for (const id of entry.sources) cites(id, `timeline entry "${entry.event}"`);
    }
    if (s.uniqueness) {
      const { angle, surprise, tags } = s.uniqueness;
      need(isText(angle), "uniqueness needs a short name for its angle");
      need(isText(surprise.text) && isUrl(surprise.url), "the surprising fact needs a source link");
      need(tags.every((t) => TAGS.includes(t.name) && isUrl(t.url)), `a tag must be "${TAGS.join('" or "')}", with a link that shows it`);
    }
    if (s.uniqueness) for (const [name, score] of Object.entries(s.uniqueness.scores)) {
      need(isText(score.reason), `the ${name} score has no reason`);
      if (name !== "popular") need(isScore(score.score), `the ${name} score must be 1 to 5`);
      else if (score.score !== null) {
        const { evidence } = s.uniqueness.scores.popular;
        need(isScore(score.score), "the popular score must be 1 to 5, or null");
        need(evidence.length && evidence.every((e) => isUrl(e.url) && isDate(e.date)), "the popular score needs evidence with a link and a date");
      }
    }

    const hasScript = existsSync(join(dir, "script.md"));
    const hasAssets = existsSync(join(dir, "asset-search.json"));
    if (hasScript) checkScript(readFileSync(join(dir, "script.md"), "utf8"));
    if (hasAssets) for (const row of load<AssetTerm[]>("asset-search.json", dir, `${slug}/asset-search.json`) ?? []) {
      if (!fieldsOk(row, "asset-search.json", `${slug}/asset-search.json ${row?.term ?? ""}`)) continue;
      const size = wordCount(row.term);
      need(size >= 1 && size <= 3, `asset term must be one to three words: ${row.term}`);
      need(isText(row.backup) && isText(row.shows), `asset term ${row.term} needs a backup and a description`);
      need(s.facts?.some((f) => f.id === row.fact), `asset term ${row.term} points to ${row.fact}, which isn't one of its facts`);
    }

    if (c.finished === null) return;
    need(isDate(c.finished), "finished isn't a date");
    for (const step of STEPS) need(c.approvals[step], `can't be finished without the ${step} approval`);
    for (const name of SECTIONS) {
      const section = s[name];
      need(section && (!Array.isArray(section) || section.length), `can't be finished without the ${name} section`);
    }
    need(hasScript, "can't be finished without script.md");
    need(hasAssets, "can't be finished without asset-search.json");
    need(!s.titles || s.titles.options.length === 4, "needs four other titles");
    need(!s.description || (/^Sources$/m.test(s.description.text) && /AI model of my voice/.test(s.description.text)), "the description needs its Sources list and the line about the AI voice");
    need(!s.factcheck || s.factcheck.result === "pass", "can't be finished until the fact-check passes");
    need(!/Placeholder:|\[TODO/.test(JSON.stringify(c)) && !(hasScript && /Placeholder:|\[TODO/.test(readFileSync(join(dir, "script.md"), "utf8"))), "can't be finished with placeholder text in it");

    function checkFact(fact: Fact): void {
      const { id, kind, citations } = fact;
      need(["fact", "disputed", "opinion"].includes(kind), `${id} must be a fact, disputed or an opinion`);
      need(citations.length, `${id} has no source`);
      for (const cite of citations) {
        cites(cite.source, id);
        need(isText(cite.quote) && isText(cite.where), `${id} needs a quote and where it appears`);
      }
      if (kind === "disputed") need(citations.length >= 2 && citations.every((x) => isText(x.side)), `${id} is disputed, so it needs a source for each side`);
      if (kind === "opinion") need(isText(fact.holder), `${id} is an opinion, so say who holds it`);
      const primary = citations.some((x) => sources.get(x.source)?.type === "primary");
      if (kind === "fact" && !primary && /\b(first|only|invent(ed|or)?)\b/i.test(fact.text)) {
        warnings.push(`${slug}: ${id} may be a "first", "only" or "invented by" claim. It needs a primary source, or mark it disputed`);
      }
    }

    function checkScript(text: string): void {
      const at = `script.md`;
      for (const id of tagsIn(text)) cites(id, at);
      const parts = text.split(/^## /m).slice(1).map((p) => ({ title: p.split("\n")[0]!.trim(), body: p.split("\n").slice(1).join("\n") }));
      const chapters = parts.filter((p) => p.title.startsWith("Chapter")).length;
      for (const title of ["Cold open", "Ending", "Short 1", "Short 2"]) need(parts.some((p) => p.title === title), `${at} has no "${title}" part`);
      need(chapters >= 3 && chapters <= 5, `${at} needs three to five chapters, and has ${chapters}`);
      const shorts = parts.filter((p) => p.title.startsWith("Short"));
      const total = parts.filter((p) => !shorts.includes(p)).reduce((sum, p) => sum + wordCount(p.body), 0);
      need(total >= 3000 && total <= 4000, `${at} needs 3,000 to 4,000 words, and has ${count(String(total))}`);
      for (const short of shorts) {
        const size = wordCount(short.body);
        if (size < 120 || size > 180) warnings.push(`${slug}: ${short.title} should be about 150 words, and has ${size}`);
      }
    }
  }
}
