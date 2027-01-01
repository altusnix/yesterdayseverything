import { geoContains, geoPath } from "d3-geo";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { AbsoluteFill, Easing, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { GEO_FILES, findRegion, glide, landFor, mapBox, middle, part, project, readWorld } from "./geo.ts";
import type { Point, Raw, World } from "./geo.ts";
import { HEADLINE, Headline, TEXT, between, fit, useFrame } from "./parts.tsx";
import type { MapView } from "./types.ts";

/** Seconds are in frames here: how long the map takes to draw itself and each leg of a route takes to arrive. */
const DRAW = 20;
const LEG = 24;
const LETTERS = "ABCDEFGHIJ";

/** Every color comes from the brand kit's own. Torn posters gets pale lakes on green, the way the first map designs had them. */
const COLORS = `
[data-theme="navy"] .map {--land: var(--surface); --water: var(--slot); --line: var(--on-surface); --route: var(--surface-alt); --case: var(--surface); --around: var(--surface);}
[data-theme="torn"] .map {--land: var(--surface); --water: var(--note); --line: var(--on-surface); --route: var(--on-surface-alt); --case: var(--surface-alt); --around: var(--surface-alt);}
[data-theme="press"] .map {--land: var(--surface); --water: var(--slot); --line: var(--on-surface); --route: var(--surface-alt); --case: var(--surface); --around: var(--surface);}
.map {--picked: color-mix(in srgb, var(--land) 76%, var(--line)); --picked-lake: color-mix(in srgb, var(--water) 70%, var(--shore)); --shore: var(--line); --pin: var(--label-source); --on-pin: var(--on-label-source);}
[data-theme="torn"] .map {--shore: var(--on-note);}`;

let loading: Promise<World> | undefined;
/** The shapes are big, so each browser tab reads them once. */
const load = () => (loading ??= Promise.all(Object.entries(GEO_FILES).map(async ([key, file]) => [key, await (await fetch(staticFile(`geo/${file}`))).json()] as const))
  .then((all) => readWorld(Object.fromEntries(all) as Raw)));

type Spot = { x: number; y: number; w: number; h: number };
const hits = (a: Spot, b: Spot) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Puts each name beside its pin where it covers nothing else. */
function settle(pins: { name: string; x: number; y: number }[], size: number, room: Spot, route: Spot[]): Spot[] {
  const taken: Spot[] = [...route, ...pins.map(({ x, y }) => ({ x: x - 24, y: y - 24, w: 48, h: 48 }))];
  return pins.map(({ name, x, y }) => {
    const w = name.length * size * 0.49 + 36, h = size + 20;
    const choices = [[x + 34, y - h / 2], [x - 34 - w, y - h / 2], [x - w / 2, y - 34 - h], [x - w / 2, y + 34], [x + 34, y - h - 10], [x - 34 - w, y - h - 10], [x + 34, y + 10], [x - 34 - w, y + 10]]
      .map(([left = 0, top = 0]) => ({ x: left, y: top, w, h }));
    const inside = (s: Spot) => s.x >= room.x && s.y >= room.y && s.x + s.w <= room.x + room.w && s.y + s.h <= room.y + room.h;
    const spot = choices.find((c) => inside(c) && !taken.some((t) => hits(c, t))) ?? choices.find(inside) ?? choices[0]!;
    taken.push(spot);
    return spot;
  });
}

function Panel({ map, lettered }: { map: MapView; lettered: boolean }) {
  const frame = useCurrentFrame();
  const { tall, edge, width } = useFrame();
  const room = (tall ? width : 580) - edge - 40;
  const { lines, size } = map.title ? fit(map.title, room, tall ? 170 : 190) : { lines: [], size: 0 };
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: tall ? "100%" : 580, height: tall ? 580 : "100%", boxSizing: "border-box", padding: tall ? `120px 40px 0 ${edge}px` : `80px 40px 0 ${edge}px`, background: "var(--surface-alt)", color: "var(--on-surface-alt)", fontFamily: TEXT }}>
      {lines.length > 0 && <Headline lines={lines} size={size} color="var(--headline-alt)" />}
      {map.under && <div style={{ fontWeight: 600, fontSize: 42, lineHeight: 1.2, marginTop: 24 }}>{map.under}</div>}
      {lettered && (
        <div style={{ marginTop: 40, display: tall ? "flex" : "block", gap: 32 }}>
          {map.places.map((p, i) => (
            <div key={p.name} style={{ display: "flex", gap: 20, flex: 1, borderTop: "4px solid currentColor", padding: "16px 0 20px", opacity: between(frame, [p.frame, p.frame + 8], [0, 1]) }}>
              <div style={{ fontFamily: HEADLINE, fontWeight: 900, fontSize: 60, lineHeight: 0.95, width: 40 }}>{LETTERS[i]}</div>
              <div style={{ fontWeight: 600, fontSize: 36, lineHeight: 1.15 }}>{p.name}{p.note && <div style={{ fontWeight: 400 }}>{p.note}</div>}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DrawnMap({ map }: { map: MapView }) {
  const frame = useCurrentFrame();
  const { width, height, tall } = useFrame();
  const [world, setWorld] = useState<World | null>(null);
  const [handle] = useState(() => delayRender("Loading the map shapes"));
  useEffect(() => { load().then((w) => { setWorld(w); continueRender(handle); }); }, [handle]);
  if (!world) return null;

  const lettered = map.places.some((p) => p.note);
  const panel = Boolean(map.title || lettered);
  const box = mapBox(width, height, panel);
  const still = map.from.radius === map.to.radius && map.from.center.join() === map.to.center.join();
  const travel = still ? 1 : interpolate(frame, [8, 8 + 80], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const camera = glide(map.from, map.to, travel);
  const projection = project(camera, box).clipExtent([[-60, -60], [width + 60, height + 60]]);
  const path = geoPath(projection);
  const d = (shape: Parameters<typeof path>[0]) => path(shape) ?? "";
  const line = (points: Point[]) => d({ type: "LineString", coordinates: points });

  // How many kilometers one pixel covers decides which lines are worth drawing.
  const scale = 6371 / camera.radius;
  const faint = (far: number) => interpolate(scale, [far * 0.6, far], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const picked = map.regions.flatMap((name) => findRegion(world, name) ?? []);
  const lakes = world.lakes.filter((l) => scale < 2 || /^(Superior|Michigan|Huron|Erie|Ontario)$/.test(l.properties.name));
  const lakeShape = { type: "GeometryCollection", geometries: lakes.map((l) => l.geometry) };
  const land = d(landFor(world, camera, width, height));
  const water = d(lakeShape);

  // Names keep to one side of their pin, worked out for where the map comes to rest.
  const rest = project(map.to, box);
  const size = tall ? 52 : 48;
  const at = (place: { at: Point }, p = projection) => { const [x, y] = p(place.at) ?? [-999, -999]; return { x, y }; };
  const route = map.places.flatMap((p, i) => {
    const way = p.leg && map.places[i - 1] ? [map.places[i - 1]!.at, ...p.via, p.at] : [];
    return way.length ? Array.from({ length: 40 }, (_, n) => at({ at: part(way, n / 39).at(-1)! }, rest)).map(({ x, y }) => ({ x: x - 8, y: y - 8, w: 16, h: 16 })) : [];
  });
  const spots = settle(map.places.map((p) => ({ name: p.name, ...at(p, rest) })), size, { x: box.left - 20, y: box.top - 20, w: box.width + 40, h: box.height + 40 }, route);
  const pins = map.places.map((p) => at(p, rest));
  const tag: CSSProperties = { position: "absolute", whiteSpace: "nowrap", fontFamily: HEADLINE, fontWeight: 900, lineHeight: 1 };

  return (
    <AbsoluteFill className="map" style={{ background: "var(--around)" }}>
      <style>{COLORS}</style>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" strokeLinejoin="round" strokeLinecap="butt">
        <defs><clipPath id="drawn"><rect x="0" y="0" height={height} width={map.fresh ? between(frame, [0, DRAW], [0, width]) : width} /></clipPath></defs>
        <path d={d({ type: "Sphere" })} fill="var(--water)" />
        <path d={land} fill="var(--land)" />
        {picked.filter((r) => r.kind !== "lake").map((r) => <path key={r.properties.name} d={d(r)} fill="var(--picked)" opacity={between(frame, [DRAW, DRAW + 15], [0, 1])} />)}
        <g clipPath="url(#drawn)" stroke="var(--line)">
          <path d={d(world.rivers)} stroke="var(--water)" strokeWidth={3} opacity={faint(3)} />
          <path d={d(world.states)} strokeWidth={2} strokeDasharray="14 7 3 7" opacity={0.6 * faint(7)} />
          <path d={d(world.borders)} strokeWidth={scale > 7 ? 1.5 : 3} opacity={0.8} />
        </g>
        {/* Borders run through the middle of the lakes, so the lakes go on top of them. */}
        <path clipPath="url(#drawn)" d={land} stroke="var(--shore)" strokeWidth={scale > 7 ? 2 : 3} />
        <path d={water} fill="var(--water)" />
        {picked.filter((r) => r.kind === "lake").map((r) => <path key={r.properties.name} d={d(r)} fill="var(--picked-lake)" opacity={between(frame, [DRAW, DRAW + 15], [0, 1])} />)}
        <g clipPath="url(#drawn)" stroke="var(--shore)" strokeWidth={scale > 7 ? 2 : 3}><path d={water} /><path d={d({ type: "Sphere" })} stroke="var(--line)" /></g>
        {map.places.map((p, i) => {
          const last = map.places[i - 1];
          if (!p.leg || !last) return null;
          const t = interpolate(frame, [Math.max(last.frame, p.frame - LEG), p.frame], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const leg = line(part([last.at, ...p.via, p.at], t));
          const dash = p.leg === "dashed" ? "22 16" : undefined;
          return t > 0 && <g key={p.name}><path d={leg} stroke="var(--case)" strokeWidth={18} strokeDasharray={dash} /><path d={leg} stroke="var(--route)" strokeWidth={10} strokeDasharray={dash} /></g>;
        })}
      </svg>
      {picked.map((r) => {
        const { x, y } = at({ at: middle(r) }, rest);
        const now = at({ at: middle(r) });
        const words = r.kind === "lake" ? ["Lake", r.properties.name] : [r.properties.name.replace(" of America", "")];
        const taken = [...route, ...spots, ...pins.map((p) => ({ x: p.x - 24, y: p.y - 24, w: 48, h: 48 }))];
        // A region's name only shows where it fits: inside the region, and clear of everything on it.
        const fits = (type: number, by: number) => {
          const w = Math.max(...words.map((t) => t.length)) * type * 0.49, h = type * words.length;
          return [-w / 2, 0, w / 2].every((dx) => [-h / 2, h / 2].every((dy) => { const on = rest.invert([x + dx, y + by + dy]); return on && geoContains(r, on); }))
            && !taken.some((s) => hits({ x: x - w / 2, y: y + by - h / 2, w, h }, s));
        };
        const spot = [size, 38, 32].flatMap((type) => [0, 40, -40, 80, -80, 130, -130, 180, -180].map((by) => ({ type, by }))).find(({ type, by }) => fits(type, by));
        return spot && <div key={r.properties.name} style={{ ...tag, left: now.x, top: now.y + spot.by, transform: "translate(-50%, -50%)", textAlign: "center", fontSize: spot.type, color: r.kind === "lake" ? "var(--shore)" : "var(--line)", opacity: interpolate(travel, [0.97, 1], [0, 1], { extrapolateLeft: "clamp" }) * between(frame, [DRAW, DRAW + 15], [0, 1]) }}>{words.map((t) => <div key={t}>{t}</div>)}</div>;
      })}
      {map.places.map((p, i) => {
        const { x, y } = at(p);
        const spot = spots[i]!;
        const home = pins[i]!;
        const main = i === map.places.length - 1;
        const wide = lettered ? 52 : main ? 40 : 28;
        return frame >= p.frame && (
          <div key={p.name} style={{ position: "absolute", left: x, top: y, opacity: between(frame, [p.frame, p.frame + 5], [0, 1]) }}>
            <div style={{ ...tag, left: spot.x - home.x, top: spot.y - home.y, fontSize: size, padding: "10px 18px", background: "var(--pin)", color: "var(--on-pin)", boxShadow: "inset 0 0 0 4px var(--on-pin)" }}>{p.name}</div>
            <div style={{ ...tag, left: -wide / 2, top: -wide / 2, width: wide, height: wide, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 38, background: main && !lettered ? "var(--label-credit)" : "var(--pin)", color: "var(--on-pin)", border: "5px solid var(--on-pin)" }}>{lettered && LETTERS[i]}</div>
          </div>
        );
      })}
      {panel && <Panel map={map} lettered={lettered} />}
    </AbsoluteFill>
  );
}
