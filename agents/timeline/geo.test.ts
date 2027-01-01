import assert from "node:assert/strict";
import { test } from "node:test";
import { aim, findRegion, glide, inView, mapBox, part } from "../../render/src/geo.ts";
import { checkMap, loadWorld, mapWords, planMap } from "./geo.ts";
import type { MapPlan, Place } from "./geo.ts";
import { whenSaid } from "./timeline.ts";

const found = "https://example.com/place";
const buffalo: Place = { name: "Buffalo", at: [42.886, -78.878], in: "New York", found };
const cleveland: Place = { name: "Cleveland", at: [41.499, -81.694], in: "Ohio", found };
const check = (plan: MapPlan, tall = false, known = (_: string) => true) => checkMap(plan, tall, known);

test("a good map passes, wide and tall", () => {
  const plan: MapPlan = { title: "Across the lake", places: [cleveland, { ...buffalo, leg: "dashed", via: [[42.2, -80.5]], note: "The port" }], regions: ["Lake Erie"], view: ["world", "places"] };
  assert.deepEqual(check(plan), []);
  assert.deepEqual(check(plan, true), []);
  assert.deepEqual(mapWords(plan), ["Across the lake", "Cleveland", "Buffalo", "The port", "Lake Erie"]);
});

test("a wrong position is caught", () => {
  assert.match(check({ places: [{ ...buffalo, at: [-78.878, 42.886] }] }).join(), /isn't in New York/, "latitude and longitude swapped");
  assert.match(check({ places: [{ ...buffalo, at: [42.886, 78.878] }] }).join(), /isn't in New York/, "missing minus sign");
  assert.match(check({ places: [{ ...buffalo, in: "Ohio" }] }).join(), /isn't in Ohio/);
  assert.match(check({ places: [{ ...buffalo, at: [143, -86] }] }).join(), /latitude, then longitude/);
});

test("names must be approved, and positions need a link", () => {
  assert.match(check({ places: [buffalo] }, false, () => false).join(), /Buffalo isn't in the approved script/);
  assert.match(check({ places: [], regions: ["Ohio"] }, false, () => false).join(), /Ohio isn't in the approved script/);
  assert.match(check({ places: [{ ...buffalo, found: "" }] }).join(), /needs the link/);
});

test("mistakes in the plan are named", () => {
  assert.match(check({ places: [] }).join(), /a place or a region/);
  assert.match(check({ places: [{ ...buffalo, leg: "line" }] }).join(), /no route leads to it/);
  assert.match(check({ places: [buffalo], view: "Atlantis" }).join(), /called “Atlantis”/);
  assert.match(check({ places: [buffalo], regions: ["Atlantis"] }).join(), /called “Atlantis”/);
  assert.match(check({ places: [buffalo], view: "France" }).join(), /outside the map's last view/);
  assert.match(check({ places: [buffalo, buffalo] }).join(), /twice/);
});

test("lakes, states and countries with the same name stay apart", () => {
  const world = loadWorld();
  const kind = (name: string) => findRegion(world, name)?.kind;
  assert.deepEqual(["Michigan", "Lake Erie", "Georgia", "Georgia, country", "United States", "Nowhere"].map(kind), ["state", "lake", "state", "country", "country", undefined]);
  assert.ok(["Superior", "Michigan", "Huron", "Erie", "Ontario"].every((n) => findRegion(world, `Lake ${n}`)));
});

test("the United States view fits the lower 48, and zooming is smooth", () => {
  const world = loadWorld(), box = mapBox(1920, 1080, false);
  const us = aim(world, "United States", [], box), state = aim(world, "Michigan", [], box);
  assert.ok(inView(us, box, [-122.33, 47.6]) && inView(us, box, [-80.19, 25.76]) && !inView(us, box, [-149.9, 61.2]));
  assert.ok(state.radius > us.radius * 3);
  const radii = [0, 0.25, 0.5, 0.75, 1].map((t) => glide(us, state, t).radius);
  assert.ok(radii.every((x, i) => !i || x > radii[i - 1]!));
});

test("a route draws part of its way, then all of it", () => {
  assert.equal(part([[0, 0], [10, 0]], 0).length, 1);
  assert.ok(Math.abs(part([[0, 0], [10, 0]], 0.5).at(-1)![0] - 5) < 0.01);
  assert.deepEqual(part([[0, 0], [10, 0], [10, 5]], 1).at(-1), [10, 5]);
});

test("places come in when they're said, in order, with time left to read them", () => {
  const plan: MapPlan = { places: [cleveland, buffalo] };
  const frames = (said: Record<string, number>, length = 300) => planMap(plan, false, length, (n) => said[n], true).places.map((p) => p.frame);
  assert.deepEqual(frames({ Cleveland: 60, Buffalo: 150 }), [60, 150]);
  assert.deepEqual(frames({ Cleveland: 150, Buffalo: 60 }), [150, 180]);
  assert.deepEqual(frames({}), [20, 50]);
  assert.ok(frames({ Cleveland: 295, Buffalo: 299 }).every((f) => f <= 270));
  const short = frames({}, 45);
  assert.ok(short[0]! <= short[1]! && short[1]! <= 45);
  const words = ["From", "Cleveland,", "to", "Grand", "Rapids’s", "gate"].map((text, i) => ({ text, start: i, end: i + 1 }));
  assert.deepEqual(["Cleveland", "Grand Rapids", "Gary"].map((n) => whenSaid(words, n)), [1, 3, undefined]);
});
