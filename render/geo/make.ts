import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Trims Natural Earth's lakes and rivers to what the maps draw. Public domain: https://www.naturalearthdata.com/about/terms-of-use/
// Run it only to refresh them: node render/geo/make.ts <folder with ne_10m_lakes.geojson and ne_50m_rivers_lake_centerlines.geojson>
interface Raw { features: { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } | null }[] }
const from = process.argv[2];
if (!from) throw new Error("Give the folder the Natural Earth files are in");

/** Three decimals is about 100 meters, finer than a pixel at the closest view. */
const round = (x: unknown): unknown => (Array.isArray(x) ? (typeof x[0] === "number" ? x.map((n: number) => Math.round(n * 1000) / 1000) : x.map(round)) : x);
for (const [file, out, most] of [["ne_10m_lakes", "lakes", 4], ["ne_50m_rivers_lake_centerlines", "rivers", 5]] as const) {
  const raw = JSON.parse(readFileSync(join(from, `${file}.geojson`), "utf8")) as Raw;
  const features = raw.features.filter((f) => f.geometry && Number(f.properties.scalerank) <= most && f.properties.featurecla !== "Lake Centerline")
    .map((f) => ({ type: "Feature", properties: { name: f.properties.name_en ?? f.properties.name ?? "" }, geometry: { type: f.geometry!.type, coordinates: round(f.geometry!.coordinates) } }));
  writeFileSync(join(import.meta.dirname, `${out}.json`), JSON.stringify({ type: "FeatureCollection", features }));
  console.log(`${out}: ${features.length}`);
}
