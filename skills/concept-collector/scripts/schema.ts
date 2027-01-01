export const STATUSES = ["on", "paused", "dropped"] as const;
export const IDEA_STATUSES = ["offered", "saved", "chosen", "used", "rejected"] as const;
export const FOLDERS = ["active", "used", "saved"] as const;
export const STEPS = ["pitch", "concept", "script"] as const;
/** Where the current step is. Created means it's still being worked on. */
export const STATES = ["created", "needs-approval", "accepted"] as const;
export const PURPOSES = ["topic research", "YouTube search", "asset search"] as const;
export const TOPIC_PARTS = [
  "What it covers", "What it doesn't", "Our angle", "Subtopics to explore",
  "Misconceptions to check", "Where to find sources", "What we've covered",
] as const;
/** The parts of a topic page where each bullet needs a source, or the word Lead or Placeholder. */
export const SOURCED_PARTS: readonly string[] = ["Subtopics to explore", "Misconceptions to check"];

export const TAGS = ["little known or widely misunderstood", "trending now"] as const;

export type Step = (typeof STEPS)[number];
export type State = (typeof STATES)[number];
export type By = "ai" | "robyn" | "source";
export type NotAvailable = "not available";

export interface Playlist { id: string; name: string; otherNames: string[]; status: (typeof STATUSES)[number]; weight: number; lastChosen: string | null }
export interface Idea {
  id: string; kind: "topic" | "pitch"; title: string; playlist: string; alsoFits: string[]; date: string;
  status: (typeof IDEA_STATUSES)[number]; reason: string | null; note: string; links: string[]; from: string | null;
  /** Other names for the same story, so a reworded repeat is caught. */
  alsoCalled: string[];
  /** Ideas it looks like, and why it isn't a repeat. */
  different: { from: string; why: string }[];
}
export interface Source {
  id: string; title: string; author: string; date: string; url: string; type: "primary" | "secondary"; note: string; goodFor: string;
  score: number | null; scoreReason: string; usedBy: string[]; lastOpened: string | null; problems: string[];
}
export interface CalendarEntry { id: string; playlist: string; date: string; event: string; source: string }
export interface Correction { id: string; concept: string; date: string; wrong: string; fix: string; source: string }
export interface Tokens { input: number; output: number; cacheRead: number; cacheWrite: number }
export interface Run {
  date: string; session: string; offered: string[]; chosen: string | null; approvals: Step[];
  searches: number; opened: number; tokens: Tokens | NotAvailable; costEstimateUsd: number | NotAvailable;
}

export interface Citation { source: string; quote: string; where: string; side: string | null }
export interface Fact { id: string; kind: "fact" | "disputed" | "opinion"; text: string; holder: string | null; citations: Citation[] }
export interface Score { score: number | null; reason: string }
export interface AssetTerm { term: string; backup: string; shows: string; fact: string; years: string; places: string[]; oldNames: string[]; avoid: string[] }
export interface Sections {
  titles: { options: string[]; by: By };
  description: { text: string; by: By };
  summary: { story: string; whyToday: string; by: By };
  uniqueness: {
    angle: string; surprise: { text: string; url: string }; tags: { name: (typeof TAGS)[number]; url: string }[];
    closest: { title: string; url: string }[]; howOursDiffers: string; thumbnail: string;
    scores: { unique: Score; engaging: Score; interesting: Score; popular: Score & { evidence: { url: string; date: string }[] } }; by: By;
  };
  facts: Fact[];
  timeline: { date: string; approximate: boolean; event: string; sources: string[] }[];
  sources: string[];
  factcheck: { date: string; checkedBy: string; result: "pass" | "fail"; lines: { claim: string; verdict: string; note: string }[]; flags: string[] };
  youtube: { keywords: string[]; tags: string[]; searchDescriptions: string[]; by: By };
  /** Robyn's answers to the questions that guide the pitches. */
  direction: { question: string; answer: string; by: By }[];
  plan: { started: string; questions: string[]; chapters: string[]; risks: string[]; by: By };
  notes: { people: string[]; places: string[]; oldNames: string[]; storyIdeas: string[]; by: By };
}
export interface Concept {
  slug: string; idea: string | null; title: string; playlist: string; alsoFits: string[];
  /** Its folder on the site. Set once and never changed, so links keep working. */
  site: string;
  approvals: Record<Step, { by: string; date: string } | null>;
  /** The step that's written and waiting on Robyn, or null while it's still being worked on. */
  ready: Step | null;
  finished: string | null; needsOk: string[]; history: { date: string; event: string }[];
  /** A section is null until it's started. */
  sections: { [K in keyof Sections]: Sections[K] | null };
}

export const SECTIONS = ["titles", "description", "summary", "uniqueness", "facts", "timeline", "sources", "factcheck", "youtube"] as const satisfies readonly (keyof Sections)[];

/** Working notes. They help, but a concept can be finished without them. */
export const WORKING = ["direction", "plan", "notes"] as const satisfies readonly (keyof Sections)[];
export type SectionName = keyof Sections;

/** Every file's fields. The validator and the README are both held to this list. */
export const FIELDS = {
  "playlists.json": ["id", "name", "otherNames", "status", "weight", "lastChosen"],
  "ideas.json": ["id", "kind", "title", "playlist", "alsoFits", "date", "status", "reason", "note", "links", "from", "alsoCalled", "different"],
  "sources.json": ["id", "title", "author", "date", "url", "type", "note", "goodFor", "score", "scoreReason", "usedBy", "lastOpened", "problems"],
  "calendar.json": ["id", "playlist", "date", "event", "source"],
  "corrections.json": ["id", "concept", "date", "wrong", "fix", "source"],
  "keywords.csv": ["term", "description", "where", "concept", "playlist", "date", "purpose", "found", "reuse"],
  "logs/runs.jsonl": ["date", "session", "offered", "chosen", "approvals", "searches", "opened", "tokens", "costEstimateUsd"],
  "logs/youtube.csv": ["concept", "link", "published", "title", "description", "tags", "views", "watch_hours", "ctr_percent", "retention_percent"],
  "concept.json": ["slug", "idea", "title", "playlist", "alsoFits", "site", "approvals", "ready", "finished", "needsOk", "history", "sections"],
  "asset-search.json": ["term", "backup", "shows", "fact", "years", "places", "oldNames", "avoid"],
} as const;
