// Unit tests for the planning core (src/core.js).
// Uses a small, fictional route so no real trip data is needed.
// Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");

// core.js reads its trip data from globals – provide a fictional sample trip.
// Stops: start -> a (road, 120 km) -> b (ferry, 80 km) -> c (road, 200 km)
global.ROUTE = [
  [50.0, 8.0, "start"],
  [50.5, 8.5, null],
  [51.0, 9.0, "a"],
  [51.5, 9.5, "b"],
  [52.0, 10.0, null],
  [52.5, 10.5, "c"],
];
global.LEGKM = { a: 120, b: 80, c: 200 };
global.LEGSEA = { b: true };
global.SPOTS = [];

const core = require("../src/core.js");

test("hav: distance between two known points", () => {
  // Berlin -> Paris, great-circle distance is about 878 km
  const d = core.hav([52.52, 13.405], [48.8566, 2.3522]);
  assert.ok(Math.abs(d - 878) < 5, `expected ~878 km, got ${d}`);
});

test("hav: same point is zero", () => {
  assert.equal(core.hav([60, 25], [60, 25]), 0);
});

test("buildRoute: splits into legs and calibrates to planned km", () => {
  const r = core.buildRoute();
  assert.equal(r.legs.length, 3);
  assert.equal(r.total, 400);
  assert.equal(r.stopAlong.a, 120);
  assert.equal(r.stopAlong.b, 200);
  assert.equal(r.stopAlong.c, 400);
});

test("buildRoute: ferry leg is marked as sea", () => {
  const r = core.buildRoute();
  const ferry = r.legs.find((l) => l.to === "b");
  assert.equal(ferry.sea, true);
  assert.equal(r.legs.find((l) => l.to === "a").sea, false);
});

test("buildRoute: along values increase monotonically", () => {
  const { pts } = core.buildRoute();
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i].al >= pts[i - 1].al);
});

test("project: point on the route projects with ~0 km offset", () => {
  const r = core.buildRoute();
  const p = core.project(r, 50.5, 8.5);
  assert.ok(p.off < 0.5, `offset ${p.off}`);
  assert.ok(Math.abs(p.al - 60) < 2, `along ${p.al}`);
});

test("project: ignores ferry segments", () => {
  const r = core.buildRoute();
  // Midpoint of the ferry leg – must snap to a road segment, not the sea
  const p = core.project(r, 51.25, 9.25);
  const seg = r.pts[p.seg];
  assert.equal(seg.sea, false);
});

test("pointAt: start and end of route", () => {
  const r = core.buildRoute();
  assert.deepEqual(core.pointAt(r, 0), [50.0, 8.0]);
  assert.deepEqual(core.pointAt(r, 10_000), [52.5, 10.5]);
});
