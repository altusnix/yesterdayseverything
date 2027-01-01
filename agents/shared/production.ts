import { closeSync, existsSync, openSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { episodeDir } from "./episode.ts";

export interface Said { said: string; date: string }

export interface Details {
  /** The one video to watch after this. */
  next?: string;
  /** A real question for the pinned comment. */
  question?: string;
  /** A title for each Short, such as {"Short 1": "..."}. */
  shorts?: Record<string, string>;
}

/** production.json: where a video has got to, and Robyn's approvals in Robyn's words. */
export interface Production {
  concept: string;
  link: string;
  /** `approval` counts the script approvals so far, so a new one is noticed even on the same day. */
  script: { sha256: string; approvedOn: string; approval: number; said: string };
  /** Files Robyn confirmed belong to this video, when nothing else ties them to it. */
  confirmedAssets: string[];
  /** The brand kit look its last full render used. */
  look?: "navy" | "torn" | "press";
  /** The three titles Robyn picked to test, main one first. `fresh` is any new wording Robyn approved. */
  titles?: { main: string; tests: string[]; said: string; fresh: string[] };
  /** What the publishing list needs that isn't in the concept. */
  publish?: Details;
  /** The thumbnail Robyn picked, from 1 to 3. */
  thumb?: number;
  /** Finished stages, each with a hash of what went into it. */
  stages: Record<string, { inputs: string; at: string }>;
  approvals: { storyboard: Said | null; video: Said | null };
  /** The version of each part that's ready for Robyn. Once the work changes, it no longer counts. */
  ready?: { storyboard?: string; video?: string };
  /** What video-qa said, and the build it looked at. */
  qa?: { result: "pass" | "fail"; date: string; notes: string[]; inputs: string };
}

export const sha256 = (text: string | Buffer): string => createHash("sha256").update(text).digest("hex");

/** The same as sha256 of a whole file, read in pieces so a long video never fills the memory. */
export function hashFile(file: string): string {
  const hash = createHash("sha256");
  const from = openSync(file, "r");
  const piece = Buffer.alloc(2 ** 22);
  try { for (let n; (n = readSync(from, piece)) > 0;) hash.update(piece.subarray(0, n)); } finally { closeSync(from); }
  return hash.digest("hex");
}

/** Writes only when something is different, so running a step twice changes nothing. */
export function put(file: string, text: string): boolean {
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  writeFileSync(file, text);
  return true;
}
export const putJson = (file: string, value: unknown): boolean => put(file, JSON.stringify(value, null, 2) + "\n");

const fileIn = (root: string, slug: string) => join(episodeDir(root, slug), "production.json");

export const readProduction = (root: string, slug: string): Production | null =>
  existsSync(fileIn(root, slug)) ? JSON.parse(readFileSync(fileIn(root, slug), "utf8")) as Production : null;

export const writeProduction = (root: string, slug: string, production: Production): boolean => putJson(fileIn(root, slug), production);
