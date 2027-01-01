import { geoArea, geoCentroid, geoContains, geoDistance, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";

/** Longitude, then latitude, the order map data uses. */
export type Point = [number, number];
export type Ring = Point[];
interface Geometry { type: "Polygon" | "MultiPolygon"; coordinates: Ring[] | Ring[][] }
export interface Region { type: "Feature"; kind: "country" | "state" | "lake"; properties: { name: string }; geometry: Geometry; [key: string]: unknown }
type Topo = Parameters<typeof mesh>[0];

/** The map data files, as they are on disk. */
export const GEO_FILES = { near: "countries-10m.json", far: "countries-50m.json", states: "states-10m.json", lakes: "lakes.json", rivers: "rivers.json" } as const;
export type Raw = Record<keyof typeof GEO_FILES, unknown>;

interface Shape { type: string; [key: string]: unknown }
export interface World {
  regions: Region[];
  lakes: Region[];
  rivers: Shape;
  far: Shape;
  /** Each close-up piece of land with its edges, so a near view only draws what's in frame. */
  near: { polygon: Ring[]; west: number; south: number; east: number; north: number }[];
  borders: Shape;
  states: Shape;
}

const polygons = ({ geometry: { type, coordinates } }: Region): Ring[][] => (type === "Polygon" ? [coordinates as Ring[]] : coordinates as Ring[][]);

export function readWorld(raw: Raw): World {
  const shapes = (topology: unknown, object: string, kind: Region["kind"]) => feature(topology as Topo, (topology as Topo).objects[object]).features.map((f) => ({ ...f, kind }) as unknown as Region);
  const borders = (topology: unknown, object: string) => mesh(topology as Topo, (topology as Topo).objects[object], (a, b) => a !== b);
  const lakes = (raw.lakes as { features: Region[] }).features.map((f) => ({ ...f, kind: "lake" as const }));
  const countries = shapes(raw.far, "countries", "country");
  return {
    lakes, rivers: raw.rivers as Shape, regions: [...shapes(raw.states, "states", "state"), ...countries, ...lakes],
    far: { type: "GeometryCollection", geometries: countries.map((c) => c.geometry) }, borders: borders(raw.far, "countries"), states: borders(raw.states, "states"),
    near: shapes(raw.near, "countries", "country").flatMap(polygons).map((polygon) => {
      let [west, south, east, north] = [180, 90, -180, -90];
      for (const [x, y] of polygon[0]!) { west = Math.min(west, x); east = Math.max(east, x); south = Math.min(south, y); north = Math.max(north, y); }
      return { polygon, west, south, east, north };
    }),
  };
}

const simple = (name: string) => name.toLowerCase().replace(/^(the|lake)\s+/, "").replace(/\s+lake$/, "").trim();
const ALSO: Record<string, string> = { "united states": "united states of america", "u.s.": "united states of america", usa: "united states of america", "saint clair": "saint clair", "st. clair": "saint clair", england: "united kingdom", scotland: "united kingdom", wales: "united kingdom" };

/** Finds a state, country or lake. "Lake Michigan" is the lake and "Michigan" is the state. Georgia is the state, and "Georgia, country" isn't. */
export function findRegion(world: World, name: string): Region | undefined {
  const lake = /\blake\b/i.test(name);
  const asked = name.replace(/,\s*(country|state)$/i, "");
  const wanted = ALSO[simple(asked)] ?? simple(asked);
  const kind = /,\s*country$/i.test(name) ? "country" : /,\s*state$/i.test(name) ? "state" : null;
  return world.regions.find((r) => (r.kind === "lake") === lake && (!kind || r.kind === kind) && simple(r.properties.name) === wanted);
}

/** The largest piece of a region, which is the part people picture. */
const mainland = (region: Region): Shape => ({ type: "Polygon", coordinates: polygons(region).reduce((best, p) => (geoArea({ type: "Polygon", coordinates: p }) > geoArea({ type: "Polygon", coordinates: best }) ? p : best)) });
/** Where a region's name goes. */
export const middle = (region: Region): Point => geoCentroid(mainland(region));

const KM = 6371;
/** Kilometers from a point to the nearest edge of a region, or 0 inside it. */
export function kmFrom(region: Region, point: Point): number {
  if (geoContains(region, point)) return 0;
  let least = Infinity;
  for (const ring of polygons(region).flat()) for (const p of ring) {
    if (Math.abs(p[1] - point[1]) < 5) least = Math.min(least, geoDistance(p, point));
  }
  return least * KM;
}

/** Room kept at the bottom for captions, so they stay out of the outer tenth that some TVs cut off. */
export const CLEAR = { wide: 278, tall: 580 };
/** Where the map sits in the frame: clear of the title panel, the labels and the captions. */
export interface Box { left: number; top: number; width: number; height: number }
const LABEL_ROOM = 90;
export function mapBox(width: number, height: number, panel: boolean): Box {
  const tall = height > width;
  return tall ? { left: 40, top: panel ? 620 : 160, width: width - 80, height: height - CLEAR.tall - LABEL_ROOM - (panel ? 620 : 160) }
    : { left: panel ? 640 : 60, top: 50, width: width - (panel ? 700 : 120), height: height - CLEAR.wide - LABEL_ROOM - 50 };
}

/** What the map looks at, and how big the whole globe would be in pixels. */
export interface Camera { center: Point; radius: number }
export const WIDTH_KM = 250;

/** The projection for a camera, with its center in the middle of the box. */
export const project = ({ center, radius }: Camera, box: Box) =>
  geoOrthographic().rotate([-center[0], -center[1]]).scale(radius).translate([box.left + box.width / 2, box.top + box.height / 2]);

/** A view is "world", "places", or the name of a state, country or lake. Far-off islands don't count toward a country's size. */
export function aim(world: World, view: string, places: readonly Point[], box: Box): Camera {
  const fit = (shape: Shape, pad: number): Camera => {
    let center = geoCentroid(shape);
    let size: Point = [1, 1];
    for (let i = 0; i < 4; i++) {
      const flat = geoOrthographic().rotate([-center[0], -center[1]]).scale(1000).translate([0, 0]);
      const [[x0, y0], [x1, y1]] = geoPath(flat).bounds(shape);
      size = [x1 - x0, y1 - y0];
      center = flat.invert([(x0 + x1) / 2, (y0 + y1) / 2]) ?? center;
    }
    const closest = (Math.min(box.width, box.height) / WIDTH_KM) * KM;
    return { center, radius: Math.min(closest, 1000 * pad * Math.min(box.width / Math.max(size[0], 1e-6), box.height / Math.max(size[1], 1e-6))) };
  };
  const points = { type: "MultiPoint", coordinates: places };
  if (view === "world") return { center: places.length ? geoCentroid(points) : [-85, 40], radius: Math.min(box.width, box.height) * 0.49 };
  if (view === "places") {
    if (!places.length) throw new Error("a view of its places needs places");
    return fit(points, 0.66);
  }
  const region = findRegion(world, view);
  if (!region) throw new Error(`there's no state, country or lake called “${view}”`);
  return fit(region.kind === "country" ? mainland(region) : region, 0.94);
}

/** Glides from one camera to another. Zooming is even to the eye, so it goes by ratio. */
export function glide(a: Camera, b: Camera, t: number): Camera {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return { center: geoDistance(a.center, b.center) < 1e-9 ? b.center : geoInterpolate(a.center, b.center)(t), radius: a.radius * (b.radius / a.radius) ** t };
}

/** Whether a point is on the near side of the globe and inside the box. */
export function inView(camera: Camera, box: Box, point: Point): boolean {
  if (geoDistance(camera.center, point) > 1.35) return false;
  const [x, y] = project(camera, box)(point) ?? [-1, -1];
  return x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;
}

/** The land worth drawing: coarse when far out, and only the nearby detail when close. */
export function landFor(world: World, { center: [x, y], radius }: Camera, width: number, height: number): Shape {
  const reach = (Math.asin(Math.min(1, Math.hypot(width, height) / radius)) * 180) / Math.PI;
  if (reach > 24) return world.far;
  const across = reach / Math.cos((Math.min(80, Math.abs(y) + reach) * Math.PI) / 180);
  return { type: "MultiPolygon", coordinates: world.near.filter((p) => p.south <= y + reach && p.north >= y - reach && p.west <= x + across && p.east >= x - across).map((p) => p.polygon) };
}

/** The first part of a path over the ground, from 0 to 1 of its length, following the globe's curve. */
export function part(points: readonly Point[], t: number): Point[] {
  const legs = points.slice(1).map((p, i) => ({ from: points[i]!, to: p, far: geoDistance(points[i]!, p) }));
  let left = legs.reduce((sum, l) => sum + l.far, 0) * Math.max(0, Math.min(1, t));
  const out: Point[] = points.length ? [points[0]!] : [];
  for (const { from, to, far } of legs) {
    if (left <= 0) break;
    out.push(left >= far ? to : geoInterpolate(from, to)(left / far));
    left -= far;
  }
  return out;
}
