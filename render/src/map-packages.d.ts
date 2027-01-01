/** The few parts of d3-geo and topojson-client the maps use. Neither package ships its own types. */
declare module "d3-geo" {
  type Point = [number, number];
  interface Shape { type: string; [key: string]: unknown }
  interface Projection {
    (point: Point): Point | null;
    invert(point: Point): Point | null;
    rotate(angles: [number, number]): Projection;
    scale(scale: number): Projection;
    translate(point: Point): Projection;
    clipExtent(extent: [Point, Point] | null): Projection;
  }
  interface Path { (shape: Shape): string | null; bounds(shape: Shape): [Point, Point] }
  export function geoOrthographic(): Projection;
  export function geoPath(projection: Projection): Path;
  export function geoCentroid(shape: Shape): Point;
  export function geoContains(shape: Shape, point: Point): boolean;
  export function geoDistance(a: Point, b: Point): number;
  export function geoArea(shape: Shape): number;
  export function geoInterpolate(a: Point, b: Point): (t: number) => Point;
}
declare module "topojson-client" {
  interface Topology { objects: Record<string, unknown> }
  interface Shape { type: string; [key: string]: unknown }
  export function feature(topology: Topology, object: unknown): { type: string; features: { type: "Feature"; properties: { name: string }; geometry: { type: string; coordinates: never } }[] };
  export function mesh(topology: Topology, object: unknown, filter?: (a: unknown, b: unknown) => boolean): Shape;
}
