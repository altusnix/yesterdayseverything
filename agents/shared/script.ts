export interface Sentence { text: string; sources: string[] }
export interface Section { heading: string; sentences: Sentence[] }

const TAG = /\s*\[(S\d+)\]/g;

/** Splits a script into its headings and sentences. Source tags come out of the text and stay with their sentence. */
export function readScript(script: string): Section[] {
  return script.split(/^## /m).slice(1).map((part) => {
    const [heading = "", ...body] = part.split("\n");
    const sentences = body.join("\n").split(/\n\s*\n/).flatMap((p) => p.replace(/\s+/g, " ").trim().split(/(?<=[.?!]["”’)]*(?:\s*\[S\d+\])*)\s+(?!\[S\d+\]|\p{Ll})/u))
      .filter(Boolean).map((raw) => ({ text: raw.replace(TAG, "").trim(), sources: [...raw.matchAll(TAG)].map((m) => m[1]!) }));
    return { heading: heading.trim(), sentences };
  });
}
