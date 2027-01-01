import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "./init.ts";
import type { AssetTerm, Concept, Idea, Playlist, Source } from "./schema.ts";
import { writeJson } from "./store.ts";

// Everything here is made up. Only the tests use it.

export const tempDir = (): string => mkdtempSync(join(tmpdir(), "concepts-"));

export const playlist = (id: string, name: string, otherNames: string[] = []): Playlist =>
  ({ id, name, otherNames, status: "on", weight: 1, lastChosen: null });

export const source = (id: string, type: Source["type"] = "primary"): Source => ({
  id, title: `Made-up report ${id}`, author: "Made-up agency", date: "1920", url: `https://example.com/${id}`, type,
  note: "A made-up report", goodFor: "Tests", score: 4, scoreReason: "Clear", usedBy: [], lastOpened: "2026-01-02", problems: [],
});

/** A data folder with two playlists and three sources, and nothing else in it. */
export function dataFolder(): string {
  const data = tempDir();
  writeJson(data, "playlists.json", [playlist("housing", "Housing", ["Homes"]), playlist("sports", "Sports")]);
  init(data);
  writeJson(data, "sources.json", ["S1", "S2", "S3"].map((id) => source(id)));
  return data;
}

export const idea = (id: string, more: Partial<Idea> = {}): Idea => ({
  id, kind: "topic", title: "A made-up house", playlist: "housing", alsoFits: [], date: "2026-01-02",
  status: "saved", reason: null, note: "", links: [], from: null, alsoCalled: [], different: [], ...more,
});

const words = (count: number, tag: string) => `${"word ".repeat(count - 1)}word [${tag}].`;

export const script = (): string => [
  "## Cold open", words(300, "S1"),
  ...[1, 2, 3].flatMap((n) => [`## Chapter ${n}: Part ${n}`, words(900, `S${n}`)]),
  "## Ending", words(300, "S1"),
  "## Short 1", words(150, "S2"),
  "## Short 2", words(150, "S3"),
].join("\n\n") + "\n";

export const assetTerms = (): AssetTerm[] =>
  [{ term: "house plan", backup: "plan", shows: "A floor plan", fact: "F1", years: "1920", places: ["Lansing"], oldNames: [], avoid: ["Modern plans"] }];

export function finishedConcept(): Concept {
  const by = "ai" as const;
  const score = { score: 3, reason: "Made up" };
  return {
    slug: "a-made-up-house", idea: null, title: "A made-up house", playlist: "housing", alsoFits: [], site: "housing/a-made-up-house",
    approvals: { pitch: { by: "Robyn", date: "2026-01-02" }, concept: { by: "Robyn", date: "2026-01-03" }, script: { by: "Robyn", date: "2026-01-04" } },
    ready: null, finished: "2026-01-04", needsOk: [], history: [{ date: "2026-01-02", event: "Started" }],
    sections: {
      titles: { options: ["One", "Two", "Three", "Four"], by },
      description: { text: "A hook.\n\nSources\n1. A report\n\nNarrated by an AI model of my voice.", by },
      summary: { story: "A story.", whyToday: "It matters.", by },
      uniqueness: {
        angle: "The builder", surprise: { text: "It came by train.", url: "https://example.com/S1" }, tags: [],
        closest: [{ title: "Another video", url: "https://example.com/video" }], howOursDiffers: "Records first.", thumbnail: "The plan",
        scores: { unique: score, engaging: score, interesting: score, popular: { score: null, reason: "no data", evidence: [] } }, by,
      },
      facts: [
        { id: "F1", kind: "fact", text: "The house was built in 1920.", holder: null, citations: [{ source: "S1", quote: "built in 1920", where: "p. 1", side: null }] },
        { id: "F2", kind: "disputed", text: "Who drew the plan.", holder: null, citations: [
          { source: "S2", quote: "drawn by A", where: "p. 2", side: "A drew it" }, { source: "S3", quote: "drawn by B", where: "p. 3", side: "B drew it" }] },
        { id: "F3", kind: "opinion", text: "It was the best plan of its day.", holder: "A made-up critic", citations: [{ source: "S2", quote: "the best", where: "p. 4", side: null }] },
      ],
      timeline: [{ date: "1920", approximate: true, event: "The house is built", sources: ["S1"] }],
      sources: ["S1", "S2", "S3"],
      factcheck: { date: "2026-01-04", checkedBy: "A second agent", result: "pass", lines: [{ claim: "Built in 1920", verdict: "supported", note: "" }], flags: [] },
      youtube: { keywords: ["house"], tags: ["history"], searchDescriptions: ["Old house history"], by },
      direction: null, plan: null, notes: null,
    },
  };
}

export function writeConcept(data: string, concept: Concept, folder = "active"): string {
  const dir = join(data, "concepts", folder, concept.slug);
  mkdirSync(dir, { recursive: true });
  writeJson(dir, "concept.json", concept);
  writeFileSync(join(dir, "script.md"), script());
  writeJson(dir, "asset-search.json", assetTerms());
  return dir;
}
