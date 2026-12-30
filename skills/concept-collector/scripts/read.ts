import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { inbox } from "./inbox.ts";
import { rank } from "./rotation.ts";
import { FOLDERS, STEPS } from "./schema.ts";
import type { CalendarEntry, Concept, Correction, Idea, Playlist, Source, Step } from "./schema.ts";
import { parseCsv, readJson } from "./store.ts";

const conceptsIn = (data: string) => FOLDERS.flatMap((folder) =>
  readdirSync(join(data, "concepts", folder)).filter((slug) => existsSync(join(data, "concepts", folder, slug, "concept.json")))
    .map((slug) => ({ folder, concept: readJson<Concept>(join(data, "concepts", folder, slug), "concept.json") })));
const short = ({ id, title, playlist, status, reason, alsoCalled }: Idea) => ({ id, title, playlist, status, ...(reason && { reason }), ...(alsoCalled.length && { alsoCalled }) });

function groupBy<T>(items: readonly T[], nameOf: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(nameOf(item), [...(groups.get(nameOf(item)) ?? []), item]);
  return [...groups];
}

/** The next time this day of the year comes around. Feb 29 is kept on Mar 1 in other years. */
function nextTime(date: string, today: string): string {
  const year = Number(today.slice(0, 4));
  const on = (y: number) => new Date(Date.UTC(y, Number(date.slice(5, 7)) - 1, Number(date.slice(8)))).toISOString().slice(0, 10);
  return on(year) >= today ? on(year) : on(year + 1);
}

/** Everything step 2 needs: the ranked playlists, saved ideas that suit them, nearby anniversaries and what not to repeat. */
export function suggest(data: string, today: string) {
  const playlists = readJson<Playlist[]>(data, "playlists.json");
  const ideas = readJson<Idea[]>(data, "ideas.json");
  const counts: Record<string, number> = {};
  for (const { concept } of conceptsIn(data)) counts[concept.playlist] = (counts[concept.playlist] ?? 0) + 1;
  const { ranked, sittingOut } = rank(playlists, counts, today);
  const top = ranked.slice(0, 3);
  const suits = (idea: Idea) => top.some((p) => p.id === idea.playlist || idea.alsoFits.includes(p.id));
  return {
    top, sittingOut,
    savedIdeas: ideas.filter((i) => i.status === "saved" && suits(i)).map((i) => ({ ...short(i), note: i.note, links: i.links })),
    anniversaries: readJson<CalendarEntry[]>(data, "calendar.json").map((c) => ({ ...c, next: nextTime(c.date, today) })).filter((c) => {
      const days = (Date.parse(c.next) - Date.parse(today)) / 864e5;
      return days >= 42 && days <= 84;
    }),
    neverOfferAgain: ideas.filter((i) => i.status === "used" || i.status === "rejected").map(short),
    alreadyListed: ideas.filter((i) => i.status !== "used" && i.status !== "rejected").map((i) => i.title),
    playlists: playlists.filter((p) => p.status !== "dropped").map((p) => ({ id: p.id, name: p.name, status: p.status, weight: p.weight, lastChosen: p.lastChosen ?? "never" })),
  };
}

export const waitingStep = (concept: Concept): Step | null => STEPS.find((step) => !concept.approvals[step]) ?? null;

export interface Average { name: string; videos: number; averageViews: number; averageWatchHours: number; averageCtr: number; averageRetention: number }
/** Compares published videos by playlist and angle. Draws nothing from fewer than five. */
export function results(data: string): { videos: number; enough: false } | { videos: number; enough: true; byPlaylist: Average[]; byAngle: Average[] } {
  const [header = [], ...rows] = parseCsv(readFileSync(join(data, "logs/youtube.csv"), "utf8"));
  if (rows.length < 5) return { videos: rows.length, enough: false };
  const concepts = new Map(conceptsIn(data).map(({ concept }) => [concept.slug, concept]));
  const videos = rows.map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""])));
  const by = (nameOf: (c: Concept | undefined) => string): Average[] => {
    return groupBy(videos, (v) => nameOf(concepts.get(v.concept!))).map(([name, group]) => {
      // A blank number isn't a zero, so it's left out of the average.
      const mean = (field: string) => {
        const values = group.map((v) => v[field]!).filter(Boolean).map(Number);
        return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10 : 0;
      };
      return { name, videos: group.length, averageViews: mean("views"), averageWatchHours: mean("watch_hours"), averageCtr: mean("ctr_percent"), averageRetention: mean("retention_percent") };
    }).sort((a, b) => b.averageViews - a.averageViews);
  };
  return { videos: rows.length, enough: true, byPlaylist: by((c) => c?.playlist ?? "unknown"), byAngle: by((c) => c?.sections.uniqueness?.angle ?? "not named") };
}

/** What a run reads first: the inbox, what's waiting on Robyn, why things were dropped, corrections and results. */
export function overview(data: string) {
  const ideas = readJson<Idea[]>(data, "ideas.json");
  const concepts = conceptsIn(data);
  const reasons: Record<string, number> = {};
  for (const { reason, status } of ideas) if (reason && status === "rejected") reasons[reason.toLowerCase()] = (reasons[reason.toLowerCase()] ?? 0) + 1;
  return {
    inbox: inbox(data),
    waiting: concepts.flatMap(({ folder, concept }) => {
      const step = waitingStep(concept);
      return folder === "active" && step ? [{ slug: concept.slug, title: concept.title, step, written: Object.entries(concept.sections).filter(([, s]) => s).map(([n]) => n), needsOk: concept.needsOk }] : [];
    }),
    concepts: Object.fromEntries(FOLDERS.map((f) => [f, concepts.filter((c) => c.folder === f).map((c) => c.concept.title)])),
    ideas: Object.fromEntries(groupBy(ideas, (i) => i.status).map(([status, list]) => [status, list.length])),
    reasons, corrections: readJson<Correction[]>(data, "corrections.json"),
    bestSources: readJson<Source[]>(data, "sources.json").filter((s) => (s.score ?? 0) >= 4).map(({ id, title, url, goodFor }) => ({ id, title, url, goodFor })),
    results: results(data),
  };
}
