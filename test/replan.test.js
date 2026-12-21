// Re-planning on a fictional 900 km route with places every 100 km. Run with: node --test
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "../src/core.js"), "utf8");
const spot = (id, km, o) => Object.assign({ id, n: id, t: "camp", win: "ja", sh: true, lat: 50 + km / 111.2, lon: 10 }, o);
function setup(places, days) {
  const c = { module: { exports: {} }, console };
  c.ROUTE = [[50, 10, "muc"], [50 + 900 / 111.2, 10, "home"]]; c.LEGKM = { home: 900 }; c.LEGSEA = {}; c.DAYS = days;
  c.SPOTS = [...places, spot("home", 900, { t: "home" })];
  vm.runInNewContext(src, c); const m = c.module.exports, route = m.buildRoute();
  return (start, anchors, mode, plan) => m.replan(route, m.placeSpots(route, c.SPOTS), start, { freeKm: 400, workKm: 200, ferryKm: 60, speed: 75, maxOff: 20 }, anchors, [], mode || "catch", null, plan);
}
const P = [1, 2, 3, 4, 5, 6, 7, 8].map(k => spot("p" + k, k * 100)), D = ["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04"].map((d, i) => ({ d, to: ["p3", "p5", "p7", "home"][i], work: 0 }));
const ids = r => Array.from(r.days, d => d.spot.id), HOME = [{ i: 3, id: "home" }];

test("falling behind: returns to the planned places as soon as possible", () => {
  const r = setup(P, D)({ al: 200, day: 0, spot: P[1] }, HOME); assert.equal(r.ok, true); assert.deepEqual(ids(r), ["p5", "p7", "home"]);
});
test("fixed points are kept", () => {
  const r = setup(P, D)({ al: 100, day: 0, spot: P[0] }, [{ i: 2, id: "p6" }, ...HOME]); assert.equal(ids(r)[1], "p6"); assert.equal(r.ok, true);
});
test("looks ahead: does not stop early if the next place is then out of reach", () => {
  const gap = P.filter(p => !["p6", "p7"].includes(p.id)); // from p4 the next places are p5 and p8 (400 km)
  const r = setup(gap, D)({ al: 200, day: 0, spot: P[1] }, HOME); assert.equal(r.ok, true); assert.ok(r.days.every(d => d.km <= 405));
});
test("closed places are never suggested", () => {
  const r = setup(P.map(p => p.id === "p5" ? { ...p, win: "nein" } : p), D)({ al: 200, day: 0, spot: P[1] }, HOME); assert.ok(!ids(r).includes("p5"));
});
test("says so when the destination can't be reached in time", () => {
  const r = setup(P, D)({ al: 100, day: 2, spot: P[0] }, HOME); assert.equal(r.ok, false); assert.equal(r.warn.length, 1);
});
test("spare day with nothing left to drive: stay", () => {
  const r = setup(P, D)({ al: 800, day: 0, spot: P[7] }, [{ i: 2, id: "p8", al: 800 }, ...HOME]); assert.deepEqual(ids(r), ["p8", "p8", "home"]); assert.equal(r.days[0].km, 0);
});
