import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { GEO_FILES, aim, findRegion, inView, kmFrom, mapBox, readWorld } from "../../render/src/geo.ts";
import type { Point, Raw, World } from "../../render/src/geo.ts";
import type { MapView } from "../../render/src/types.ts";

/** Said on screen and in the description wherever a map is drawn. */
export const MAP_SOURCE = "Source: Natural Earth and U.S. Census Bureau maps";
export const MAP_CREDIT = "Maps made with Natural Earth (https://www.naturalearthdata.com) and U.S. Census Bureau boundary data. Public domain";

export interface Place {
  name: string;
  /** Latitude, then longitude, the way most sites give them. */
  at: [number, number];
  /** The state, country or lake it's in, so a wrong position gets caught. */
  in: string;
  /** Link to the page its position came from. */
  found: string;
  /** What happened there. Any note turns the pins into letters with a key. */
  note?: string;
  /** How the story got here from the place before it. Dashed is for a trip that was planned or never finished. */
  leg?: "line" | "dashed";
  /** Points the route passes through on the way here, such as around a shore. */
  via?: [number, number][];
}
export interface MapPlan {
  title?: string;
  under?: string;
  places: Place[];
  /** States, countries or lakes to fill in. */
  regions?: string[];
  /** "world", "places", or a state, country or lake. Two of them zoom from the first to the second. */
  view?: string | [string, string];
  /** Borders have moved since the story. Labels the map "Modern borders". */
  modern?: boolean;
}

const require = createRequire(import.meta.url);
export const GEO_PATHS: Record<keyof typeof GEO_FILES, string> = {
  near: require.resolve("world-atlas/countries-10m.json"), far: require.resolve("world-atlas/countries-50m.json"), states: require.resolve("us-atlas/states-10m.json"),
  lakes: join(import.meta.dirname, "../../render/geo/lakes.json"), rivers: join(import.meta.dirname, "../../render/geo/rivers.json"),
};
let world: World | undefined;
export const loadWorld = (): World => (world ??= readWorld(Object.fromEntries(Object.entries(GEO_PATHS).map(([k, file]) => [k, JSON.parse(readFileSync(file, "utf8"))])) as Raw));

const point = ([lat, lon]: [number, number]): Point => [lon, lat];
const isPoint = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
/** Map outlines are simplified, so a town on the shore can sit a little way off it. */
const NEAR_ENOUGH = 12;
const MOST_PLACES = 6;

/** Every word a map shows. */
export const mapWords = ({ title, under, places, regions }: MapPlan): string[] => [title, under, ...(places ?? []).flatMap((p) => [p.name, p.note]), ...(regions ?? [])].filter((t): t is string => Boolean(t));

const views = ({ view = "places" }: MapPlan): [string, string] => (Array.isArray(view) ? view : [view, view]);
const cameras = (plan: MapPlan, tall: boolean) => {
  const box = mapBox(tall ? 1080 : 1920, tall ? 1920 : 1080, Boolean(plan.title || plan.places.some((p) => p.note)));
  const [from, to] = views(plan).map((v) => aim(loadWorld(), v, plan.places.map((p) => point(p.at)), box));
  return { box, from: from!, to: to! };
};

/** Everything wrong with a map. `known` says whether some words are in the approved script or concept. */
export function checkMap(plan: MapPlan, tall: boolean, known: (words: string) => boolean): string[] {
  const problems: string[] = [];
  if (!Array.isArray(plan.places)) return ["the map needs a list of places, even an empty one"];
  if (!plan.places.length && !plan.regions?.length) problems.push("the map needs a place or a region to show");
  if (plan.places.length > MOST_PLACES) problems.push(`the map has ${plan.places.length} places. The most is ${MOST_PLACES}`);
  if (new Set(plan.places.map((p) => p.name)).size < plan.places.length) problems.push("the map names a place twice");
  for (const [i, p] of plan.places.entries()) {
    if (!known(p.name)) problems.push(`${p.name} isn't in the approved script or concept`);
    if (!/^https:\/\//.test(p.found ?? "")) problems.push(`${p.name} needs the link its position came from`);
    if (p.leg && !["line", "dashed"].includes(p.leg)) problems.push(`${p.name}'s leg is line or dashed`);
    if ((p.leg || p.via) && !i) problems.push(`${p.name} is the first place, so no route leads to it`);
    if (p.via && !p.leg) problems.push(`${p.name} has points on a route but no leg`);
    if (!isPoint(p.at) || !(p.via ?? []).every(isPoint)) { problems.push(`${p.name} needs latitude, then longitude`); continue; }
    const region = findRegion(loadWorld(), p.in ?? "");
    if (!region) problems.push(`${p.name} needs the state, country or lake it's in`);
    else {
      const km = kmFrom(region, point(p.at));
      if (km > NEAR_ENOUGH) problems.push(`${p.name} isn't in ${p.in}. Its position is ${Number.isFinite(km) ? `about ${Math.round(km)} km away` : "far away"}`);
    }
  }
  for (const r of plan.regions ?? []) {
    if (!findRegion(loadWorld(), r)) problems.push(`there's no state, country or lake called “${r}”`);
    if (!known(r.replace(/,\s*(country|state)$/i, ""))) problems.push(`${r} isn't in the approved script or concept`);
  }
  if (problems.length) return problems;
  try {
    const { box, to } = cameras(plan, tall);
    for (const p of plan.places) if (!inView(to, box, point(p.at))) problems.push(`${p.name} is outside the map's last view`);
  } catch (error) { problems.push((error as Error).message); }
  return problems;
}

/** Works out the cameras and gives each place its moment. `said` is when the narration names it, in frames, if it does. */
export function planMap(plan: MapPlan, tall: boolean, frames: number, said: (name: string) => number | undefined, fresh: boolean): MapView {
  const { from, to } = cameras(plan, tall);
  const first = fresh ? 20 : 6;
  const last = Math.max(first, frames - 30);
  const gap = Math.min(30, (last - first) / Math.max(1, plan.places.length - 1));
  let before = first - gap;
  const places = plan.places.map((p, i) => {
    // A name that isn't spoken comes in after the one before it. Each leaves room for the ones still to come.
    const frame = Math.round(Math.min(Math.max(said(p.name) ?? before + gap, before + gap), last - gap * (plan.places.length - 1 - i)));
    before = frame;
    return { name: p.name, at: point(p.at), frame, via: (p.via ?? []).map(point), ...(p.note && { note: p.note }), ...(p.leg && { leg: p.leg }) };
  });
  return { places, regions: plan.regions ?? [], from, to, fresh, ...(plan.title && { title: plan.title }), ...(plan.under && { under: plan.under }) };
}
