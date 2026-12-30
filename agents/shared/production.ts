import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { episodeDir } from "./episode.ts";

export interface Said { said: string; date: string }

/** production.json: where a video has got to, and Robyn's approvals in Robyn's words. */
export interface Production {
  concept: string;
  link: string;
  /** `approval` counts the script approvals so far, so a new one is noticed even on the same day. */
  script: { sha256: string; approvedOn: string; approval: number; said: string };
  /** Only for a script approved before that approval counted as Gate 1. */
  clearedForVideo: (Said & { approval: number }) | null;
  flags: { text: string; needsOk: boolean; ok: Said | null }[];
  /** Files Robyn confirmed belong to this video, when nothing else ties them to it. */
  confirmedAssets: string[];
  /** Finished stages, each with a hash of what went into it. */
  stages: Record<string, { inputs: string; at: string }>;
  approvals: { storyboard: Said | null; video: Said | null };
}

export const sha256 = (text: string | Buffer): string => createHash("sha256").update(text).digest("hex");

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
