import type { Playlist } from "./schema.ts";

export interface Ranked { id: string; name: string; waited: number; score: number }
const DAY = 864e5;

/** Longest wait first, times weight. The last two chosen sit out, and ties go to the playlist with the fewest concepts. */
export function rank(playlists: readonly Playlist[], concepts: Record<string, number>, today: string): { ranked: Ranked[]; sittingOut: string[] } {
  const dates = playlists.flatMap((p) => p.lastChosen ?? []).sort().reverse();
  // Dates have no time, so playlists that share the second date all sit out.
  const cutoff = dates[1] ?? dates[0];
  const sittingOut = playlists.filter((p) => p.lastChosen && cutoff && p.lastChosen >= cutoff).map((p) => p.id);
  const days = (date: string) => Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / DAY));
  const longest = Math.max(1, ...dates.map(days));
  const count = (id: string) => concepts[id] ?? 0;
  const ranked = playlists.filter((p) => p.status === "on" && !sittingOut.includes(p.id)).map((p) => {
    const waited = p.lastChosen ? days(p.lastChosen) : longest;
    return { id: p.id, name: p.name, waited, score: waited * p.weight };
  }).sort((a, b) => b.score - a.score || count(a.id) - count(b.id));
  return { ranked, sittingOut };
}
