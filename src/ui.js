{
const DEMO = !!window.ETAPPE_DEMO;
// ===== Reise-Server, Teil 1: Reisedaten vom Server über die eingebauten legen (vor allem anderen) =====
// SRV.base = letzter Stand der Reisedaten, SRV.shadow = zuletzt abgeglichener Planungsstand
var SRV = null, srvBusy = false, srvTimer = null, srvApplying = false;
const SRV_KEY = "etappe_srv", SRV_PREV = "etappe_srv_prev";
const SRV_DOCS = { TRIP, ROUTE, LEGKM, LEGSEA, SHORT, COUNTRY, COUNTRY_SRC, SVC_RULES, SVC_SRC, PACK_SEED };
const SRV_BASEKINDS = ["spots", "sights", "days", "guide", "doc"];
function srvSave() { try { localStorage.setItem(SRV_KEY, JSON.stringify(SRV)); return true; } catch (e) { return false; } }
function srvOn() { return !DEMO && !!(SRV && SRV.token); }
const srvCanon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, y) => (o[y] = x[y], o), {}) : x);
// Eingebaute Reisedaten als Einzelteile (für den ersten Upload); Buchungsnummern bleiben auf dem Handy
const SRV_BUILTIN = DEMO ? [] : (() => {
  const L = [], add = (k, id, v) => { if (v != null) L.push({ k, id: String(id), v: JSON.parse(JSON.stringify(v)) }); };
  SPOTS.forEach(s => add("spots", s.id, s)); SIGHTS.forEach(s => add("sights", s.id, s));
  BASE_DAYS.forEach((D, i) => { add("days", D.d, D); add("guide", D.d, GUIDE[i]); });
  Object.keys(SRV_DOCS).forEach(k => add("doc", k, SRV_DOCS[k]));
  L.forEach(x => { if (x.k === "doc" && x.id === "TRIP" && x.v.ferry) delete x.v.ferry.ref; });
  return L;
})();
function srvOverlay(B) {
  const vals = k => Object.values(B[k] || {}), ok = s => s && s.id && isFinite(s.lat) && isFinite(s.lon) && s.n;
  if (!vals("spots").some(ok) || !vals("days").length || !B.doc || !B.doc.ROUTE || !B.doc.TRIP) return false;
  const ref = TRIP.ferry && TRIP.ferry.ref;
  const fill = (t, v) => { if (Array.isArray(t)) { t.length = 0; t.push(...v); } else { Object.keys(t).forEach(k => delete t[k]); Object.assign(t, v); } };
  Object.keys(SRV_DOCS).forEach(k => { if (B.doc[k]) fill(SRV_DOCS[k], JSON.parse(JSON.stringify(B.doc[k]))); });
  if (ref && TRIP.ferry) TRIP.ferry.ref = ref;
  fill(SPOTS, vals("spots").filter(ok)); fill(SIGHTS, vals("sights").filter(ok));
  const D = vals("days").filter(x => x && x.d).sort((a, b) => a.d < b.d ? -1 : 1);
  fill(BASE_DAYS, D); fill(GUIDE, Array.isArray(GUIDE) ? D.map(x => (B.guide || {})[x.d] || { sec: [] }) : D.reduce((o, x, i) => (o[i] = (B.guide || {})[x.d] || { sec: [] }, o), {}));
  return true;
}
if (!DEMO) {
  try { SRV = JSON.parse(localStorage.getItem(SRV_KEY) || "null"); } catch (e) { SRV = null; }
  if (SRV && SRV.token && SRV.base) {
    // Startet die App mit den Serverdaten nicht, nimmt der nächste Start die eingebauten
    if (SRV.booting) { SRV.skip = SRV.baseV; SRV.booting = false; srvSave(); }
    if (SRV.skip !== SRV.baseV) { SRV.booting = true; srvSave(); srvOverlay(JSON.parse(JSON.stringify(SRV.base))); }
  }
}

// ===== Zustand =====
const KEY = DEMO ? "etappe_demo_v1" : "rt_fin_v1";
const DEF = { v: 4, dayCfg: {}, photos: {}, settings: { freeKm: 650, workKm: 400, ferryKm: 60, speed: 75, maxOff: 20 }, fixed: ["gal", "rii"], must: { a_rii: true }, active: {}, pos: null, own: [], osm: [], osmDone: {}, geo: {}, view: "today", dayOv: null, sosKm: 100, sosFilter: "all", trip: {}, ferry: {}, fixpts: [], ownSights: [], sightNote: {}, detF: "all" };
let ST, LAST = null; // LAST = zuletzt von diesem Fenster gelesener oder geschriebener Stand
function load() {
  try { LAST = localStorage.getItem(KEY); ST = Object.assign(structuredClone(DEF), JSON.parse(LAST || "{}")); } catch (e) { ST = structuredClone(DEF); }
  ST.settings = Object.assign({}, DEF.settings, ST.settings);
  if (!ST.v || ST.v < 2) { if (!ST.fixed.includes("gal")) ST.fixed.push("gal"); ST.v = 2; }
  if (ST.v < 3) { ST.v = 3; if (ST.view === "plan") ST.view = "route"; }
  if (ST.v < 4) {
    const A = {}; Object.keys(ST.active || {}).forEach(k => { const B = BASE_DAYS[+k]; if (/^\d+$/.test(k) && B) A[B.d] = ST.active[k]; else if (!/^\d+$/.test(k)) A[k] = ST.active[k]; }); ST.active = A;
    (ST.fixpts || []).forEach(f => { if (f.d == null && BASE_DAYS[f.i]) f.d = BASE_DAYS[f.i].d; delete f.i; });
    ST.dayOv = null; ST.v = 4;
  }
  ["trip", "ferry", "sightNote", "dayCfg", "photos", "active"].forEach(k => { if (!ST[k] || typeof ST[k] !== "object") ST[k] = {}; });
  ["fixpts", "ownSights", "own", "osm"].forEach(k => { if (!Array.isArray(ST[k])) ST[k] = []; });
}
function save() { try { const t = JSON.stringify(ST); localStorage.setItem(KEY, t); LAST = t; } catch (e) { saveFull(); } srvTouch(); }
// Speicher voll: lieber geladene Karten- und Fotodaten verwerfen als eine Planung verlieren
function saveFull() {
  for (const k of ["photos", "osm", "geo"]) {
    ST[k] = structuredClone(DEF[k]); if (k === "osm") ST.osmDone = {};
    try { const t = JSON.stringify(ST); localStorage.setItem(KEY, t); LAST = t; setTimeout(() => toast("Der Speicher war voll. Eure Planung ist gesichert, einige Offline-Daten wurden entfernt."), 0); return; } catch (e) { }
  }
  setTimeout(() => toast("Speichern nicht möglich: Der Speicher dieses Browsers ist voll oder gesperrt."), 0);
}
load();

// ===== Reise (Start, Ziel, Fähre) anwenden =====
const FIRST_LEG = ROUTE.slice(1).find(p => p[2])[2];
const BASE = { s: [ROUTE[0][0], ROUTE[0][1]], e: [ROUTE[ROUTE.length - 1][0], ROUTE[ROUTE.length - 1][1]], d0: LEGKM[FIRST_LEG], dl: LEGKM.home, ferry: Object.assign({}, TRIP.ferry) };
function T() { return Object.assign({ startName: TRIP.startName, startLat: TRIP.startLat, startLon: TRIP.startLon, startDate: TRIP.start, startTime: "", endName: TRIP.endName, endLat: TRIP.endLat, endLon: TRIP.endLon, endDate: TRIP.endDate, endTime: "", endFixed: true }, ST.trip); }
function applyTrip() {
  const t = T(), n = ROUTE.length;
  ROUTE[0][0] = +t.startLat; ROUTE[0][1] = +t.startLon;
  ROUTE[n - 1][0] = +t.endLat; ROUTE[n - 1][1] = +t.endLon;
  const p1 = [ROUTE[1][0], ROUTE[1][1]], pl = [ROUTE[n - 2][0], ROUTE[n - 2][1]];
  LEGKM[FIRST_LEG] = Math.max(5, Math.round(BASE.d0 + 1.25 * (hav([t.startLat, t.startLon], p1) - hav(BASE.s, p1))));
  LEGKM.home = Math.max(5, Math.round(BASE.dl + 1.25 * (hav([t.endLat, t.endLon], pl) - hav(BASE.e, pl))));
  const bf = BASE_DAYS.find(D => D.ferry); if (bf) BASE_DAYS.forEach(D => { if (D.to === FIRST_LEG) D.km = LEGKM[FIRST_LEG]; if (D.to === "home") D.km = LEGKM.home; });
  const h = SPOTS.find(s => s.id === "home"); if (h) { h.n = t.endName; h.lat = +t.endLat; h.lon = +t.endLon; h.addr = t.endAddr || undefined; h.navAddr = !!t.endAddr; }
  TRIP.ferry = Object.assign({}, BASE.ferry, ST.ferry);
  SHORT.muc = t.startName; SHORT.home = t.endName.replace(/\s*\(.*\)$/, "") || "Ziel";
}

let ROUTE_C, PLACED;

// Tage aus Start-/Enddatum, Fährdaten und Tageseinstellungen erzeugen
function makeDays() {
  const t = T(), F = TRIP.ferry, out = [], bi = {};
  BASE_DAYS.forEach((D, k) => bi[D.d] = k);
  const bF = BASE_DAYS.findIndex(D => D.ferry), bS = BASE_DAYS.findIndex(D => D.sea);
  const start = t.startDate, end = t.endDate < start ? start : t.endDate;
  for (let d = start, n = 0; d <= end && n < 60; d = addDays(d, 1), n++) {
    const k = bi[d], B = k != null ? BASE_DAYS[k] : null; let D;
    if (d === end) D = Object.assign({}, B && B.to === "home" ? B : { work: 0, sh: false, txt: "Heimfahrt." }, { d, to: "home", ferry: false, sea: false });
    else if (d === F.date && bF >= 0) D = Object.assign({}, BASE_DAYS[bF], { d });
    else if (d === F.arrDate && F.arrDate > F.date && bS >= 0) D = Object.assign({}, BASE_DAYS[bS], { d });
    else if (d > F.date && d < F.arrDate) D = { d, to: null, sea: true, seaMid: true, lim: 0, work: 0, txt: "Auf See." };
    else if (B && B.to !== "home" && ((d < F.date && k < bF) || (d > F.arrDate && k > bS))) D = Object.assign({}, B);
    else D = { d, to: null, gen: true, work: B ? B.work || 0 : 0, sh: null, txt: "" };
    const c = ST.dayCfg[d] || {};
    if (c.lim != null) D.lim = c.lim; if (c.work != null) D.work = c.work; if (c.dep) D.dep = c.dep; if (c.arr) D.arr = c.arr; if (c.note) D.note = c.note;
    out.push(D);
  }
  if (t.startTime && !out[0].dep) out[0].dep = t.startTime;
  if (t.endTime && !out[out.length - 1].arr) out[out.length - 1].arr = t.endTime;
  out.forEach(D => { if (D.sea && !D.seaMid && D.lim == null && ((ST.fixpts || []).some(f => f.d === D.d) || ST.active[D.d])) { D.lim = 350; D.limAuto = true; } if (D.sea && !D.seaMid && D.lim != null && !D.dep) D.dep = F.arrTime; });
  (ST.fixpts || []).forEach(f => { const D = out.find(x => x.d === f.d); if (D && f.time && toMin(f.time) != null && (!D.arr || toMin(f.time) < toMin(D.arr))) D.arr = f.time; });
  DAYS.length = 0; DAYS.push(...out);
}
// Bekannte Ziele (Vorlage oder selbst gewählt) bleiben stehen. Neu geplant wird nur ein Tag, der kein Ziel hat
// oder sein Ziel im Limit nicht mehr erreicht; danach geht es so bald wie möglich auf die bisherigen Plätze zurück.
let AUTO = {}, AUTO_WARN = [];
function planTargets(from) { const p = { orig: {}, km: {} }; for (let k = from; k < DAYS.length; k++) { const P = planDay(k); if (P.spot && !P.missing) p.orig[k] = P.spot.id; const B = BASE_DAYS.find(x => x.d === DAYS[k].d && P.spot && x.to === P.spot.id); if (B && B.km && !ownLimit(DAYS[k])) p.km[k] = B.km; } return p; }
const ownLimit = D => { const c = ST.dayCfg[D.d] || {}; return c.lim != null || !!(D.dep && D.arr); };
function holdPoints() { const H = anchorsNow(), has = new Set(H.map(a => a.i)); DAYS.forEach((D, i) => { if (ST.active[D.d] && !D.ferry && !D.seaMid && !has.has(i)) H.push({ i, id: ST.active[D.d].id, al: ST.active[D.d].al }); }); return H.sort((a, b) => a.i - b.i); }
function autoPlan() {
  AUTO = {}; AUTO_WARN = [];
  const hold = holdPoints(), held = new Set(hold.map(a => a.i));
  const must = allSights().filter(a => ST.must[a.id]).map(a => Object.assign({}, a, { alHint: sightDay(a).al }));
  DAYS.forEach((D, i) => {
    if (held.has(i) || D.ferry || D.seaMid || (D.sea && D.lim == null) || i === DAYS.length - 1) return;
    const P = planDay(i), pv = i > 0 ? planDay(i - 1).spot : null, al = pv ? pv.al : 0, bud = dayBudget(i, ST.settings), B = BASE_DAYS.find(x => x.d === D.d && x.to === D.to);
    if (D.to && !D.gen && P.spot && !P.missing && P.spot.al >= al - 1 && (P.km <= bud + 5 || (!ownLimit(D) && B && P.km <= (B.km || 0) + 30))) return;
    const r = replan(ROUTE_C, PLACED, { al, day: i - 1, spot: pv && pv.t !== "port" ? pv : null }, ST.settings, hold, must, "catch", null, planTargets(i)), d = r.days[0]; if (!d) return;
    AUTO[D.d] = { id: d.spot.id, al: d.spot.al, spot: d.spot.gen || d.spot.own || String(d.spot.id).startsWith("osm") ? strip(d.spot) : undefined };
  });
  DAYS.forEach((D, i) => {
    const P = planDay(i), bud = dayBudget(i, ST.settings); if (!P.spot || D.ferry || D.seaMid || (D.sea && D.lim == null)) return;
    const B = BASE_DAYS.find(x => x.d === D.d && x.to === P.spot.id);
    if (P.spot.gen) AUTO_WARN.push(`${fmtDate(D.d)}: In Reichweite ist kein Platz bekannt.`);
    else if (P.km > bud + 5 && !(!ownLimit(D) && !P.changed && B && P.km <= (B.km || 0) + 30)) AUTO_WARN.push(`${fmtDate(D.d)}: ${Math.round(P.km)} km bis ${shortName(i)}, das Limit sind ${bud} km.`);
  });
}
// Geladene OpenStreetMap-Plätze (oft Tausende) nur neu zuordnen, wenn sich Strecke oder Bestand geändert haben
let OSM_C = null;
function placedOsm(cur) {
  if (!ST.osm.length) return [];
  let sig = ROUTE_C.pts.length + "|" + SPOTS.length; let h = 0; for (const p of ROUTE_C.pts) h = (h * 31 + p.la * 7919 + p.lo * 104729 + p.al * 13) % 1e9; sig += "|" + h;
  if (OSM_C && OSM_C.src === ST.osm && OSM_C.n === ST.osm.length && OSM_C.sig === sig) return OSM_C.out;
  const near = (s, o) => Math.abs(s.lat - o.lat) < 0.004 && Math.abs(s.lon - o.lon) < 0.02 && hav([s.lat, s.lon], [o.lat, o.lon]) < 0.4;
  const out = placeSpots(ROUTE_C, ST.osm.filter(o => !cur.has(o.id) && !SPOTS.some(s => near(s, o))));
  OSM_C = { src: ST.osm, n: ST.osm.length, sig, out }; return out;
}
function rebuild() {
  applyTrip(); makeDays();
  ROUTE_C = buildRoute(ST.geo);
  const cur = new Set(SPOTS.map(s => s.id));
  const extra = [...ST.own.map(s => Object.assign({ own: true }, s))];
  PLACED = placeSpots(ROUTE_C, [...SPOTS, ...extra.filter(s => !cur.has(s.id))]).concat(placedOsm(cur));
  autoPlan();
}

// ===== Helfer =====
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayIso = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const km = v => Math.round(v).toLocaleString("de-DE") + " km";
const hrs = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") + " h"; };
const dShort = iso => new Date(iso + "T12:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
const typeName = { camp: "Campingplatz", stell: "Stellplatz", frei: "Parkplatz", port: "Hafen", svc: "Versorgung", home: "Zuhause" };
const winName = { ja: "Winter offen", teil: "Winter eingeschränkt", unklar: "Winter unbestätigt", nein: "Im Winter zu" };
function toast(t) { const el = $("#toast"); el.textContent = t; el.style.display = "block"; clearTimeout(el._t); el._t = setTimeout(() => el.style.display = "none", 3000); }
const num = v => parseFloat(String(v).replace(",", "."));

const IC = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  map: '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  all: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  leg: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8 16l8-8"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"/>',
  sos: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  nav: '<path d="M3 11l18-8-8 18-2-8-8-2z"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>',
  bed: '<path d="M3 18V7M21 18v-5a3 3 0 0 0-3-3H9v6"/><path d="M3 15h18"/><circle cx="6" cy="11" r="2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gps: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2.2-1.3L14 3h-4l-.4 2.4A7 7 0 0 0 7.4 6.7l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .9.1 1.3l-2 1.6 2 3.4 2.4-1c.6.5 1.4 1 2.2 1.3L10 21h4l.4-2.4c.8-.3 1.6-.8 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  ferry: '<path d="M3 17l2 3h14l2-3M5 17l1-6h12l1 6M9 11V7h6v4M12 7V4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  home: '<path d="M3 11l9-7 9 7v9H5z"/><path d="M10 20v-5h4v5"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  pot: '<path d="M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2 12h3M19 12h3M9 7V4M15 7V4"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const chev = `<span class="chev">${icon("chev")}</span>`;

function clampP(t, n) { if (!t) return ""; return t.length > (n || 170) ? `<p class="clamp" style="margin:0">${esc(t)}</p><button class="more" data-more>… mehr</button>` : `<p style="margin:0">${esc(t)}</p>`; }

function chipsFor(s) {
  if (!s) return "";
  if (s.t === "home") return `<div class="chips"><span class="chip c-fix">Ziel</span></div>`;
  if (s.t === "privat") return `<div class="chips"><span class="chip c-fix">Private Übernachtung</span></div>`;
  let b = `<span class="chip">${typeName[s.t] || s.t}</span>`;
  if (s.booked) b += `<span class="chip c-fix">reserviert</span>`;
  if (s.win && s.t !== "svc") b += `<span class="chip c-${s.win}">${winName[s.win]}</span>`;
  if (s.t !== "svc") b += s.sh === true ? `<span class="chip">Dusche</span>` : s.sh === false ? `<span class="chip">ohne Dusche</span>` : `<span class="chip">Dusche ?</span>`;
  if (s.el) b += `<span class="chip">Strom</span>`;
  if (s.own) b += `<span class="chip c-fix">eigener Platz</span>`;
  if (s.src && s.src[0] === "osm") b += `<span class="chip">OSM</span>`;
  return `<div class="chips">${b}</div>`;
}
const svcName = { w: "Wasser", g: "Grauwasser", k: "Kassette/WC" };
function svcShort(s) { const v = s && s.svc; if (!v) return ""; const f = k => v[k] === 1 ? "✓" : v[k] === 0 ? "✗" : "?"; return `Wasser ${f("w")} · Grau ${f("g")} · WC ${f("k")}`; }
function svcBlock(s) {
  const v = s.svc; if (!v) return "";
  return `<div class="chips" style="margin-top:8px">${["w", "g", "k"].map(k => `<span class="chip ${v[k] === 1 ? "c-ja" : v[k] === 0 ? "c-nein" : ""}">${svcName[k]} ${v[k] === 1 ? "ja" : v[k] === 0 ? "nein" : "?"}</span>`).join("")}</div>${v.n ? `<p class="note" style="margin:6px 0 0">${esc(v.n)}</p>` : ""}`;
}
function navBtns(s) {
  if (!s || s.lat == null) return "";
  const useAddr = (s.approx || s.navAddr) && s.addr;
  const dest = useAddr ? encodeURIComponent(s.addr) : s.lat.toFixed(6) + "," + s.lon.toFixed(6);
  const g = "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + dest;
  const geo = useAddr ? "geo:0,0?q=" + encodeURIComponent(s.addr) : `geo:${s.lat.toFixed(6)},${s.lon.toFixed(6)}?q=${s.lat.toFixed(6)},${s.lon.toFixed(6)}(${encodeURIComponent(s.n)})`;
  return `<div class="btns"><a class="btn n w" href="${g}" target="_blank" rel="noopener">${icon("nav")} Navi starten</a><a class="btn ico" href="${geo}" aria-label="Andere Navi-App" title="Andere Navi-App">${icon("more")}</a></div>`;
}
function webBtn(s) {
  if (!s || s.t === "home" || s.t === "privat" || s.t === "svc" && !s.web) return "";
  if (s.web) return `<a class="btn w" href="${esc(s.web)}" target="_blank" rel="noopener">${icon("web")} Website</a>`;
  const q = encodeURIComponent([s.n, s.addr || ""].join(" ").trim());
  return `<a class="btn w" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">${icon("search")} Website suchen</a>`;
}
// Google-Satellitenbild (nur online)
function satellite(s) {
  if (!s || s.lat == null) return "";
  const q = s.approx && s.addr ? s.addr : s.lat.toFixed(6) + "," + s.lon.toFixed(6), z = s.approx ? 15 : 17;
  const g = `https://www.google.com/maps/@?api=1&map_action=map&center=${s.lat.toFixed(6)},${s.lon.toFixed(6)}&zoom=${s.approx ? 15 : 18}&basemap=satellite`;
  const frame = navigator.onLine ? `<div class="aerbox"><iframe title="Google Maps Satellit" src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&t=k&z=${z}&output=embed" style="position:absolute;inset:0;width:100%;height:100%;border:0" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div><p class="small note" style="margin:6px 0 0">Mit zwei Fingern zoomen und verschieben.${s.approx ? " Position nur ungefähr." : ""}</p>` : `<p class="note" style="margin:0">Das Satellitenbild braucht Internet.</p>`;
  return `<div class="aer">${frame}<div class="btns"><a class="btn w" href="${g}" target="_blank" rel="noopener">${icon("img")} In Google Maps öffnen</a></div></div>`;
}
// Freie Fotos aus Wikimedia Commons rund um einen Ort (online; danach im Speicher)
const GENERIC = new Set(["camping", "campingplatz", "wohnmobilstellplatz", "stellplatz", "ställplats", "parkplatz", "first", "matkailukeskus", "lomakeskus", "caravan", "hamn", "gästhamn", "versorgung", "parking", "schloss", "kirche", "museum"]);
const stripTags = s => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
async function loadPhotos(p) {
  if (!p || p.t === "home" || p.t === "privat" || p.lat == null) return [];
  if (ST.photos[p.id] && ST.photosV === 2) return ST.photos[p.id];
  if (!navigator.onLine) return null;
  const r0 = p.approx ? 1500 : p.t ? 400 : 500; let L = [];
  for (const r of [r0, r0 * 5]) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${p.lat}%7C${p.lon}&ggsradius=${Math.min(r, 10000)}&ggslimit=25&ggsnamespace=6&prop=imageinfo%7Ccoordinates&iiprop=url%7Cextmetadata%7Cmime&iiurlwidth=640`;
    try {
      const j = await (await fetch(url)).json(), pg = Object.values((j.query || {}).pages || {});
      const words = String(p.n).toLowerCase().replace(/[()–,.\-]/g, " ").split(/\s+/).filter(w => w.length >= 5 && !GENERIC.has(w));
      const near = p.approx ? 0 : p.t ? 0.12 : 0.4;
      L = pg.filter(x => x.imageinfo && x.imageinfo[0].thumburl && /jpeg|png/.test(x.imageinfo[0].mime) && !/map|karte|kartta|logo|plan|wappen|coat.of.arms|diagram|sign/i.test(x.title))
        .map(x => { const ii = x.imageinfo[0], m = ii.extmetadata || {}, c = (x.coordinates || [])[0], tl = x.title.toLowerCase(); return { th: ii.thumburl, page: ii.descriptionurl, by: stripTags((m.Artist || {}).value).slice(0, 60), lic: stripTags((m.LicenseShortName || {}).value), d: c ? hav([p.lat, p.lon], [c.lat, c.lon]) : 9, tm: words.some(w => tl.includes(w)) }; })
        .filter(x => x.tm || x.d <= near).sort((a, b) => (b.tm - a.tm) || (a.d - b.d)).slice(0, 6);
    } catch (e) { return null; }
    if (L.length >= 1 || p.t) break;
  }
  if (ST.photosV !== 2) { ST.photos = {}; ST.photosV = 2; } ST.photos[p.id] = L; save(); return L;
}
function photoCard(p) { return p && p.t !== "home" && p.t !== "privat" ? `<div class="card"><h4 style="margin:0 0 8px">Fotos</h4><div class="ph" id="phBox"><p class="note" style="margin:0">Lade Fotos …</p></div><div class="btns"><a class="btn w" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.approx && p.addr ? p.addr : p.n + " " + (p.addr || ""))}" target="_blank" rel="noopener">${icon("img")} Mehr Fotos in Google Maps</a></div></div>` : ""; }
async function fillPhotos(p) {
  const box = $("#phBox"); if (!box) return;
  const L = await loadPhotos(p); if (!document.body.contains(box)) return;
  if (L == null) { box.innerHTML = `<p class="note" style="margin:0">${navigator.onLine ? "Fotos konnten gerade nicht geladen werden." : "Fotos brauchen Internet – oder vorher „Mehr → Offline-Daten laden“."}</p>`; return; }
  if (!L.length) { box.innerHTML = `<p class="note" style="margin:0">Keine freien Fotos direkt von hier gefunden – unten in Google Maps schauen.</p>`; return; }
  box.innerHTML = L.map(x => `<a class="phi" href="${esc(x.page)}" target="_blank" rel="noopener"><img src="${esc(x.th)}" alt="Foto in der Nähe von ${esc(p.n)}" loading="lazy" onerror="this.parentNode.remove()"><span>${esc([x.by, x.lic].filter(Boolean).join(" · ") || "Wikimedia Commons")}${x.d > 1.5 ? ` · ${x.d.toFixed(1)} km entfernt` : ""}</span></a>`).join("") + `<p class="small note" style="margin:6px 0 0;flex-basis:100%">Freie Fotos von Wikimedia Commons aus der Umgebung – nicht immer genau dieser Platz.</p>`;
}
// Adresse suchen (OpenStreetMap, braucht Internet) -> füllt Breite/Länge
function addrField(p, val) { return `<label class="k" for="${p}Ad" style="margin-top:8px;display:block">Adresse</label><div style="display:flex;gap:8px"><input type="text" id="${p}Ad" placeholder="Straße Nr, PLZ Ort" value="${esc(val || "")}" style="flex:1" autocomplete="street-address"><button class="btn" type="button" id="${p}AdGo" aria-label="Adresse suchen">${icon("search")}</button></div><div id="${p}AdRes" class="small"></div>`; }
async function geocode(q) {
  const tries = [
    async () => (await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=de&q=${encodeURIComponent(q)}`)).json()).map(r => ({ n: r.display_name, lat: +r.lat, lon: +r.lon })),
    async () => (await (await fetch(`https://photon.komoot.io/api/?limit=5&lang=de&q=${encodeURIComponent(q)}`)).json()).features.map(f => { const P = f.properties; return { n: [P.name, [P.street, P.housenumber].filter(Boolean).join(" "), [P.postcode, P.city].filter(Boolean).join(" "), P.country].filter(Boolean).join(", "), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }; })
  ];
  let err = 0;
  for (const t of tries) { try { const r = await t(); if (r && r.length) return r; } catch (e) { err++; } }
  return err === tries.length ? "err" : null;
}
function bindAddr(p, la, lo) {
  const go = async () => {
    const q = $("#" + p + "Ad").value.trim(), box = $("#" + p + "AdRes"); if (!q) return;
    if (!navigator.onLine) { box.innerHTML = `<p class="note">Adresssuche braucht Internet.</p>`; return; }
    box.innerHTML = `<p class="note">Suche …</p>`;
    const R = await geocode(q);
    if (R === "err") { box.innerHTML = `<p class="note">Adresssuche gerade nicht erreichbar${location.hostname.endsWith("github.io") ? "" : " (in der Vorschau hier in Claude gesperrt)"} – später nochmal oder Koordinaten eintragen.</p>`; return; }
    if (!R) { box.innerHTML = `<p class="note">Nichts gefunden – Schreibweise prüfen (z. B. „Hauptstraße 5, 23552 Lübeck“) oder Koordinaten eintragen.</p>`; return; }
    box.innerHTML = R.map((r, k) => `<button type="button" class="li" data-geo="${k}" style="padding:8px 0"><span class="ic">${icon("pin")}</span><span class="tx"><span class="st" style="color:inherit">${esc(r.n)}</span></span></button>`).join("");
    box.querySelectorAll("[data-geo]").forEach(b => b.onclick = () => { const r = R[+b.dataset.geo]; $("#" + la).value = r.lat.toFixed(5); $("#" + lo).value = r.lon.toFixed(5); box.innerHTML = `<p class="note">✓ Übernommen: ${esc(r.n)}</p>`; });
  };
  $("#" + p + "AdGo").onclick = go; $("#" + p + "Ad").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
}
// Vorschaubilder in Listen (erstes freies Foto des Ortes)
let TBUSY = 0; const TQ = []; let TOBS = null;
function placeForEl(el) { if (el.dataset.sight) return sightById(el.dataset.sight); if (el.dataset.spot) return spotById(el.dataset.spot, el.dataset.al != null && el.dataset.al !== "" ? +el.dataset.al : null); if (el.dataset.day != null) return planDay(+el.dataset.day).spot; return null; }
function setThumb(row, L) { const ic = row.querySelector(".ic"); if (!ic || !L || !L.length || ic.classList.contains("th")) return; ic.classList.add("th"); ic.innerHTML = `<img src="${esc(L[0].th)}" alt="" loading="lazy">`; const im = ic.querySelector("img"); im.onerror = () => { ic.classList.remove("th"); im.remove(); }; }
function pumpThumbs() { while (TBUSY < 2 && TQ.length) { const [row, p] = TQ.shift(); TBUSY++; loadPhotos(p).then(L => setThumb(row, L)).finally(() => { TBUSY--; pumpThumbs(); }); } }
function thumbs(root) {
  root = root || document;
  if (!TOBS && "IntersectionObserver" in window) TOBS = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; TOBS.unobserve(e.target); const p = e.target._place; if (p && navigator.onLine) { TQ.push([e.target, p]); pumpThumbs(); } }), { rootMargin: "200px" });
  root.querySelectorAll("[data-sight],[data-spot],[data-day]").forEach(el => {
    const row = el.classList.contains("li") ? el : el.closest(".li"); if (!row || row._th) return; row._th = 1;
    const p = placeForEl(el); if (!p || ["svc", "port", "home", "privat"].includes(p.t) || p.lat == null) return;
    const c = ST.photosV === 2 && ST.photos[p.id]; if (c) { setThumb(row, c); return; }
    if (TOBS) { row._place = p; TOBS.observe(row); }
  });
}
function srcLinks(src) { const l = (src || []).filter(u => /^https?:/.test(u)); return l.length ? `<p class="small note">Quellen: ${l.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace("www.", ""))}</a>`).join(" · ")}</p>` : ""; }
function spotById(id, minAl) { return (minAl != null ? pickPlaced(PLACED, id, minAl) : PLACED.find(s => s.id === id)) || SPOTS.find(s => s.id === id) || ST.own.find(s => s.id === id); }

// ===== Bottom Sheet =====
function openSheet(title, html, after) {
  $("#shT").textContent = title; $("#shB").innerHTML = html; $("#sheet").scrollTop = 0;
  $("#sheet").classList.add("on"); $("#scrim").classList.add("on"); if (after) after(); shWas = shVals(); shAsked = false; thumbs($("#shB"));
}
function closeSheet() { $("#sheet").classList.remove("on"); $("#scrim").classList.remove("on"); }
// Mit X oder Tipp daneben geschlossen: geänderte Eingaben werden gespeichert statt verworfen.
// Sind sie so nicht gültig, bleibt das Blatt mit Hinweis offen; ein zweites X verwirft.
let shWas = "", shAsked = false;
const shVals = () => [...$("#shB").querySelectorAll("input,textarea,select")].map(x => x.type === "checkbox" ? x.checked : x.value).join("\u0001");
function dismissSheet() {
  const b = $("#tSave") || $("#fSave") || $("#cSave");
  if (!b || shAsked || shVals() === shWas) { closeSheet(); return; }
  if (b.disabled) return;
  shAsked = true; b.click();
}
$("#shX").onclick = dismissSheet; $("#scrim").onclick = dismissSheet;
addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

document.addEventListener("click", e => {
  const m = e.target.closest("[data-more]"); if (m) { const p = m.previousElementSibling; p.classList.toggle("open"); m.textContent = p.classList.contains("open") ? "weniger" : "… mehr"; return; }
  const sp = e.target.closest("[data-spot]"); if (sp) { spotSheet(sp.dataset.spot, sp.dataset.ctx, sp.dataset.al != null ? +sp.dataset.al : null); return; }
  const di = e.target.closest("[data-dish]"); if (di) { dishSheet(di.dataset.dish); return; }
  const ml = e.target.closest("[data-meal]"); if (ml) { mealSheet(+ml.dataset.meal); return; }
  const dy = e.target.closest("[data-day]"); if (dy) { daySheet(+dy.dataset.day); return; }
  const si = e.target.closest("[data-sight]"); if (si) { sightSheet(si.dataset.sight); return; }
});

// ===== Etappen (aktueller Stand) =====
const act = i => ST.active[DAYS[i].d];
function planDay(i) {
  const D = DAYS[i], u = D.ferry || D.seaMid ? null : ST.active[D.d], au = AUTO[D.d], a = u || au, id = a ? a.id : D.to;
  const pv = i === 0 ? null : planDay(i - 1);
  const prevAl = i === 0 ? 0 : (pv.spot ? pv.spot.al : 0);
  let s = !id ? null : a && a.al != null ? PLACED.filter(x => x.id === id).sort((x, y) => Math.abs(x.al - a.al) - Math.abs(y.al - a.al))[0] || null : pickPlaced(PLACED, id, prevAl); if (!s && a && a.spot) s = a.spot; if (!s && id) s = spotById(id);
  if (!s) return { D, spot: pv ? pv.spot : null, km: 0, changed: false, auto: false, missing: true };
  const base = BASE_DAYS.find(x => x.d === D.d && x.to === s.id);
  const al = s.al != null ? s.al : ROUTE_C.stopAlong[D.to];
  return { D, spot: s, km: i === 0 && base && base.km != null ? base.km : Math.abs(al - prevAl) + (s.off || 0), changed: !!u, auto: !u && !!au };
}
const guideFor = i => { const D = DAYS[i], P = planDay(i), k = BASE_DAYS.findIndex(B => B.d === D.d && B.to === D.to && D.to); if (k >= 0 && GUIDE[k]) return GUIDE[k]; const j = BASE_DAYS.findIndex(B => P.spot && B.to === P.spot.id); return j >= 0 && GUIDE[j] ? GUIDE[j] : { sec: [] }; };
// Standort gilt nur für den Tag, an dem er bestimmt wurde
const posNow = i => { const p = ST.pos, t = p && new Date(p.ts); return p && p.d === DAYS[i].d && t.toDateString() === new Date().toDateString() ? p : null; };
const legFrom = i => i > 0 && planDay(i - 1).spot ? planDay(i - 1).spot.al : 0;
let DAY_SEEN = null;
function freshDay() { const t = todayIso(); if (DAY_SEEN !== t) { DAY_SEEN = t; if (dayIndex(t) >= 0) ST.dayOv = null; } }
function curDayIdx() {
  if (ST.dayOv != null) { const k = dayIndex(ST.dayOv); if (k >= 0) return k; }
  const t = todayIso(); const i = dayIndex(t);
  if (i >= 0) return i;
  return t < DAYS[0].d ? 0 : DAYS.length - 1;
}
const shortName = i => { const P = planDay(i); return (P.changed || P.auto || !DAYS[i].to) && P.spot ? (SHORT[P.spot.id] || (P.spot.t === "privat" && P.spot.n.length < 16 ? P.spot.n : shortOf(P.spot.n))) : (SHORT[DAYS[i].to] || DAYS[i].to); };
const lastI = () => DAYS.length - 1;
// Uhrzeiten zum Tag: Ankunft aus Abfahrt und Fahrzeit (mit 10 % Pausen) oder späteste Abfahrt
const hhmm = m => { m = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
function dayTimes(i) {
  const D = DAYS[i], P = planDay(i), need = P.km / ST.settings.speed * 66, a = toMin(D.dep), b = toMin(D.arr);
  if (D.ferry || (D.sea && D.lim == null) || !P.km) return "";
  if (a != null) return `ab ${D.dep}, Ankunft ca. ${hhmm(a + need)}${a + need >= 1440 ? " nachts" : ""}${b != null ? ` (gewünscht bis ${D.arr})` : ""}`;
  return b != null ? `losfahren bis ca. ${hhmm(b - need)}, um ${D.arr} da` : "";
}
const shortOf = n => { const m = /[,(]\s*([A-ZÄÖÜÅ][\wäöüåÄÖÜÅ-]+)/.exec(n); const w = String(n).replace(/^(Wohnmobilstellplatz|Stellplatz|Ställplats|Parkplatz|Camping|Campingplatz|First Camp|Matkailukeskus|Lomakeskus|Kein recherchierter Platz)\s*/i, "").split(/[ ,–(-]/)[0]; return (m && m[1]) || w || n; };
const nm = id => { const s = spotById(id); return s ? s.n : id; };

// ===== Fixpunkte =====
function fixList() {
  const L = [], t = T(), F = TRIP.ferry;
  DAYS.forEach((D, i) => {
    if (D.ferry) L.push({ key: "ferry", type: "ferry", i, id: D.to, title: F.name, sub: `${fmtDate(D.d)} · Abfahrt ${F.time} · Check-in ${F.checkin.split(" ")[0]}`, locked: true });
    else if (D.sea && !D.seaMid) { const go = (D.lim != null && D.lim > 0) || ST.fixpts.some(f => f.d === D.d) || !!ST.active[D.d]; L.push({ key: "arr", type: go ? "info" : "arr", i, id: D.to, title: `Ankunft der Fähre: ${F.arrPort}`, sub: `${fmtDate(D.d)} · ca. ${F.arrTime} Uhr · ${go ? "danach weiter nach " + shortName(i) : "danach " + nm(D.to)}`, locked: true }); }
  });
  ST.fixpts.forEach(f => { const i = dayIndex(f.d); if (i < 0) return; L.push({ key: f.id, type: "own", kind: f.kind || "res", i, id: f.spot, title: f.name, sub: `${fmtDate(f.d)}${f.time ? " · " + f.time + " Uhr" : ""} · ${nm(f.spot)}` }); });
  DAYS.forEach((D, i) => {
    if (D.ferry || D.sea || i === lastI() || L.some(x => x.i === i)) return;
    const P = planDay(i); const id = P.spot ? P.spot.id : D.to;
    if (ST.fixed.includes(id)) L.push({ key: "fx_" + i, type: "res", i, id, title: (P.spot && P.spot.booked ? "Reservierung " : "Fest: ") + (P.spot ? P.spot.n : nm(id)), sub: `${fmtDate(D.d)} · Übernachtung` });
  });
  if (t.endFixed !== false) L.push({ key: "end", type: "end", i: lastI(), id: "home", title: `Ankunft ${t.endName}`, sub: `spätestens ${fmtDate(DAYS[lastI()].d)}` });
  return L.sort((a, b) => a.i - b.i);
}
const anchorsNow = () => fixList().filter(f => f.type !== "info").map(f => ({ i: f.i, id: f.id }));
const isFixDay = i => fixList().some(f => f.i === i && f.type !== "info");

// ===== Muss-Stopps / Abstecher =====
function allSights() { return [...SIGHTS, ...ST.ownSights.map(s => Object.assign({ own: true, cat: "Eigener Stopp" }, s))]; }
function sightById(id) { return allSights().find(a => a.id === id); }
function sightDay(a) {
  const pts = projectAll(ROUTE_C, a.lat, a.lon, 400); let best = null;
  if (a.dayHint != null && a.dayHint < DAYS.length) { const i = a.dayHint, P = planDay(i), e = P.spot ? P.spot.al : 0, s0 = i > 0 && planDay(i - 1).spot ? planDay(i - 1).spot.al : 0; const p = pts.filter(x => x.al >= s0 - 5 && x.al <= e + 5).sort((x, y) => x.off - y.off)[0] || pts[0]; return { i, al: p.al, off: p.off }; }
  for (const p of pts) for (let i = 0; i < DAYS.length; i++) { const P = planDay(i), al = P.spot ? P.spot.al : ROUTE_C.stopAlong[DAYS[i].to]; if (al >= p.al - 1) { if (!best || p.off < best.off) best = { i, al: p.al, off: p.off }; break; } }
  return best || { i: 0, al: 0, off: 0 };
}
rebuild();
function sightSub(a) { const d = sightDay(a); return [`Tag ${d.i + 1} · ${dShort(DAYS[d.i].d)}`, a.det > 2 ? `+${Math.round(a.det)} km Umweg` : "am Weg", `ca. ${a.hrs} h`, a.cat].filter(Boolean).join(" · "); }

// ===== Kopf + Etappenleiste =====
// Kleine Flaggen als SVG (Emoji-Flaggen fehlen unter Windows). Kreuz: [Grund, Kreuz, inneres Kreuz], Streifen: h/v + Farben
const FLAG = { DK: ["x", "#c8102e", "#fff"], SE: ["x", "#006aa7", "#fecc02"], FI: ["x", "#fff", "#003580"], NO: ["x", "#ba0c2f", "#fff", "#00205b"], IS: ["x", "#02529c", "#fff", "#dc1e35"], DE: ["h", "#111", "#d00", "#ffce00"], AT: ["h", "#c8102e", "#fff", "#c8102e"], NL: ["h", "#ae1c28", "#fff", "#21468b"], LU: ["h", "#ed2939", "#fff", "#00a1de"], HU: ["h", "#ce2939", "#fff", "#477050"], EE: ["h", "#0072ce", "#111", "#fff"], LT: ["h", "#fdb913", "#006a44", "#c1272d"], LV: ["h", "#9e3039", "#fff", "#9e3039"], PL: ["h", "#fff", "#dc143c"], ES: ["h", "#aa151b", "#f1bf00", "#aa151b"], FR: ["v", "#002395", "#fff", "#ed2939"], IT: ["v", "#009246", "#fff", "#ce2b37"], BE: ["v", "#111", "#fae042", "#ed2939"], IE: ["v", "#169b62", "#fff", "#ff883e"] };
const CNAME = { DK: "Dänemark", SE: "Schweden", FI: "Finnland", NO: "Norwegen", IS: "Island", DE: "Deutschland", AT: "Österreich", NL: "Niederlande", LU: "Luxemburg", HU: "Ungarn", EE: "Estland", LT: "Litauen", LV: "Lettland", PL: "Polen", ES: "Spanien", FR: "Frankreich", IT: "Italien", BE: "Belgien", IE: "Irland" };
function flag(c) {
  const F = FLAG[c]; if (!F) return ""; const [k, ...C] = F, n = C.length;
  const g = k === "x" ? `<rect width="16" height="11" fill="${C[0]}"/><path d="M5.5 0v11M0 5.5h16" stroke="${C[1]}" stroke-width="${C[2] ? 3.4 : 2.6}"/>${C[2] ? `<path d="M5.5 0v11M0 5.5h16" stroke="${C[2]}" stroke-width="1.6"/>` : ""}` : C.map((f, i) => k === "h" ? `<rect y="${11 * i / n}" width="16" height="${11 / n + .1}" fill="${f}"/>` : `<rect x="${16 * i / n}" width="${16 / n + .1}" height="11" fill="${f}"/>`).join("");
  return `<svg class="fl" viewBox="0 0 16 11" role="img" aria-label="${CNAME[c]}">${g}</svg>`;
}
// Land eines Punkts: eigene Angabe des Platzes, sonst die des nächsten bekannten Platzes
const CPTS = SPOTS.filter(s => s.c && s.lat).map(s => ({ lat: s.lat, lon: s.lon, c: s.c }));
const landAt = (la, lo) => { let b = null, m = 250; CPTS.forEach(p => { const d = hav([la, lo], [p.lat, p.lon]); if (d < m) { m = d; b = p.c; } }); return b; };
const landOf = s => s ? (s.t !== "home" && s.c) || landAt(s.lat, s.lon) : null;
function renderHead() {
  const i = curDayIdx(), D = DAYS[i], t = todayIso();
  const before = t < DAYS[0].d ? Math.round((new Date(DAYS[0].d) - new Date(t)) / 864e5) : 0;
  $("#hTitle").textContent = `Tag ${i + 1} · ${fmtDate(D.d)}`;
  $("#hSub").textContent = before > 0 ? `Abfahrt in ${before} Tag${before > 1 ? "en" : ""} · ${SHORT.muc} → ${SHORT.home}` : `${i > 0 ? shortName(i - 1) : SHORT.muc} → ${shortName(i)}${DAYS[i].sea && DAYS[i].lim == null ? "" : " · " + Math.round(planDay(i).km) + " km"}`;
  $("#net").textContent = navigator.onLine ? "online" : "offline"; $("#net").classList.toggle("off", !navigator.onLine);
  const fx = new Set(fixList().filter(f => f.type !== "info").map(f => f.i));
  const pre = t < DAYS[0].d;
  let h = `<button class="stop done" data-goday="-1" role="listitem" aria-label="Start ${esc(SHORT.muc)} – Start und Zeit einstellen"><span class="dot"></span><b>${flag(landAt(+T().startLat, +T().startLon))}${esc(SHORT.muc)}</b><span>Start</span></button>`;
  DAYS.forEach((d, k) => {
    const cls = k < i ? "done" : k === i ? "cur" : "";
    const ic = d.ferry || (d.sea && d.lim == null) ? icon("ferry") : k === lastI() ? icon("home") : fx.has(k) ? icon("lock") : "";
    const pk = planDay(k).km, kmTxt = d.sea && d.lim == null ? "Fähre" : Math.round(pk) + " km";
    h += `<button class="stop ${cls}${ic ? " sym" : ""}" data-goday="${k}" role="listitem" aria-label="Tag ${k + 1} ${esc(shortName(k))}, ${kmTxt}${fx.has(k) ? ", Fixpunkt" : ""}"><span class="seg">${kmTxt}</span><span class="dot">${ic}</span><b>${d.seaMid ? "" : flag(landOf(planDay(k).spot))}${esc(shortName(k))}</b><span>${dShort(d.d)}</span></button>`;
  });
  const st = $("#stops"); st.innerHTML = h;
  st.querySelectorAll("[data-goday]").forEach(b => b.onclick = () => { const k = +b.dataset.goday; if (k < 0) { tripSheet(); return; } if (ST.view === "map") { mapSel(k); return; } ST.dayOv = k === dayIndex(todayIso()) ? null : DAYS[k].d; save(); render("today"); });
  const cur = st.querySelector(".stop.cur"); if (pre && ST.dayOv == null) st.scrollLeft = 0; else if (cur) st.scrollLeft = cur.offsetLeft - st.clientWidth / 2 + cur.clientWidth / 2;
}

// ===== Tabs =====
const TABS = [["today", "Heute", "sun"], ["route", "Route", "route"], ["map", "Karte", "map"], ["sos", "Umplanen", "sos"], ["spots", "Plätze", "pin"], ["more", "Mehr", "more"]];
$("#tabs").innerHTML = TABS.map(([v, t, ic]) => `<button data-v="${v}"${v === "sos" ? ' class="sos"' : ""}>${icon(ic)}<span>${t}</span></button>`).join("");
$$("#tabs button").forEach(b => b.onclick = () => { if (b.dataset.v === "today") ST.dayOv = null; render(b.dataset.v); }); // „Heute“ führt immer zum aktuellen Tag, vor der Reise zur Abfahrt

// ===== Heute =====
function legSvc(fromAl, toAl) { const seen = new Set(); return PLACED.filter(x => x.svc && (x.svc.w === 1 || x.svc.g === 1 || x.svc.k === 1) && x.al >= fromAl - 2 && x.al <= toAl + 2 && x.off <= ST.settings.maxOff && !seen.has(x.id) && seen.add(x.id)).sort((p, q) => p.al - q.al); }
function sightsBetween(a0, a1) { return allSights().filter(a => { const d = sightDay(a); return d.al > a0 - 2 && d.al <= a1 + 2; }); }
function row(o) { return `<button class="li" ${o.attr || ""}><span class="ic ${o.icc || ""}">${icon(o.ic)}</span><span class="tx"><span class="tt">${o.t}</span>${o.s ? `<span class="st">${o.s}</span>` : ""}</span>${o.r ? `<span class="rt">${o.r}</span>` : ""}${o.noChev ? "" : chev}</button>`; }
function spotSub(s) { return [typeName[s.t], s.t !== "svc" && s.t !== "home" && s.t !== "privat" ? winName[s.win] : "", s.sh === true ? "Dusche" : ""].filter(Boolean).join(" · "); }
function ferryBox() { const F = TRIP.ferry; return `<div class="warn">${esc(F.name)}: Abfahrt ${esc(F.time)} Uhr, Check-in ${esc(F.checkin)}. Ankunft ${fmtDate(F.arrDate)} ca. ${esc(F.arrTime)} Uhr.${F.ref ? " Buchung: " + esc(F.ref) + "." : ""}</div>`; }

function renderToday() {
  const i = curDayIdx(), P = planDay(i), D = P.D, s = P.spot, G = guideFor(i);
  const prev = i > 0 ? planDay(i - 1).spot : null;
  const fromAl = prev ? prev.al : 0, toAl = s ? s.al : 0, F = TRIP.ferry;
  let h;
  const td = dayIndex(todayIso()), pre = td >= 0 && td !== i ? `<button class="btn" id="goNow" style="width:100%;margin-bottom:10px">Ihr schaut auf Tag ${i + 1}. Zurück zu heute</button>` : "";
  if (D.sea && D.lim == null) {
    h = `<div class="card hero"><div class="k">Auf See · ${esc(F.name)}</div><h2>Ankunft ${esc(F.arrPort)} ca. ${esc(F.arrTime)} Uhr</h2>
     <p class="note" style="margin:6px 0 0">Danach: ${esc(s ? s.n : "")}</p>${s ? chipsFor(s).replace('class="chips"', 'class="chips" style="margin-top:6px"') : ""}${navBtns(s)}
     <div class="btns"><button class="btn w" data-spot="${esc(s ? s.id : "")}" data-al="${toAl}">${icon("info")} Platz, Fotos, Satellit</button></div></div>`;
  } else {
    h = `<div class="card hero"><div class="k">${D.sea ? `Nach der Fähre · von ${esc(F.arrPort)}` : `Ziel heute · von ${esc(i > 0 ? shortName(i - 1) : SHORT.muc)}`}</div><h2>${esc(s ? s.n : D.to)}</h2>
     <div class="kpis"><div><b>${km(P.km)}</b><span>Fahrt</span></div><div><b>${hrs(P.km / ST.settings.speed)}</b><span>bei ${ST.settings.speed} km/h</span></div>${D.work ? `<div><b>${D.work} h</b><span>Arbeit</span></div>` : ""}</div>
     <div class="chips">${isFixDay(i) ? `<span class="chip c-fix">Fixpunkt</span>` : ""}${P.changed ? `<span class="chip c-teil">umgeplant</span>` : ""}${G.light ? `<span class="chip">${esc(G.light)}</span>` : ""}</div>
     ${s ? chipsFor(s).replace('class="chips"', 'class="chips" style="margin-top:6px"') : ""}
     ${dayTimes(i) ? `<p class="note" style="margin:8px 0 0">${esc(dayTimes(i))}</p>` : ""}${s && s.warn ? `<div class="warn">${esc(s.warn)}</div>` : ""}${D.ferry ? ferryBox() : D.sea ? `<div class="warn">Vorher: Ankunft der Fähre in ${esc(F.arrPort)} ca. ${esc(F.arrTime)} Uhr.</div>` : ""}
     ${navBtns(s)}
     <div class="btns"><button class="btn w" data-spot="${esc(s ? s.id : "")}" data-al="${toAl}">${icon("info")} Platz, Fotos, Satellit</button></div></div>
     <button class="btn p" id="goSos" style="width:100%;margin-bottom:4px">${icon("sos")} Ziel heute nicht erreichbar?</button>`;
  }
  h += todayMeal(i);
  h += `<div class="sec">Reiseführer${P.spot && D.to && P.spot.id !== D.to ? ` · ursprüngliche Etappe nach ${esc(SHORT[D.to] || nm(D.to))}` : ""}</div><div class="card">${G.sec.map((x, k) => `<h4 style="font-size:16px;margin:${k ? 16 : 0}px 0 4px">${esc(x.h)}</h4>${clampP(x.t)}`).join("")}${D.txt || D.note ? `<h4 style="font-size:16px;margin:16px 0 4px">Hinweise für den Tag</h4>${clampP([D.note, D.txt].filter(Boolean).join(" "))}` : ""}</div>`;
  const sg = sightsBetween(fromAl, toAl);
  if (sg.length) h += `<div class="sec">Unterwegs ansehen</div><div class="list">${sg.map(a => row({ ic: "star", icc: ST.must[a.id] ? "y" : "", t: esc(a.n), s: esc([a.det > 2 ? `+${Math.round(a.det)} km Umweg` : "am Weg", `ca. ${a.hrs} h`, ST.must[a.id] ? "Muss-Stopp" : ""].filter(Boolean).join(" · ")), attr: `data-sight="${a.id}"` })).join("")}</div>`;
  if (!D.sea || D.lim != null) {
    const sv = legSvc(fromAl, toAl);
    h += `<div class="sec">Wasser und Entsorgung auf der Etappe</div><div class="list">${sv.length ? sv.map(x => row({ ic: "drop", t: esc(x.n), s: svcShort(x), r: x.al >= toAl - 2 ? "Ziel" : x.al <= fromAl + 2 ? "Start" : "km " + Math.round(x.al - fromAl), attr: `data-spot="${esc(x.id)}" data-al="${x.al}"` })).join("") : `<div class="li"><span class="tx note">Keine bekannte Station – vorher auffüllen.</span></div>`}</div>`;
  }
  if (s && s.t !== "home" && !D.ferry) {
    const seen = new Set([s.id]);
    const alts = aheadSpots(PLACED, s.al - 60, 120, ST.settings.maxOff).filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 5);
    if (alts.length) h += `<div class="sec">Ausweichplätze rund ums Ziel</div><div class="list">${alts.map(x => row({ ic: "bed", t: esc(x.n), s: spotSub(x), r: x.al < s.al ? `−${Math.round(s.al - x.al)} km` : `+${Math.round(x.al - s.al)} km`, attr: `data-spot="${esc(x.id)}" data-al="${x.al}"` })).join("")}</div>`;
  }
  $("#v-today").innerHTML = pre + h;
  const gn = $("#goNow"); if (gn) gn.onclick = () => { ST.dayOv = null; save(); render("today"); };
  const g = $("#goSos"); if (g) g.onclick = () => render("sos");
  const gp = $("#goPack"); if (gp) gp.onclick = () => render("pack");
}

// ===== Detail-Sheets =====
// Platz als Übernachtung für einen Tag einsetzen
function useRow(s) {
  if (!s || s.t === "svc" || s.t === "port" || s.t === "home" || s.al == null) return "";
  let best = -1, bd = 1e9; const opts = [];
  DAYS.forEach((D, i) => { if (D.ferry || D.seaMid || i === lastI()) return; const P = planDay(i); if (!P.spot) return; const d = Math.abs(P.spot.al - s.al); if (d < bd) { bd = d; best = i; } opts.push(i); });
  if (best < 0) return "";
  const cur = planDay(best).spot && planDay(best).spot.id === s.id;
  return `<div class="card" style="margin:12px 0 0;background:var(--soft)"><h4 style="margin:0 0 6px">${cur ? "Ist Etappenziel" : "Als Etappenziel einplanen"}</h4><select id="useDay" aria-label="Tag">${opts.map(i => `<option value="${i}" ${i === best ? "selected" : ""}>Tag ${i + 1} · ${fmtDate(DAYS[i].d)} · statt ${esc(shortName(i))}</option>`).join("")}</select><div class="btns"><button class="btn p w" id="useBtn">${icon("bed")} Hier übernachten</button></div><p class="note" style="margin:6px 0 0">Die km des Tages und des nächsten Tages passen sich an.</p></div>`;
}
function spotSheet(id, ctx, al) {
  const s = (al != null ? PLACED.find(x => x.id === id && Math.abs(x.al - al) < 1) : null) || spotById(id); if (!s) return;
  let h = ctx === "sos" ? `<div class="btns" style="margin:0 0 12px"><button class="btn p w" id="stayHere">${icon("bed")} Hier übernachten und neu planen</button></div>` : "";
  h += `<div class="card">${chipsFor(s)}${s.note ? `<p style="margin:10px 0 0">${esc(s.note)}</p>` : ""}${s.warn ? `<div class="warn">${esc(s.warn)}</div>` : ""}
   ${s.lage ? `<h4 style="margin:14px 0 4px">Lage</h4>${clampP(s.lage, 220)}` : ""}${s.altTxt ? `<p class="note">${esc(s.altTxt)}</p>` : ""}
   ${s.svc ? `<h4 style="margin:14px 0 0">Ver- und Entsorgung</h4>${svcBlock(s)}` : ""}
   ${navBtns(s)}<div class="btns">${webBtn(s)}</div>${ctx === "sos" ? "" : useRow(s)}</div>
   ${photoCard(s)}<div class="card"><h4 style="margin:0 0 8px">Satellitenbild</h4>${satellite(s)}</div>
   <div class="card small"><div class="k">${s.approx && s.addr ? "Adresse (Koordinate ungefähr)" : "Koordinaten"}</div><div>${s.approx && s.addr ? esc(s.addr) : s.lat.toFixed(5) + ", " + s.lon.toFixed(5)}${!s.approx && s.addr ? " · " + esc(s.addr) : ""}</div>${s.al != null ? `<div class="k" style="margin-top:6px">Routen-km ${Math.round(s.al)}${s.off > 2 ? ` · ${Math.round(s.off)} km abseits der Route` : ""}</div>` : ""}${srcLinks(s.src)}
   ${s.own ? `<button class="btn" id="delOwn" style="margin-top:8px">Eigenen Platz löschen</button>` : ""}</div>`;
  openSheet(s.n, h, () => {
    fillPhotos(s);
    const ub = $("#useBtn"); if (ub) ub.onclick = () => { const i = +$("#useDay").value, D = DAYS[i]; ST.active[D.d] = { id: s.id, al: s.al != null ? Math.round(s.al) : undefined, spot: s.own || String(s.id).startsWith("osm") ? strip(s) : undefined }; if (DAYS[i + 1] && ST.active[DAYS[i + 1].d]) delete ST.active[DAYS[i + 1].d].km; save(); rebuild(); closeSheet(); render(); toast(AUTO_WARN.length ? `${fmtDate(D.d)}: ${s.n}. Achtung, es geht noch nicht auf: siehe Route.` : `${fmtDate(D.d)}: ${s.n} ist jetzt Etappenziel.`); };
    const b = $("#stayHere"); if (b) b.onclick = () => { closeSheet(); startReplan(s); };
    const d = $("#delOwn"); if (d) d.onclick = () => { ST.own = ST.own.filter(x => x.id !== s.id); Object.keys(ST.active).forEach(k => { if (ST.active[k].id === s.id) delete ST.active[k]; }); ST.fixpts = ST.fixpts.filter(f => f.spot !== s.id); save(); rebuild(); closeSheet(); render(); toast("Platz gelöscht."); };
  });
}
function sightSheet(id) {
  const a = sightById(id); if (!a) return;
  const cost = Math.round(a.hrs * ST.settings.speed + (a.det || 0));
  const h = `<div class="card"><div class="chips"><span class="chip">${esc(a.cat || "Sehenswert")}</span><span class="chip">ca. ${a.hrs} h</span><span class="chip ${a.det > 80 ? "c-teil" : ""}">${a.det > 2 ? "+" + Math.round(a.det) + " km Umweg" : "am Weg"}</span><span class="chip">${esc(sightSub(a).split(" · ")[0])}</span></div>
   ${a.info ? `<div class="warn">${esc(a.info)}</div>` : ""}
   <p style="margin:10px 0 0">${esc(a.txt || "Keine Beschreibung.")}</p>
   <label class="k" for="sNote" style="margin-top:12px;display:block">Eigene Notiz</label><textarea id="sNote" rows="3" placeholder="z. B. Öffnungszeit, Parkplatz, Tipp">${esc(ST.sightNote[a.id] || "")}</textarea>
   <label class="li" style="padding:12px 0;border:0"><span class="tx"><span class="tt">Muss-Stopp</span><span class="st">Beim Umplanen gehen ${a.hrs} h${a.det > 2 ? " und " + Math.round(a.det) + " km Umweg" : ""} (≈ ${cost} km) vom Tageslimit ab.</span></span><span class="sw"><input type="checkbox" id="mustSw" ${ST.must[a.id] ? "checked" : ""} aria-label="Muss-Stopp"><span></span></span></label>
   ${navBtns(a)}<div class="btns">${a.web ? `<a class="btn w" href="${esc(a.web)}" target="_blank" rel="noopener">${icon("web")} Website</a>` : webBtn(a)}</div>
   ${a.own ? `<div class="btns"><button class="btn w" id="sDel">Eigenen Stopp löschen</button></div>` : ""}</div>${photoCard(a)}`;
  openSheet(a.n, h, () => {
    fillPhotos(a);
    $("#mustSw").onchange = e => { ST.must[a.id] = e.target.checked; save(); render(); toast(e.target.checked ? "Als Muss-Stopp eingeplant." : "Kein Muss-Stopp mehr."); };
    $("#sNote").oninput = e => { const v = e.target.value.trim(); if (v) ST.sightNote[a.id] = v; else delete ST.sightNote[a.id]; save(); };
    const d = $("#sDel"); if (d) d.onclick = () => { ST.ownSights = ST.ownSights.filter(x => x.id !== a.id); delete ST.must[a.id]; save(); closeSheet(); render(); };
  });
}
function daySheet(i) {
  const P = planDay(i), D = P.D, s = P.spot, G = guideFor(i);
  const prev = i > 0 ? planDay(i - 1).spot : null;
  const sg = sightsBetween(prev ? prev.al : 0, s ? s.al : 0);
  const fx = fixList().find(f => f.i === i);
  let fixRow;
  if (D.ferry || (D.sea && D.lim == null)) fixRow = `<button class="li" id="fEdit" style="padding:12px 0 0;border:0"><span class="ic n">${icon("ferry")}</span><span class="tx"><span class="tt">${D.ferry ? "Fähre – immer fix" : "Fährankunft – immer fix"}</span><span class="st">${esc(fx ? fx.sub : "")}</span></span>${chev}</button>`;
  else if (i === lastI()) fixRow = `<label class="li" style="padding:14px 0 0;border:0"><span class="tx"><span class="tt">Ankunft zu Hause fest</span><span class="st">Beim Umplanen spätestens am ${fmtDate(D.d)} ankommen.</span></span><span class="sw"><input type="checkbox" id="endSw" ${T().endFixed !== false ? "checked" : ""} aria-label="Ankunft fest"><span></span></span></label>`;
  else if (fx && fx.type === "own") fixRow = `<button class="li" data-fp="${esc(fx.key)}" style="padding:12px 0 0;border:0"><span class="ic y">${icon("flag")}</span><span class="tx"><span class="tt">${esc(fx.title)}</span><span class="st">${esc(fx.sub)}</span></span>${chev}</button>`;
  else fixRow = `<label class="li" style="padding:14px 0 0;border:0"><span class="tx"><span class="tt">Fixpunkt</span><span class="st">Am ${fmtDate(D.d)} auf jeden Fall in „${esc(s ? s.n : "")}“ übernachten${s && s.booked ? " (reserviert)" : ""}.</span></span><span class="sw"><input type="checkbox" id="fixSw" ${s && ST.fixed.includes(s.id) ? "checked" : ""} aria-label="Fixpunkt"><span></span></span></label>`;
  let h = `<div class="card">${D.sea && D.lim == null ? "" : `<div class="kpis"><div><b>${km(P.km)}</b><span>Fahrt</span></div><div><b>${hrs(P.km / ST.settings.speed)}</b><span>Fahrzeit</span></div>${D.work ? `<div><b>${D.work} h</b><span>Arbeit</span></div>` : ""}</div>`}${s ? `<p style="margin:8px 0 4px"><b>${esc(s.n)}</b></p>` + chipsFor(s) : ""}
  ${fixRow}${navBtns(s)}<div class="btns"><button class="btn w" data-spot="${esc(s ? s.id : "")}" data-al="${s ? s.al : ""}">${icon("info")} Platz, Fotos, Satellit</button></div>
  <button class="li" id="dCfg" style="padding:12px 0 0;border:0"><span class="ic">${icon("gear")}</span><span class="tx"><span class="tt">Einstellungen für diesen Tag</span><span class="st">${esc(dayCfgText(i))}</span></span>${chev}</button></div>`;
  if (!D.ferry && !D.seaMid && i !== lastI()) h += `<div class="sec">Anderen Übernachtungsplatz wählen</div><div class="list" id="swapList">${swapRows(i, s)}</div>`;
  if (sg.length) h += `<div class="sec">Unterwegs und Abstecher</div><div class="list">${sg.map(a => `<label class="li"><span class="ic ${ST.must[a.id] ? "y" : ""}">${icon("star")}</span><span class="tx"><span class="tt">${esc(a.n)}</span><span class="st">${esc([a.det > 2 ? `+${Math.round(a.det)} km` : "am Weg", `ca. ${a.hrs} h`].join(" · "))} · Muss-Stopp</span></span><span class="sw"><input type="checkbox" data-mustsw="${a.id}" ${ST.must[a.id] ? "checked" : ""} aria-label="Muss-Stopp ${esc(a.n)}"><span></span></span></label>`).join("")}</div>`;
  h += `<div class="sec">Reiseführer${P.spot && D.to && P.spot.id !== D.to ? ` · ursprüngliche Etappe nach ${esc(SHORT[D.to] || nm(D.to))}` : ""}</div><div class="card">${G.sec.map((x, k) => `<h4 style="font-size:16px;margin:${k ? 16 : 0}px 0 4px">${esc(x.h)}</h4>${clampP(x.t)}`).join("")}${D.txt || D.note ? `<h4 style="font-size:16px;margin:16px 0 4px">Hinweise für den Tag</h4>${clampP([D.note, D.txt].filter(Boolean).join(" "))}` : ""}</div>`;
  openSheet(`Tag ${i + 1} · ${fmtDate(D.d)} · ${shortName(i)}`, h, () => {
    const f = $("#fixSw"); if (f) f.onchange = () => { ST.fixed = ST.fixed.filter(x => x !== s.id); if (f.checked) ST.fixed.push(s.id); save(); render(); toast(f.checked ? "Als Fixpunkt gesetzt." : "Fixpunkt gelöst."); };
    const e = $("#endSw"); if (e) e.onchange = () => { ST.trip.endFixed = e.checked; save(); render(); };
    const fe = $("#fEdit"); if (fe) fe.onclick = ferrySheet;
    $("#dCfg").onclick = () => dayCfgSheet(i);
    const fp = $("[data-fp]"); if (fp) fp.onclick = () => fixptSheet(fp.dataset.fp);
    $$("[data-mustsw]").forEach(c => c.onchange = () => { ST.must[c.dataset.mustsw] = c.checked; save(); render(); });
    $$("[data-pick]").forEach(b => b.onclick = ev => {
      ev.stopPropagation();
      const id = b.dataset.pick; const sp = PLACED.find(x => x.id === id && Math.abs(x.al - +b.dataset.al) < 1) || PLACED.find(x => x.id === id);
      if (id === D.to) delete ST.active[D.d]; else ST.active[D.d] = { id, al: sp ? Math.round(sp.al) : undefined, spot: sp && (sp.own || String(sp.id).startsWith("osm")) ? strip(sp) : undefined };
      if (DAYS[i + 1] && ST.active[DAYS[i + 1].d]) delete ST.active[DAYS[i + 1].d].km;
      rebuild();
      save(); closeSheet(); render(); toast(`Tag ${i + 1}: ${sp ? sp.n : id}`);
    });
  });
}
function dayCfgText(i) { const D = DAYS[i], S = ST.settings; return [`Limit ${dayBudget(i, S)} km${D.lim != null && !D.limAuto ? " (eigenes)" : ""}`, D.dep ? "ab " + D.dep : "", D.arr ? "bis " + D.arr : "", D.work ? D.work + " h Arbeit" : ""].filter(Boolean).join(" · "); }
function swapRows(i, cur) {
  const base = cur ? cur.al : ROUTE_C.stopAlong[DAYS[i].to];
  const lo = legFrom(i), find = rad => PLACED.filter(x => x.t !== "port" && x.t !== "svc" && x.t !== "home" && x.win !== "nein" && x.al > lo + 1 && Math.abs(x.al - base) <= rad && x.off <= ST.settings.maxOff && (!cur || x.id !== cur.id)).sort((p, q) => Math.abs(p.al - base) - Math.abs(q.al - base)).filter((x, k, A) => A.findIndex(y => y.id === x.id) === k).slice(0, 8);
  let L = []; for (const rad of [40, 100, 200, 400]) { L = find(rad); if (L.length >= 3) break; }
  if (!L.length) return `<div class="li note">Auf dieser Etappe ist kein anderer Platz bekannt. Unter „Plätze“ könnt ihr einen eigenen eintragen.</div>`;
  return L.map(x => `<div class="li"><span class="ic">${icon("bed")}</span><button class="tx" style="text-align:left" data-spot="${esc(x.id)}" data-al="${x.al}"><span class="tt">${esc(x.n)}${x.id === DAYS[i].to ? " (vorgeschlagen)" : ""}</span><span class="st">${spotSub(x)} · ${x.al < base ? Math.round(base - x.al) + " km früher" : Math.round(x.al - base) + " km weiter"}</span></button><button class="btn p" style="min-height:40px;padding:6px 12px" data-pick="${esc(x.id)}" data-al="${x.al}">Wählen</button></div>`).join("");
}
function strip(s) { const o = Object.assign({}, s); delete o.alts; return o; }

// ===== Route =====
function phaseOf(i) {
  const fi = DAYS.findIndex(d => d.ferry); if (i > fi) return "Rückreise";
  const s = planDay(i).spot, c = s && s.c;
  return DEMO ? ({ DE: "Deutschland", DK: "Dänemark", NO: "Norwegen" })[c] || "Unterwegs" : c === "SE" ? "Schweden" : c === "FI" ? "Finnland" : "Deutschland und Dänemark";
}
function renderRoute() {
  const t = T(), tot = DAYS.reduce((x, _, i) => x + (DAYS[i].sea ? 0 : planDay(i).km), 0);
  let h = `<div class="card hero"><div class="k">Reise</div><h2>${esc(t.startName)} → ${esc(t.endName)}</h2>
   <div class="kpis"><div><b>${DAYS.length}</b><span>Tage</span></div><div><b>${km(tot)}</b><span>Straße</span></div><div><b>${dShort(DAYS[0].d)}–${dShort(DAYS[lastI()].d)}</b><span>Zeitraum</span></div></div>
   <div class="btns"><button class="btn w" id="tripEdit">${icon("edit")} Start, Ziel und Limits</button></div></div>`;
  // Fixpunkte
  const ico = { ferry: "ferry", arr: "ferry", info: "ferry", res: "lock", own: "flag", end: "home" };
  if (AUTO_WARN.length) h += `<div class="card" style="border:2px solid #ff7a3d"><h4 style="margin:0 0 6px">So geht es noch nicht auf</h4>${AUTO_WARN.map(w => `<p class="note" style="margin:4px 0">${esc(w)}</p>`).join("")}<p style="margin:8px 0 0">Lösung: Tag antippen → „Einstellungen für diesen Tag“ und dort mehr km erlauben, früher losfahren oder am Vortag (z. B. abends nach der Fähre) weiterfahren.</p></div>`;
  h += `<div class="sec">Fixpunkte</div><div class="list">${fixList().map(f => row({ ic: ico[f.type], icc: f.type === "ferry" || f.type === "arr" || f.type === "info" ? "n" : "y", t: esc(f.title), s: esc(f.sub), attr: `data-fx="${esc(f.key)}" data-fxi="${f.i}" data-fxt="${f.type}"` })).join("")}
   ${row({ ic: "plus", t: "Fixpunkt hinzufügen", s: "Reservierung, Termin oder weitere Fähre", attr: 'id="fpAdd"' })}</div>
   <p class="note" style="margin:-4px 4px 0">Fixpunkte hält die App beim Umplanen immer ein. Einzelne Übernachtungen macht ihr im jeweiligen Tag fest.</p>`;
  // Muss-Stopps
  const must = allSights().filter(a => ST.must[a.id]).map(a => Object.assign({ d: sightDay(a) }, a)).sort((p, q) => p.d.al - q.d.al);
  h += `<div class="sec">Muss-Stopps</div><div class="list">${must.map(a => row({ ic: "star", icc: "y", t: esc(a.n), s: esc(sightSub(a)), attr: `data-sight="${a.id}"` })).join("") || `<div class="li"><span class="tx note">Noch keine Muss-Stopps.</span></div>`}
   ${row({ ic: "search", icc: "n", t: "Abstecher und Erlebnisse", s: `${allSights().length} Ideen entlang der Route, mit Umweg-km`, attr: 'id="detDir"' })}
   ${row({ ic: "plus", t: "Eigenen Muss-Stopp anlegen", s: "Mit Beschreibung, Zeit und Umweg", attr: 'id="osAdd"' })}</div>`;
  // Etappen
  let ph = "";
  h += `<div class="sec">Etappen</div>`;
  let gap = 0, open = false;
  DAYS.forEach((D, i) => {
    const P = planDay(i), s = P.spot, p = phaseOf(i); const sh = s && s.sh === true; gap = sh ? 0 : gap + 1;
    if (p !== ph) { if (open) h += `</div>`; h += `<div class="phase">${esc(p)}</div><div class="list">`; ph = p; open = true; }
    const bud = dayBudget(i, ST.settings), over = !D.seaMid && P.km > bud + 5 && !(D.sea && D.lim == null);
    const flags = [D.sea && D.lim == null ? "auf See" : km(P.km), over ? `über Limit (${bud} km)` : "", dayTimes(i), D.work ? D.work + " h Arbeit" : "", sh ? "Dusche" : gap >= 2 && !D.sea ? `${gap} Tage ohne Dusche` : "", P.changed ? (!D.sea && D.to && P.spot && P.spot.id !== D.to ? `geändert, statt ${esc(SHORT[D.to] || nm(D.to))}` : "geändert") : P.auto ? "neu verteilt" : "", ST.dayCfg[D.d] ? "eigene Einstellung" : ""].filter(Boolean).join(" · ");
    h += row({ ic: D.ferry || (D.sea && D.lim == null) ? "ferry" : i === lastI() ? "home" : "bed", icc: isFixDay(i) ? "y" : "", t: `${esc(fmtDate(D.d))} · ${esc(shortName(i))}`, s: `${esc(s ? s.n : "")}<br>${esc(flags)}`, attr: `data-day="${i}"` });
  });
  if (open) h += `</div>`;
  h += `<button class="btn" id="resetAct" style="width:100%;margin-top:8px">Geänderte Übernachtungen zurücksetzen</button>`;
  $("#v-route").innerHTML = h;
  $("#tripEdit").onclick = tripSheet;
  $("#fpAdd").onclick = () => fixptSheet(null);
  $("#detDir").onclick = detourSheet;
  $("#osAdd").onclick = () => ownSightSheet();
  $$("[data-fx]").forEach(b => b.onclick = () => { const ty = b.dataset.fxt; if (ty === "ferry" || ty === "arr" || ty === "info") ferrySheet(); else if (ty === "own") fixptSheet(b.dataset.fx); else daySheet(+b.dataset.fxi); });
  $("#resetAct").onclick = e => { const b = e.currentTarget; if (b.dataset.sure) { ST.active = {}; save(); rebuild(); render(); toast("Alle Übernachtungen wieder wie vorgeschlagen."); } else { b.dataset.sure = 1; b.textContent = "Wirklich alle zurücksetzen?"; } };
}

// Reise bearbeiten: Start, Ziel, Daten, Limits
function tripSheet() {
  const t = T(), S = ST.settings;
  openSheet("Reise bearbeiten", `<div class="card"><h4 style="margin:0 0 6px">Start</h4>
   <div class="grid2"><div><label class="k" for="tsD">Datum</label><input type="date" id="tsD" value="${esc(t.startDate)}"></div><div><label class="k" for="tsT">Abfahrt ab (optional)</label><input type="time" id="tsT" value="${esc(t.startTime || "")}"></div></div>
   <label class="k" for="tsN" style="margin-top:8px;display:block">Name</label><input type="text" id="tsN" value="${esc(t.startName)}">
   ${addrField("ts", t.startAddr)}
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="tsLa">Breite</label><input type="text" id="tsLa" inputmode="decimal" value="${t.startLat}"></div><div><label class="k" for="tsLo">Länge</label><input type="text" id="tsLo" inputmode="decimal" value="${t.startLon}"></div></div>
   <div class="btns"><button class="btn w" data-gps="ts">${icon("gps")} Aktueller Standort</button></div></div>
   <div class="card"><h4 style="margin:0 0 6px">Ziel</h4>
   <div class="grid2"><div><label class="k" for="teD">Ankunft am</label><input type="date" id="teD" value="${esc(t.endDate)}"></div><div><label class="k" for="teT">spätestens um (optional)</label><input type="time" id="teT" value="${esc(t.endTime || "")}"></div></div>
   <label class="k" for="teN" style="margin-top:8px;display:block">Name</label><input type="text" id="teN" value="${esc(t.endName)}">
   ${addrField("te", t.endAddr)}
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="teLa">Breite</label><input type="text" id="teLa" inputmode="decimal" value="${t.endLat}"></div><div><label class="k" for="teLo">Länge</label><input type="text" id="teLo" inputmode="decimal" value="${t.endLon}"></div></div>
   <div class="btns"><button class="btn w" data-gps="te">${icon("gps")} Aktueller Standort</button></div>
   <label class="li" style="padding:12px 0 0;border:0"><span class="tx"><span class="tt">Ankunft fest</span><span class="st">Beim Umplanen muss das Ziel am Ankunftstag erreicht werden.</span></span><span class="sw"><input type="checkbox" id="teF" ${t.endFixed !== false ? "checked" : ""}><span></span></span></label>
   <p class="note">Koordinaten z. B. in Google Maps lange auf den Ort drücken und kopieren („48.137, 11.575“ geht auch in ein Feld). Ändert ihr Daten, verteilt die App die betroffenen Tage neu.</p></div>
   <div class="card"><h4 style="margin:0 0 6px">Standard-Tageslimits</h4><div class="grid2"><div><label class="k" for="sF">Freier Tag (km)</label><input type="number" id="sF" value="${S.freeKm}"></div><div><label class="k" for="sW">Arbeitstag (km)</label><input type="number" id="sW" value="${S.workKm}"></div><div><label class="k" for="sS">Schnitt (km/h)</label><input type="number" id="sS" value="${S.speed}"></div><div><label class="k" for="sO">Max. Abstand Platz (km)</label><input type="number" id="sO" value="${S.maxOff}"></div></div><p class="note">Für einzelne Tage: Tag antippen → „Einstellungen für diesen Tag“.</p></div>
   <div class="btns"><button class="btn p w" id="tSave">Speichern</button></div>`, () => {
    $$("[data-gps]").forEach(b => b.onclick = () => { const p = b.dataset.gps; navigator.geolocation ? navigator.geolocation.getCurrentPosition(g => { $("#" + p + "La").value = g.coords.latitude.toFixed(5); $("#" + p + "Lo").value = g.coords.longitude.toFixed(5); }, () => toast("Kein GPS verfügbar."), { enableHighAccuracy: true, timeout: 20000 }) : toast("Kein GPS verfügbar."); });
    bindAddr("ts", "tsLa", "tsLo"); bindAddr("te", "teLa", "teLo");
    ["ts", "te"].forEach(p => $("#" + p + "La").onchange = e => { const m = e.target.value.split(/[,;]\s*|\s+/).map(num).filter(isFinite); if (m.length === 2) { $("#" + p + "La").value = m[0]; $("#" + p + "Lo").value = m[1]; } });
    $("#tSave").onclick = async () => {
      // Adresse geändert, aber keinen Treffer angetippt: Koordinaten selbst nachschlagen
      const b = $("#tSave"), o = T(); let miss = false;
      for (const [p, ad, la, lo] of [["ts", o.startAddr, o.startLat, o.startLon], ["te", o.endAddr, o.endLat, o.endLon]]) {
        const q = $("#" + p + "Ad").value.trim(); if (!q || q === (ad || "") || num($("#" + p + "La").value) !== +la || num($("#" + p + "Lo").value) !== +lo) continue;
        b.disabled = true; b.textContent = "Suche Adresse …"; const R = navigator.onLine ? await geocode(q) : null; if (!$("#tSave")) return;
        if (Array.isArray(R)) { $("#" + p + "La").value = R[0].lat.toFixed(5); $("#" + p + "Lo").value = R[0].lon.toFixed(5); } else miss = true;
      }
      b.disabled = false; b.textContent = "Speichern";
      const v = { startName: $("#tsN").value.trim() || "Start", startLat: num($("#tsLa").value), startLon: num($("#tsLo").value), startDate: $("#tsD").value, startTime: $("#tsT").value, endName: $("#teN").value.trim() || "Ziel", endLat: num($("#teLa").value), endLon: num($("#teLo").value), endDate: $("#teD").value, endTime: $("#teT").value, endFixed: $("#teF").checked, startAddr: $("#tsAd").value.trim(), endAddr: $("#teAd").value.trim() };
      if (![v.startLat, v.startLon, v.endLat, v.endLon].every(isFinite)) { toast("Koordinaten prüfen."); return; }
      if (!v.startDate || !v.endDate || v.endDate < v.startDate) { toast("Daten prüfen: Ankunft muss nach dem Start liegen."); return; }
      const F = TRIP.ferry; if (F.date < v.startDate || F.date >= v.endDate) { toast(`Die Fähre (${fmtDate(F.date)}) liegt nicht zwischen Start und Ankunft.`); return; }
      const old = T();
      if (old.startLat !== v.startLat || old.startLon !== v.startLon) delete ST.geo[FIRST_LEG];
      if (old.endLat !== v.endLat || old.endLon !== v.endLon) delete ST.geo["home"];
      ST.trip = v;
      ST.settings = { freeKm: +$("#sF").value || 650, workKm: +$("#sW").value || 400, ferryKm: S.ferryKm, speed: +$("#sS").value || 75, maxOff: +$("#sO").value || 20 };
      save(); rebuild(); closeSheet(); render("route"); toast(miss ? "Gespeichert, aber die Adresse wurde nicht gefunden. Die Karte nutzt noch den alten Ort." : AUTO_WARN.length ? "Gespeichert – bitte Hinweise unter Route prüfen." : "Reise gespeichert.");
    };
  });
}
// Fähre (Art „Fähre“ mit allen Parametern)
function ferrySheet() {
  const F = TRIP.ferry;
  openSheet("Fähre", `<div class="card"><label class="k" for="fNm">Bezeichnung</label><input type="text" id="fNm" value="${esc(F.name)}">
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="fDP">Abfahrtshafen</label><input type="text" id="fDP" value="${esc(F.depPort || "")}"></div><div><label class="k" for="fAP">Ankunftshafen</label><input type="text" id="fAP" value="${esc(F.arrPort)}"></div></div>
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="fD">Abfahrt Datum</label><input type="date" id="fD" value="${esc(F.date)}"></div><div><label class="k" for="fT">Abfahrt Uhrzeit</label><input type="time" id="fT" value="${esc(F.time)}"></div></div>
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="fAD">Ankunft Datum</label><input type="date" id="fAD" value="${esc(F.arrDate)}"></div><div><label class="k" for="fAT">Ankunft Uhrzeit</label><input type="time" id="fAT" value="${esc(F.arrTime)}"></div></div>
   <label class="k" for="fC" style="margin-top:8px;display:block">Check-in</label><input type="text" id="fC" value="${esc(F.checkin)}">
   <label class="k" for="fR" style="margin-top:8px;display:block">Buchungsnummer (bleibt nur auf diesem Handy)</label><input type="text" id="fR" value="${esc(F.ref || "")}">
   <label class="k" for="fN" style="margin-top:8px;display:block">Notiz</label><textarea id="fN" rows="3">${esc(F.note || "")}</textarea>
   <p class="note">Verschiebt ihr das Datum, plant die App die Tage davor und danach neu. Die Häfen selbst bleiben dieselben – eine Fähre über andere Häfen ändert die Strecke; das baue ich euch im Chat ein.</p>
   <div class="btns"><button class="btn p w" id="fSave">Speichern</button></div></div>${srcLinks(TRIP.ferry.web ? [TRIP.ferry.web] : [])}`, () => {
    $("#fSave").onclick = () => {
      const v = { name: $("#fNm").value.trim() || F.name, depPort: $("#fDP").value.trim(), arrPort: $("#fAP").value.trim(), date: $("#fD").value, time: $("#fT").value, arrDate: $("#fAD").value, arrTime: $("#fAT").value, checkin: $("#fC").value.trim(), ref: $("#fR").value.trim(), note: $("#fN").value.trim() };
      const t = T();
      if (!v.date || !v.arrDate || v.arrDate < v.date) { toast("Daten prüfen: Ankunft nach Abfahrt."); return; }
      if (v.date < t.startDate || v.arrDate >= t.endDate) { toast("Die Fähre muss zwischen Start und Ankunft zu Hause liegen."); return; }
      const o = TRIP.ferry; // was für den alten Ankunftstag gewählt war, wandert mit
      if (o.arrDate !== v.arrDate) for (const M of [ST.active, ST.dayCfg]) { const x = M[o.arrDate]; delete M[o.arrDate]; delete M[v.arrDate]; if (x) M[v.arrDate] = x; }
      delete ST.active[v.date];
      ST.ferry = v; save(); rebuild(); closeSheet(); render("route"); toast(AUTO_WARN.length ? "Gespeichert – Hinweise unter Route prüfen." : "Fähre gespeichert.");
    };
  });
}
// Eigener Fixpunkt: Art Reservierung, Termin oder Fähre
const KINDS = { res: "Reservierung", privat: "Private Übernachtung", termin: "Termin", ferry: "Fähre" };
function fixptSheet(key) {
  const f = key ? ST.fixpts.find(x => x.id === key) : null;
  const i0 = f ? Math.max(0, dayIndex(f.d)) : Math.min(Math.max(curDayIdx(), 0), lastI() - 1);
  const opts = DAYS.map((D, i) => D.ferry || D.seaMid || i === lastI() ? "" : `<option value="${i}" ${i === i0 ? "selected" : ""}>Tag ${i + 1} · ${fmtDate(D.d)} · ${D.sea ? "nach der Fähre" : esc(shortName(i))}</option>`).join("");
  const k0 = f ? f.kind || "res" : "res";
  openSheet(f ? "Fixpunkt bearbeiten" : "Fixpunkt hinzufügen", `<div class="card">
   <label class="k" for="xK">Art</label><select id="xK">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}" ${k === k0 ? "selected" : ""}>${t}</option>`).join("")}</select>
   <label class="k" for="xN" style="margin-top:8px;display:block">Bezeichnung</label><input type="text" id="xN" placeholder="z. B. Camping X, Treffen, Fähre Vaasa–Umeå" value="${esc(f ? f.name : "")}">
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="xD" id="xDl">Datum</label><select id="xD">${opts}</select></div><div><label class="k" for="xT" id="xTl">Uhrzeit</label><input type="time" id="xT" value="${esc(f ? f.time || "" : "")}"></div></div>
   <label class="k" for="xS" style="margin-top:8px;display:block" id="xSl">Ort</label><select id="xS"></select>
   <div id="xOwn" style="display:none">${addrField("x")}<div class="grid2" style="margin-top:8px"><div><label class="k" for="xLa">Breite</label><input type="text" id="xLa" inputmode="decimal"></div><div><label class="k" for="xLo">Länge</label><input type="text" id="xLo" inputmode="decimal"></div></div></div>
   <div id="xFerry" style="display:none"><div class="grid2" style="margin-top:8px"><div><label class="k" for="xAP">Ankunftshafen</label><input type="text" id="xAP" value="${esc(f ? f.arrPort || "" : "")}"></div><div><label class="k" for="xAT">Ankunft Uhrzeit</label><input type="time" id="xAT" value="${esc(f ? f.arrTime || "" : "")}"></div></div>
   <label class="k" for="xR" style="margin-top:8px;display:block">Buchungsnummer</label><input type="text" id="xR" value="${esc(f ? f.ref || "" : "")}"></div>
   <label class="k" for="xNo" style="margin-top:8px;display:block">Notiz</label><textarea id="xNo" rows="2">${esc(f ? f.note || "" : "")}</textarea>
   <p class="note" id="xHint"></p>
   <div class="btns"><button class="btn p w" id="xSave">Speichern</button>${f ? `<button class="btn w" id="xDel">Löschen</button>` : ""}</div></div>`, () => {
    const kind = () => {
      const k = $("#xK").value;
      $("#xFerry").style.display = k === "ferry" ? "block" : "none";
      $("#xTl").textContent = k === "ferry" ? "Check-in bis" : k === "res" ? "Ankunft spätestens" : "Uhrzeit";
      $("#xSl").textContent = k === "ferry" ? "Abfahrtshafen" : "Ort";
      $("#xHint").textContent = k === "privat" ? "Ihr übernachtet an diesem Tag an dieser Adresse, z. B. bei Freunden. Nach der Fähre: unter dem Tag „Einstellungen“ ggf. ein Fahrlimit setzen." : k === "ferry" ? "Ihr müsst an diesem Tag bis zur Uhrzeit am Abfahrtshafen sein; die App plant die Tage davor passend. Fähren, die die Strecke verändern, baue ich im Chat in die Route ein." : k === "res" ? "An diesem Tag übernachtet ihr dort. Mit Uhrzeit begrenzt die App die Fahrzeit bis dahin." : "Ihr müsst an diesem Tag dort sein und übernachtet dort; mit Uhrzeit wird die Fahrzeit begrenzt.";
    };
    const fill = () => {
      const i = +$("#xD").value, P = planDay(i), base = P.spot ? P.spot.al : 0, seen = new Set();
      const L = PLACED.filter(x => x.t !== "svc" && x.t !== "home" && Math.abs(x.al - base) <= 250).sort((a, b) => Math.abs(a.al - base) - Math.abs(b.al - base)).filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 25);
      $("#xS").innerHTML = L.map(x => `<option value="${esc(x.id)}" ${f && f.spot === x.id ? "selected" : ""}>${esc(x.n)}${Math.abs(x.al - base) > 2 ? ` (${x.al < base ? "−" : "+"}${Math.round(Math.abs(x.al - base))} km)` : ""}</option>`).join("") + `<option value="__own">Eigener Ort (Adresse oder Koordinaten) …</option>`;
      if ($("#xK").value === "privat" && !f) $("#xS").value = "__own";
      $("#xOwn").style.display = $("#xS").value === "__own" ? "block" : "none";
    };
    bindAddr("x", "xLa", "xLo");
    kind(); fill(); $("#xK").onchange = () => { kind(); fill(); }; $("#xD").onchange = fill; $("#xS").onchange = () => { $("#xOwn").style.display = $("#xS").value === "__own" ? "block" : "none"; };
    $("#xSave").onclick = () => {
      const name = $("#xN").value.trim(), i = +$("#xD").value; let sp = $("#xS").value;
      if (!name) { toast("Bitte benennen."); return; }
      if (sp === "__own") { const la = num($("#xLa").value), lo = num($("#xLo").value); if (!isFinite(la) || !isFinite(lo)) { toast("Adresse suchen und Treffer antippen – oder Koordinaten eintragen."); return; } const ad = $("#xAd").value.trim(), pv = $("#xK").value === "privat"; sp = "own" + Date.now(); ST.own.push({ id: sp, n: name, lat: la, lon: lo, addr: ad || undefined, navAddr: !!ad, t: $("#xK").value === "ferry" ? "port" : pv ? "privat" : "frei", win: pv ? "ja" : "unklar", sh: pv ? true : null, el: null, c: "" }); }
      const d = DAYS[i].d, v = { id: f ? f.id : "fp" + Date.now(), kind: $("#xK").value, name, d, spot: sp, time: $("#xT").value.trim(), note: $("#xNo").value.trim(), arrPort: $("#xAP").value.trim(), arrTime: $("#xAT").value.trim(), ref: $("#xR").value.trim() };
      if (f && f.d !== d && ST.active[f.d] && ST.active[f.d].id === f.spot) delete ST.active[f.d];
      ST.fixpts = ST.fixpts.filter(x => x.id !== v.id && x.d !== d).concat(v);
      ST.active[d] = { id: sp }; if (DAYS[i + 1] && ST.active[DAYS[i + 1].d]) delete ST.active[DAYS[i + 1].d].km;
      save(); rebuild(); closeSheet(); render(); toast("Fixpunkt gespeichert.");
    };
    const dl = $("#xDel"); if (dl) dl.onclick = () => { ST.fixpts = ST.fixpts.filter(x => x.id !== f.id); if (ST.active[f.d] && ST.active[f.d].id === f.spot) delete ST.active[f.d]; save(); rebuild(); closeSheet(); render(); };
  });
}
// Einstellungen für einen Tag: Limit, Arbeit, Abfahrt, Ankunft
function dayCfgSheet(i) {
  const D = DAYS[i], c = ST.dayCfg[D.d] || {}, S = ST.settings;
  const std = D.ferry || D.sea ? S.ferryKm : (c.work != null ? c.work : D.work) > 0 ? S.workKm : S.freeKm;
  const lim = c.lim != null ? c.lim : std;
  openSheet(`Einstellungen · ${fmtDate(D.d)}`, `<div class="card">
   ${D.sea ? `<div class="warn">Ankunft der Fähre ca. ${esc(TRIP.ferry.arrTime)} Uhr. Wollt ihr danach noch ein Stück fahren, hier ein Limit und „spätestens anhalten um“ setzen.</div>` : ""}
   <label class="li" style="padding:6px 0;border:0"><span class="tx"><span class="tt">Eigenes Fahrlimit</span><span class="st">Sonst gilt der Standard (${std} km).</span></span><span class="sw"><input type="checkbox" id="cOn" ${c.lim != null ? "checked" : ""}><span></span></span></label>
   <div id="cLimBox"><div style="display:flex;align-items:center;gap:12px"><input type="range" id="cLim" min="0" max="1200" step="10" value="${lim}" style="flex:1" aria-label="Fahrlimit"><b id="cLimV" style="min-width:70px;text-align:right">${lim} km</b></div></div>
   <div class="grid2" style="margin-top:10px"><div><label class="k" for="cDep">Losfahren ab</label><input type="time" id="cDep" value="${esc(c.dep || (D.sea ? TRIP.ferry.arrTime : ""))}"></div><div><label class="k" for="cArr">Spätestens anhalten um</label><input type="time" id="cArr" value="${esc(c.arr || "")}"></div></div>
   <label class="k" for="cWork" style="margin-top:8px;display:block">Arbeitsstunden an dem Tag</label><input type="number" id="cWork" min="0" max="12" step="0.5" value="${c.work != null ? c.work : D.work || 0}">
   <p class="note" id="cInfo"></p>
   <label class="k" for="cNote" style="margin-top:4px;display:block">Notiz für den Tag</label><textarea id="cNote" rows="2">${esc(c.note || "")}</textarea>
   <div class="btns"><button class="btn p w" id="cSave">Speichern und neu verteilen</button><button class="btn w" id="cReset">Standard</button></div></div>`, () => {
    const upd = () => {
      $("#cLimBox").style.display = $("#cOn").checked ? "block" : "none"; $("#cLimV").textContent = $("#cLim").value + " km";
      const w = dayWindowKm({ dep: $("#cDep").value, arr: $("#cArr").value }, S);
      $("#cInfo").textContent = w != null ? `Zeitfenster reicht für ca. ${w} km (bei ${S.speed} km/h, 10 % Pausen). Es gilt der kleinere Wert.` : "Mit beiden Uhrzeiten begrenzt die App zusätzlich die Fahrzeit.";
    };
    ["cOn", "cLim", "cDep", "cArr"].forEach(x => $("#" + x).oninput = upd); $("#cOn").onchange = upd; upd();
    $("#cSave").onclick = () => {
      const v = {}; if ($("#cOn").checked) v.lim = +$("#cLim").value; if ($("#cDep").value) v.dep = $("#cDep").value; if ($("#cArr").value) v.arr = $("#cArr").value;
      const wk = num($("#cWork").value); if (isFinite(wk) && wk !== (BASE_DAYS.find(B => B.d === D.d) || {}).work) v.work = wk; const n = $("#cNote").value.trim(); if (n) v.note = n;
      if (Object.keys(v).length) ST.dayCfg[D.d] = v; else delete ST.dayCfg[D.d];
      save(); rebuild(); closeSheet(); render(); toast(AUTO_WARN.length ? "Gespeichert – es geht noch nicht ganz auf, siehe Route." : "Gespeichert, Etappen neu verteilt.");
    };
    $("#cReset").onclick = () => { delete ST.dayCfg[D.d]; save(); rebuild(); closeSheet(); render(); toast("Standard für diesen Tag."); };
  });
}
// Abstecher-Verzeichnis
function detourSheet() {
  const F = [["all", "Alle"], ["way", "Am Weg"], ["small", "bis 80 km Umweg"], ["big", "Großer Umweg"], ["must", "Muss-Stopps"]];
  const draw = () => {
    let L = allSights().map(a => Object.assign({ d: sightDay(a) }, a));
    const f = ST.detF;
    if (f === "way") L = L.filter(a => a.det <= 10); if (f === "small") L = L.filter(a => a.det > 10 && a.det <= 80); if (f === "big") L = L.filter(a => a.det > 80); if (f === "must") L = L.filter(a => ST.must[a.id]);
    L.sort((p, q) => p.d.al - q.d.al);
    let h = `<div class="fchips">${F.map(([k, t]) => `<button data-df="${k}" class="${f === k ? "on" : ""}">${t}</button>`).join("")}</div>`, cur = -1;
    L.forEach(a => { if (a.d.i !== cur) { if (cur >= 0) h += `</div>`; cur = a.d.i; h += `<div class="phase">Tag ${cur + 1} · ${fmtDate(DAYS[cur].d)} · ${esc(shortName(cur))}</div><div class="list">`; } h += row({ ic: "star", icc: ST.must[a.id] ? "y" : "", t: esc(a.n), s: esc([a.det > 2 ? `+${Math.round(a.det)} km Umweg` : "am Weg", `ca. ${a.hrs} h`, a.cat].join(" · ")), attr: `data-sight="${a.id}"` }); });
    if (cur >= 0) h += `</div>`; else h += `<p class="note">Nichts in dieser Auswahl.</p>`;
    h += `<p class="note">Umweg = zusätzliche km hin und zurück. Als Muss-Stopp eingeplant, rechnet die App Zeit und Umweg beim Umplanen mit ein.</p>`;
    return h;
  };
  openSheet("Abstecher und Erlebnisse", draw(), function bind() { $$("[data-df]").forEach(b => b.onclick = () => { ST.detF = b.dataset.df; save(); $("#shB").innerHTML = draw(); bind(); thumbs($("#shB")); }); });
}
// Eigener Muss-Stopp
function ownSightSheet() {
  const i0 = curDayIdx();
  openSheet("Eigener Muss-Stopp", `<div class="card"><label class="k" for="oaN">Name</label><input type="text" id="oaN">
   <label class="k" for="oaT" style="margin-top:8px;display:block">Beschreibung</label><textarea id="oaT" rows="4" placeholder="Was ist das, warum hin, Öffnungszeiten …"></textarea>
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="oaH">Zeit vor Ort (h)</label><input type="text" id="oaH" inputmode="decimal" value="1"></div><div><label class="k" for="oaD">Umweg hin+zurück (km)</label><input type="text" id="oaD" inputmode="decimal" value="0"></div></div>
   <label class="k" for="oaP" style="margin-top:8px;display:block">Wo?</label><select id="oaP"><option value="c">Adresse oder Koordinaten</option>${DAYS.map((D, i) => `<option value="${i}" ${i === i0 ? "selected" : ""}>Am Etappenziel Tag ${i + 1} · ${esc(shortName(i))}</option>`).join("")}</select>
   <div id="oaC" style="display:none">${addrField("oa")}<div class="grid2" style="margin-top:8px"><div><label class="k" for="oaLa">Breite</label><input type="text" id="oaLa" inputmode="decimal"></div><div><label class="k" for="oaLo">Länge</label><input type="text" id="oaLo" inputmode="decimal"></div></div><div class="btns"><button class="btn w" id="oaG">${icon("gps")} Aktueller Standort</button></div></div>
   <div class="btns"><button class="btn p w" id="oaS">Speichern und als Muss-Stopp einplanen</button></div></div>`, () => {
    bindAddr("oa", "oaLa", "oaLo");
    const sw = () => $("#oaC").style.display = $("#oaP").value === "c" ? "block" : "none"; $("#oaP").onchange = sw; sw();
    $("#oaG").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { $("#oaLa").value = p.coords.latitude.toFixed(5); $("#oaLo").value = p.coords.longitude.toFixed(5); }, () => toast("Kein GPS verfügbar."), { enableHighAccuracy: true, timeout: 20000 }) : toast("Kein GPS verfügbar.");
    $("#oaS").onclick = () => {
      const n = $("#oaN").value.trim(); if (!n) { toast("Name angeben."); return; }
      let la, lo; if ($("#oaP").value === "c") { la = num($("#oaLa").value); lo = num($("#oaLo").value); } else { const s = planDay(+$("#oaP").value).spot; la = s.lat; lo = s.lon; }
      if (!isFinite(la) || !isFinite(lo)) { toast("Ort angeben."); return; }
      const id = "os" + Date.now();
      ST.ownSights.push({ id, n, txt: $("#oaT").value.trim(), hrs: Math.max(0, num($("#oaH").value) || 0), det: Math.max(0, num($("#oaD").value) || 0), lat: la, lon: lo });
      ST.must[id] = true; save(); closeSheet(); render(); toast("Muss-Stopp angelegt.");
    };
  });
}

// ===== Umplanen =====
let SOS = { variants: null };
function nearestLabel(al) {
  let best = null, bd = 1e9;
  ROUTE.forEach(p => { const name = p[2] ? (SHORT[p[2]] || spotName(p[2])) : p[3]; if (!name || name === "Ostsee") return; projectAll(ROUTE_C, p[0], p[1], 5).forEach(q => { const d = Math.abs(q.al - al); if (d < bd) { bd = d; best = name; } }); });
  return best ? (bd < 8 ? "bei " + best : "ca. " + Math.round(bd) + " km von " + best) : "";
}
// Übernachtungsmöglichkeiten ab einer Stelle: im Umkreis, dahinter, zurück – nie eine leere Liste
function sosLists(from, i) {
  const f = ST.sosFilter, ok = s => f === "win" ? s.win === "ja" : f === "sh" ? s.sh === true : f === "svc" ? !!(s.svc && (s.svc.g === 1 || s.svc.k === 1)) : true;
  const uniq = L => { const seen = new Set(); return L.filter(s => !seen.has(s.id) && seen.add(s.id)); };
  const ahead = uniq(aheadSpots(PLACED, from, 600, Math.max(40, ST.settings.maxOff)).filter(s => ok(s) && s.t !== "home"));
  const osm = s => String(s.id).startsWith("osm"), all = ahead.filter(s => s.dist <= ST.sosKm), rank = s => ({ ja: 0, teil: 1, unklar: 2 }[s.win] || 0) + (osm(s) ? 1.5 : 0);
  const near = all.length > 15 ? all.slice().sort((x, y) => rank(x) - rank(y) || x.dist - y.dist).slice(0, 15).sort((x, y) => x.dist - y.dist) : all, hidden = all.length - near.length, more = ahead.filter(s => s.dist > ST.sosKm).slice(0, near.length >= 3 ? 2 : 5 - near.length);
  const has = new Set([...near, ...more].map(s => s.id)), lo = DAYS.findIndex(d => d.ferry), sea = lo >= 0 && i > lo ? legFrom(lo + 1) - 1 : -1; // nicht zurück über die Fähre
  const back = uniq(PLACED.filter(s => !has.has(s.id) && ok(s) && !["port", "svc", "home"].includes(s.t) && s.win !== "nein" && s.off <= Math.max(40, ST.settings.maxOff) && s.al < from - 3 && s.al >= Math.max(from - 100, sea)).map(s => Object.assign({}, s, { dist: from - s.al + s.off * 1.3 })).sort((x, y) => x.dist - y.dist)).slice(0, 3);
  return { near, more, back, hidden };
}
function renderSos() {
  const i = curDayIdx(), D = DAYS[i], pos = posNow(i), P = planDay(i), from = pos ? pos.al : legFrom(i), last = i === lastI();
  const start = i > 0 ? shortName(i - 1) : SHORT.muc;
  let h = `<label class="k" for="sosDay" style="display:block;margin:4px 4px 6px">Welcher Tag klappt nicht?</label><select id="sosDay">${DAYS.map((x, k) => x.seaMid ? "" : `<option value="${k}" ${k === i ? "selected" : ""}>Tag ${k + 1} · ${fmtDate(x.d)} · ${esc(k > 0 ? shortName(k - 1) : SHORT.muc)} → ${esc(shortName(k))}${k === dayIndex(todayIso()) ? " (heute)" : ""}</option>`).join("")}</select>`;
  if (D.ferry || (D.sea && D.lim == null)) {
    h += `<div class="card" style="margin-top:12px"><h4 style="margin:0 0 6px">${D.ferry ? "Fähre verpasst oder verschoben?" : "Nach der Fähre weiterfahren?"}</h4><p class="note" style="margin:0">${D.ferry ? "Tragt die neue Abfahrt und Ankunft ein. Die App plant die Tage davor und danach neu." : "Wählt am Fährtag einen Platz weiter südlich. Hier seht ihr, was nach der Ankunft in Reichweite liegt."}</p><div class="btns"><button class="btn p w" id="sosFerry">${icon("ferry")} Fähre ändern</button></div></div>`;
  }
  if (!D.ferry) {
    h += `<div class="sec">Wo seid ihr gerade?</div><div class="list">
   ${row({ ic: "gps", icc: "n", t: pos ? esc(nearestLabel(pos.al)) || `km ${Math.round(pos.al)}` : `Noch am Start der Etappe (${esc(start)})`, s: pos ? `${pos.src === "gps" ? "per GPS" : "von Hand gesetzt"} · ${new Date(pos.ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr · noch ${Math.max(0, Math.round((P.spot ? P.spot.al : 0) - pos.al))} km bis ${esc(shortName(i))}` : "Antippen, um den Standort per GPS zu holen", attr: 'id="gps"', r: "GPS", noChev: true })}
   ${row({ ic: "route", t: "Position von Hand einstellen", s: "Schieberegler auf der Etappe", attr: 'id="manPos"' })}</div>`;
    const L = sosLists(from, i), item = s => row({ ic: "bed", t: esc(s.n), s: spotSub(s), r: `<b>${Math.round(s.dist)}</b> km`, attr: `data-spot="${esc(s.id)}" data-al="${s.al}" data-ctx="sos"` });
    h += `<div class="sec">Übernachten in den nächsten …</div><div class="seg" id="sosKm">${[50, 100, 150].map(k => `<button data-k="${k}" class="${ST.sosKm === k ? "on" : ""}">${k} km</button>`).join("")}</div>
   <div class="fchips" id="sosF">${[["all", "Alle offenen"], ["win", "Winter bestätigt"], ["sh", "Mit Dusche"], ["svc", "Mit Entsorgung"]].map(([k, t]) => `<button data-f="${k}" class="${ST.sosFilter === k ? "on" : ""}">${t}</button>`).join("")}</div>`;
    h += L.near.length ? `<div class="list">${L.near.map(item).join("")}</div>${L.hidden ? `<p class="note" style="margin:0 4px 10px">Die 15 besten von ${L.near.length + L.hidden}. Alle anderen stehen unter „Plätze“.</p>` : ""}` : `<p class="note" style="margin:0 4px 10px">In den nächsten ${ST.sosKm} km ist kein ${ST.sosFilter === "all" ? "" : "passender "}Platz bekannt.${L.more.length || L.back.length ? " Das sind die nächsten Möglichkeiten:" : last ? " Bis nach Hause ist es nicht mehr weit." : ""}</p>`;
    if (L.more.length) h += `<div class="sec">Weiter vorne</div><div class="list">${L.more.map(item).join("")}</div>`;
    if (L.back.length) h += `<div class="sec">Ein Stück zurück</div><div class="list">${L.back.map(item).join("")}</div>`;
    h += `<div class="sec">Nichts dabei?</div><div class="list">${row({ ic: "pin", icc: "y", t: "Dort bleiben, wo wir gerade sind", s: pos ? "Park- oder Rastplatz vor Ort, ab morgen neu verteilen" : `In ${esc(start)} bleiben und ab morgen neu verteilen`, attr: 'id="sosHere"' })}${ST.osm.length ? "" : row({ ic: "dl", t: "Mehr Plätze laden", s: "Aus OpenStreetMap, am besten im WLAN", attr: 'id="sosDl"' })}</div>
   <p class="note" style="margin:0 4px">Platz antippen, dann „Hier übernachten und neu planen“. Ihr seht erst einen Vorschlag für die Tage danach und bestätigt ihn. Fixpunkte und Muss-Stopps bleiben.</p>`;
  }
  $("#v-sos").innerHTML = h;
  const on = (q, f) => { const b = $(q); if (b) b.onclick = f; };
  $("#sosDay").onchange = e => { const k = +e.target.value; ST.dayOv = k === dayIndex(todayIso()) ? null : DAYS[k].d; save(); render(); };
  on("#gps", locate); on("#manPos", manualPos); on("#sosFerry", ferrySheet); on("#sosDl", () => { render("more"); $("#mDl").click(); });
  on("#sosHere", () => {
    const at = i > 0 && !pos ? planDay(i - 1).spot : null, p = pointAt(ROUTE_C, from);
    startReplan(at && at.t !== "port" ? Object.assign({}, at, { al: from, off: 0 }) : { id: "free_" + Math.round(from), n: `Park- oder Rastplatz ${nearestLabel(from) || "vor Ort"}`, t: "frei", al: from, off: 0, lat: p[0], lon: p[1], win: "unklar", sh: null, gen: true, c: "" });
  });
  $$("#sosKm button").forEach(b => b.onclick = () => { ST.sosKm = +b.dataset.k; save(); renderSos(); });
  $$("#sosF button").forEach(b => b.onclick = () => { ST.sosFilter = b.dataset.f; save(); renderSos(); });
}
function manualPos() {
  const i = curDayIdx(), a = Math.round(legFrom(i)), P = planDay(i), z = Math.max(a + 20, Math.round(P.spot ? P.spot.al : a)), cur = posNow(i), v = Math.min(z, Math.max(a, Math.round(cur ? cur.al : a)));
  openSheet("Position auf der Etappe", `<div class="card"><div id="posRl" class="tt" style="font-weight:700;font-size:18px"></div><input type="range" id="posR" min="${a}" max="${z}" step="1" value="${v}" aria-label="Position in km" style="margin:16px 0"><div class="row" style="display:flex;gap:8px"><button class="btn" id="m10">− 10 km</button><button class="btn" id="p10">+ 10 km</button></div><div class="btns"><button class="btn p w" id="posSet">Übernehmen</button></div></div>`, () => {
    const r = $("#posR"), l = $("#posRl"); const upd = () => l.textContent = `${r.value - a} km gefahren, noch ${z - r.value} km · ${nearestLabel(+r.value)}`; r.oninput = upd; upd();
    $("#m10").onclick = () => { r.value = +r.value - 10; upd(); }; $("#p10").onclick = () => { r.value = +r.value + 10; upd(); };
    $("#posSet").onclick = () => { ST.pos = { al: +r.value, d: DAYS[i].d, ts: Date.now(), src: "manuell", off: 0 }; save(); closeSheet(); render(); };
  });
}
function locate() {
  if (!navigator.geolocation) { toast("GPS geht nur in der installierten App."); return; }
  toast("Suche Standort …");
  navigator.geolocation.getCurrentPosition(p => {
    const i = curDayIdx(), q = posNow(i), near = q ? q.al : legFrom(i);
    const L = projectAll(ROUTE_C, p.coords.latitude, p.coords.longitude, 60); const pr = L.slice().sort((a, b) => Math.abs(a.al - near) - Math.abs(b.al - near))[0];
    ST.pos = { al: pr.al, d: DAYS[i].d, off: pr.off, lat: p.coords.latitude, lon: p.coords.longitude, ts: Date.now(), src: "gps" };
    save(); render(); toast(pr.off > 40 ? `${Math.round(pr.off)} km neben der Route – Werte ungenau.` : "Standort aktualisiert.");
  }, () => toast("Kein GPS-Signal oder Zugriff nicht erlaubt. Ihr könnt die Position von Hand einstellen."), { enableHighAccuracy: true, timeout: 20000, maximumAge: 120000 });
}
function startReplan(s) {
  const i = curDayIdx();
  let lastSh = null; for (let k = i - 1; k >= 0; k--) { const p = planDay(k); if (p.spot && p.spot.sh === true) { lastSh = k; break; } }
  if (s.sh === true) lastSh = i;
  const anchors = anchorsNow(), must = allSights().filter(a => ST.must[a.id]).map(a => Object.assign({}, a, { alHint: sightDay(a).al })), start = { al: s.al, day: i, spot: s }, plan = planTargets(i + 1);
  const run = mode => replan(ROUTE_C, PLACED, start, ST.settings, anchors, must, mode, lastSh, plan), fx = fixList().find(f => f.i === i && f.type !== "info" && f.id !== s.id);
  SOS = { start: { spot: s, day: i }, anchors, plan, lost: fx, variants: [{ name: "Bisherige Plätze", r: run("catch") }, { name: "Gleichmäßig", r: run("even") }] };
  SOS.sel = SOS.variants[0].r.ok || !SOS.variants[1].r.ok ? 0 : 1;
  replanSheet();
}
// Gegenüberstellung: was war geplant, warum geht es nicht, wohin stattdessen, und ab wann passt wieder alles
function compareHtml(r, chg) {
  const i0 = SOS.start.day, s0 = SOS.start.spot, P0 = planDay(i0), D0 = DAYS[i0], n = r.days.length, now = D0.d === todayIso();
  const today0 = P0.spot && P0.spot.id !== s0.id, isChg = d => d.spot.id !== d.orig, bad = d => isChg(d) || d.over;
  let tail = n; while (tail > 0 && !bad(r.days[tail - 1])) tail--; // ab hier läuft alles wie geplant
  const back = tail < n ? r.days[tail] : null, more = r.days.filter(isChg).length;
  const seg = [today0 ? "a" : "g", ...r.days.map(d => d.over ? "r" : isChg(d) ? "a" : "g")];
  const lead = !n ? `Ihr kommt dann einen Tag später an, am ${fmtDate(addDays(D0.d, 1))} (noch ca. ${Math.round(ROUTE_C.total - s0.al)} km).`
    : `${today0 ? `${now ? "Heute" : "Am " + fmtDate(D0.d)}${more ? ` und an ${more === 1 ? "einem weiteren Tag" : more + " weiteren Tagen"}` : ""} ein Ausweichplatz` : more ? `An ${more === 1 ? "einem Tag" : more + " Tagen"} ein Ausweichplatz` : "Es bleibt alles beim Plan"}${!today0 && !more && back && !tail ? "." : back ? `, ab ${fmtDate(back.d)} passt wieder alles.` : tail && !r.days[n - 1].over ? "." : ". Ganz geht es noch nicht auf."}`;
  let h = `<div class="card cmpsum"><b>${lead}</b>${n ? `<div class="cmpbar" aria-hidden="true">${seg.map(c => `<i class="${c}"></i>`).join("")}</div><div class="cmpleg"><span>${dShort(D0.d)}</span><span><i class="a"></i>Ausweichplatz</span><span><i class="g"></i>wie geplant</span>${seg.includes("r") ? '<span><i class="r"></i>zu weit</span>' : ""}<span>${dShort(r.days[n - 1].d)}</span></div>` : ""}</div>`;
  const change = (date, was, why, s, sub, right) => `<div class="cmp a"><div class="cmpd">${esc(date)}</div><div class="was"><span class="k">Geplant</span><del>${esc(was)}</del><span class="why">${esc(why)}</span></div><div class="neu"><span class="k">Stattdessen</span><b>${flag(landOf(s))}${esc(s.n)}</b><span class="st">${esc(sub)}</span>${right ? `<span class="st">${esc(right)}</span>` : ""}</div></div>`;
  const sub = (s, d) => [typeName[s.t], winName[s.win], s.sh === true ? "Dusche" : d && d.noShower ? "wieder keine Dusche" : ""].filter(Boolean).join(" · ");
  if (today0) { const gap = Math.round(P0.spot.al - s0.al); h += change(`${now ? "Heute, " : ""}${fmtDate(D0.d)}`, P0.spot.n, gap > 3 ? `nicht erreicht, es fehlen ${gap} km` : gap < -3 ? `ihr fahrt ${-gap} km weiter als geplant` : "ihr übernachtet woanders, gleiche Strecke", s0, sub(s0)); }
  const ok = d => { const was = Math.round(planDay(d.i).km), diff = Math.abs(d.km - was) > 10; return `<div class="cmp ${d.over ? "r" : "g"}"><span class="tick">${d.over ? "!" : "✓"}</span><span class="tx"><span class="st">${esc(fmtDate(d.d))}</span><b>${flag(landOf(d.spot))}${esc(d.spot.n)}</b><span class="st">${d.over ? "wie geplant, aber zu weit für einen Tag" : diff ? `wie geplant, aber ${d.km > was ? "längere" : "kürzere"} Fahrt: ${d.km} statt ${was} km` : "wie geplant"}</span></span><span class="rt">${km(d.km)}<br>${hrs(d.hrs)}</span></div>`; };
  r.days.forEach((d, k) => {
    if (k === tail) h += `<div class="cmpok">✓ Ab ${esc(fmtDate(d.d))} passt wieder alles</div>`;
    if (!isChg(d)) { h += ok(d); return; }
    const o = planDay(d.i).spot, need = o ? Math.round(Math.abs(o.al - d.from) + (o.off || 0)) : 0, lim = Math.round(Math.max(d.budget, (SOS.plan.km[d.i] || 0) + 30));
    const why = !o ? "" : o.al < d.from - 5 ? "liegt dann schon hinter euch" : need > lim + 5 ? `nicht erreichbar: ${need} km, das sind ${need - lim} km zu viel (Limit ${lim})` : `wäre erreichbar (${need} km), so verteilen sich die Tage aber besser`;
    h += change(fmtDate(d.d), o ? o.n : "–", why, d.spot, sub(d.spot, d), `${km(d.km)} · ${hrs(d.hrs)}${d.over ? " · über dem Limit" : ""}`);
  });
  return h;
}
function replanSheet() {
  const V = SOS.variants, v = V[SOS.sel], s0 = SOS.start.spot;
  const fx = fixList().filter(f => f.i > SOS.start.day && f.type !== "info").map(f => SHORT[f.id] || nm(f.id));
  let h = `<p class="note" style="margin:0 4px 10px">Übernachtung am ${fmtDate(DAYS[SOS.start.day].d)}: <b>${esc(s0.n)}</b>. Fest bleiben: ${esc(fx.join(", ") || "–")}.</p>
  <div class="seg" id="varSeg">${V.map((x, k) => `<button data-var="${k}" class="${k === SOS.sel ? "on" : ""}">${x.name}${x.r.ok ? "" : " (!)"}</button>`).join("")}</div>
  <p class="note" style="margin:6px 4px 0">${SOS.sel === 1 ? "Verteilt die Fahrstrecke gleichmäßig auf die Tage bis zum nächsten Fixpunkt." : "Holt den Rückstand so schnell wie möglich auf und nimmt dann wieder die bisherigen Plätze."}</p>`;
  if (SOS.lost) h += `<div class="warn">${esc(SOS.lost.title)} ist an diesem Tag ein Fixpunkt und fällt damit aus. Denkt an eine mögliche Reservierung.</div>`;
  const chg = v.r.days.filter(d => d.spot.id !== d.orig).length;
  h += compareHtml(v.r, chg);
  h += `
  <div class="btns"><button class="btn p w" id="accept">${v.r.ok ? "So übernehmen" : "Trotzdem übernehmen"}</button></div>`;
  openSheet("Neu verteilt bis zum Ziel", h, () => {
    $$("[data-var]").forEach(b => b.onclick = () => { SOS.sel = +b.dataset.var; replanSheet(); });
    $("#accept").onclick = () => {
      const i = SOS.start.day, keep = x => (x.gen || x.own || String(x.id).startsWith("osm")) ? strip(x) : undefined;
      // Nur echte Änderungen festschreiben; Tage, die wie in der Vorlage bleiben, bleiben beweglich
      const set = (k, x, kmDay) => { const D = DAYS[k]; if (D.ferry) return; const B = BASE_DAYS.find(y => y.d === D.d && y.to === x.id), q = pickPlaced(PLACED, x.id, legFrom(k)); if (x.id === D.to && !D.gen && q && Math.abs(q.al - x.al) < 2 && (kmDay == null || kmDay <= Math.max(dayBudget(k, ST.settings), B && B.km ? B.km + 30 : 0) + 5)) delete ST.active[D.d]; else ST.active[D.d] = { id: x.id, al: Math.round(x.al), spot: keep(x) }; };
      const late = i === lastI();
      if (late) { ST.trip = Object.assign({}, ST.trip, { endDate: addDays(DAYS[i].d, 1) }); ST.active[DAYS[i].d] = { id: s0.id, al: Math.round(s0.al), spot: keep(s0) }; }
      else set(i, s0);
      if (SOS.lost && SOS.lost.type === "res") ST.fixed = ST.fixed.filter(x => x !== SOS.lost.id);
      if (SOS.lost && SOS.lost.type === "own") ST.fixpts = ST.fixpts.filter(f => f.id !== SOS.lost.key);
      v.r.days.forEach(d => { if (d.i !== lastI()) set(d.i, d.spot, d.km); });
      ST.pos = null;
      save(); rebuild(); closeSheet(); render("route"); toast(late ? `Übernommen: heute ${s0.n}, Ankunft jetzt am ${fmtDate(DAYS[lastI()].d)}` : `Übernommen: ${fmtDate(DAYS[i].d)} bei ${s0.n}${chg ? `, ${chg} weitere${chg === 1 ? "r Tag" : " Tage"} geändert` : ""}.`);
    };
  });
}

// ===== Plätze =====
let spotQ = "", spotF = "all";
function renderSpots() {
  const h = `<div class="search">${icon("search")}<input type="text" id="spQ" placeholder="Ort oder Name suchen" value="${esc(spotQ)}" aria-label="Plätze suchen"></div>
  <div class="fchips">${[["all", "Alle"], ["win", "Winter offen"], ["svc", "Entsorgung"], ["web", "Mit Website"], ["unk", "Unbestätigt"], ["own", "Eigene"], ["osm", "OSM"]].map(([k, t]) => `<button data-sf="${k}" class="${spotF === k ? "on" : ""}">${t}</button>`).join("")}</div>
  <div class="list">${row({ ic: "plus", icc: "y", t: "Eigenen Platz eintragen", s: "z. B. aus park4night", attr: 'id="addOwn"' })}${srvOn() ? row({ ic: "search", icc: "n", t: "Bei Google Maps suchen", s: "Bewertungen, Öffnungszeiten, Telefon", attr: 'id="gSearch"' }) : ""}</div><div class="list" id="spList"></div>`;
  $("#v-spots").innerHTML = h;
  $("#spQ").oninput = e => { spotQ = e.target.value; spotList(); };
  $$("[data-sf]").forEach(b => b.onclick = () => { spotF = b.dataset.sf; renderSpots(); });
  $("#addOwn").onclick = ownForm;
  if ($("#gSearch")) $("#gSearch").onclick = googleSheet;
  spotList();
}
function spotList() {
  const q = spotQ.toLowerCase(), seen = new Set();
  let L = PLACED.filter(s => s.t !== "port" && s.t !== "home").sort((a, b) => a.al - b.al).filter(s => !seen.has(s.id) && seen.add(s.id));
  if (spotF === "win") L = L.filter(s => s.win === "ja" && s.t !== "svc");
  if (spotF === "svc") L = L.filter(s => s.svc && (s.svc.g === 1 || s.svc.k === 1 || s.svc.w === 1));
  if (spotF === "web") L = L.filter(s => s.web);
  if (spotF === "unk") L = L.filter(s => s.win === "unklar" || s.win === "teil");
  if (spotF === "own") L = L.filter(s => s.own);
  if (spotF === "osm") L = L.filter(s => s.src && s.src[0] === "osm");
  if (q) L = L.filter(s => (s.n + " " + (s.addr || "") + " " + (s.note || "")).toLowerCase().includes(q));
  $("#spList").innerHTML = L.slice(0, 150).map(s => row({ ic: s.t === "svc" ? "drop" : "bed", t: esc(s.n), s: spotSub(s), r: `km ${Math.round(s.al)}`, attr: `data-spot="${esc(s.id)}" data-al="${s.al}"` })).join("") || `<div class="li note">Nichts gefunden.</div>`;
  thumbs($("#spList"));
}
// Google-Suche über den eigenen Server (server/functions/places). Treffer nur als Liste, nie auf der Karte und nie gespeichert (Googles Bedingungen).
function googleSheet() {
  const P = planDay(curDayIdx()), c = P.spot, near = c ? shortName(curDayIdx()) : "";
  openSheet("Bei Google Maps suchen", `<div class="search">${icon("search")}<input type="text" id="gQ" enterkeyhint="search" value="Wohnmobilstellplatz" aria-label="Suchbegriff"></div>
   ${c ? `<p class="note">Sucht rund um das Tagesziel ${esc(near)}. Für eine andere Gegend den Ort dazuschreiben, z. B. „Stellplatz Bergen“.</p>` : ""}
   <div class="btns"><button class="btn p w" id="gGo">Suchen</button></div><div id="gRes" aria-live="polite"></div>`, () => {
    let busy = false;
    const msg = t => { const R = $("#gRes"); if (R) R.innerHTML = `<p class="note">${esc(t)}</p>`; };
    const go = async () => {
      const q = $("#gQ").value.trim(); if (busy) return; if (q.length < 2) { msg("Bitte einen Suchbegriff eingeben."); return; }
      if (!navigator.onLine) { msg("Die Google-Suche braucht Internet."); return; }
      busy = true; msg("Suche …");
      try {
        const r = await fetch(SERVER.url + "/functions/v1/places", { method: "POST", cache: "no-store", headers: { apikey: SERVER.key, "Content-Type": "application/json" }, body: JSON.stringify({ token: SRV.token, q, lat: c ? c.lat : null, lon: c ? c.lon : null }) });
        if (!r.ok) { msg(r.status === 429 ? "Das Tageslimit für Google-Suchen ist erreicht. Morgen geht es weiter." : r.status === 401 ? "Dieses Handy ist nicht mehr mit der Reise verbunden." : r.status === 503 ? "Die Google-Suche ist auf dem Server noch nicht eingerichtet." : "Google antwortet gerade nicht. Bitte später noch einmal versuchen."); return; }
        const L = (await r.json()).places || []; if (!$("#gRes")) return;
        if (!L.length) { msg("Nichts gefunden."); return; }
        $("#gRes").innerHTML = `<p class="note" translate="no">Google Maps</p>` + L.map(x => googleCard(x, c)).join("");
      } catch (e) { msg("Keine Verbindung zum Server."); } finally { busy = false; }
    };
    $("#gGo").onclick = go; $("#gQ").onkeydown = e => { if (e.key === "Enter") { e.target.blur(); go(); } };
  });
}
function googleCard(x, c) {
  const web = u => /^https?:\/\//.test(u || "") ? esc(u) : "", g = x.location, d = c && g ? hav([c.lat, c.lon], [g.latitude, g.longitude]) : null, tel = x.internationalPhoneNumber || x.nationalPhoneNumber;
  const wd = (x.regularOpeningHours || {}).weekdayDescriptions || [], now = (x.currentOpeningHours || {}).openNow, shut = { CLOSED_PERMANENTLY: "Dauerhaft geschlossen", CLOSED_TEMPORARILY: "Vorübergehend geschlossen" }[x.businessStatus];
  const st = [x.rating ? `★ ${x.rating.toLocaleString("de-DE")} (${(x.userRatingCount || 0).toLocaleString("de-DE")})` : "", shut || (now === true ? "jetzt geöffnet" : now === false ? "jetzt geschlossen" : ""), d == null ? "" : `${d < 10 ? d.toFixed(1).replace(".", ",") : Math.round(d)} km Luftlinie vom Tagesziel`].filter(Boolean);
  return `<div class="card"><h4 style="margin:0 0 4px">${esc((x.displayName || {}).text || "Ohne Namen")}</h4><p class="note" style="margin:0">${esc((x.primaryTypeDisplayName || {}).text || "")}${x.primaryTypeDisplayName ? " · " : ""}${esc(x.formattedAddress || "")}</p>
   ${st.length ? `<p style="margin:8px 0 0">${st.map(esc).join(" · ")}</p>` : ""}${wd.length ? `<details style="margin-top:8px"><summary>Öffnungszeiten</summary><p class="note" style="margin:6px 0 0">${wd.map(esc).join("<br>")}</p></details>` : ""}
   <div class="btns">${web(x.googleMapsUri) ? `<a class="btn w" href="${web(x.googleMapsUri)}" target="_blank" rel="noopener">Google Maps</a>` : ""}${web(x.websiteUri) ? `<a class="btn w" href="${web(x.websiteUri)}" target="_blank" rel="noopener">Website</a>` : ""}${tel ? `<a class="btn w" href="tel:${esc(tel.replace(/[^+\d]/g, ""))}">Anrufen</a>` : ""}</div></div>`;
}
function ownForm() {
  openSheet("Eigener Platz", `<div class="card"><label class="k" for="oN">Name</label><input type="text" id="oN"><label class="k" for="oNote">Notiz</label><input type="text" id="oNote">
   ${addrField("o")}
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="oLat">Breite</label><input type="text" id="oLat" inputmode="decimal" placeholder="64.2270"></div><div><label class="k" for="oLon">Länge</label><input type="text" id="oLon" inputmode="decimal" placeholder="27.7300"></div></div>
   <div class="btns"><button class="btn w" id="oGps">${icon("gps")} Aktueller Standort</button></div>
   <label class="k" for="oWeb" style="margin-top:8px;display:block">Website (optional)</label><input type="url" id="oWeb" placeholder="https://">
   <div class="grid2" style="margin-top:8px"><div><label class="k" for="oT">Art</label><select id="oT"><option value="privat">Private Adresse</option><option value="stell" selected>Stellplatz</option><option value="camp">Campingplatz</option><option value="frei">Parkplatz</option></select></div><div><label class="k" for="oW">Winter</label><select id="oW"><option value="ja">offen</option><option value="unklar">unklar</option></select></div></div>
   <label class="li" style="padding:12px 0;border:0"><span class="tx tt">Dusche vorhanden</span><span class="sw"><input type="checkbox" id="oSh"><span></span></span></label>
   <div class="btns"><button class="btn p w" id="oSave">Speichern</button></div></div>`, () => {
    $("#oGps").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { $("#oLat").value = p.coords.latitude.toFixed(5); $("#oLon").value = p.coords.longitude.toFixed(5); }, () => toast("Kein GPS verfügbar."), { enableHighAccuracy: true, timeout: 20000 }) : toast("Kein GPS verfügbar.");
    bindAddr("o", "oLat", "oLon");
    $("#oLat").onchange = e => { const m = e.target.value.split(/[,;]\s*|\s+/).map(num).filter(isFinite); if (m.length === 2) { $("#oLat").value = m[0]; $("#oLon").value = m[1]; } };
    $("#oSave").onclick = () => {
      const n = $("#oN").value.trim(), la = num($("#oLat").value), lo = num($("#oLon").value), web = $("#oWeb").value.trim();
      if (!n || !isFinite(la) || !isFinite(lo)) { toast("Name angeben und Adresse suchen (Treffer antippen) oder Koordinaten eintragen."); return; }
      const ad = $("#oAd").value.trim();
      ST.own.push({ id: "own" + Date.now(), n, note: $("#oNote").value.trim(), lat: la, lon: lo, addr: ad || undefined, navAddr: !!ad, t: $("#oT").value, win: $("#oW").value, sh: $("#oSh").checked, el: null, c: "", web: /^https?:\/\//.test(web) ? web : undefined });
      save(); rebuild(); closeSheet(); renderSpots(); toast("Platz gespeichert.");
    };
  });
}

// ===== Mehr =====
function renderMore() {
  const S = ST.settings, geoN = Object.keys(ST.geo).length, legs = ROUTE_C.legs.filter(l => !l.sea).length;
  const PS = packStats(), FS = foodStats();
  $("#v-more").innerHTML = `<div class="sec">Vorbereitung</div><div class="list">${row({ ic: "check", icc: "y", t: "Packliste und To-dos", s: `${PS.d} von ${PS.n} erledigt${PS.b ? " · " + PS.b + " noch besorgen" : ""}`, attr: 'id="mPack"' })}${row({ ic: "pot", t: "Essensplan", s: `${FS.p} von ${FS.n} Tagen geplant · ${FS.g} Gerichte und Ideen`, attr: 'id="mFood"' })}</div><div class="sec">Planung</div><div class="list">${row({ ic: "gear", t: "Start, Ziel und Tageslimits", s: `frei ${S.freeKm} km · Arbeitstag ${S.workKm} km · ${S.speed} km/h`, attr: 'id="mSet"' })}</div>
  <div class="sec">Offline</div><div class="list">${row({ ic: "dl", icc: "n", t: "Offline-Daten laden", s: `${Math.min(geoN, legs)}/${legs} Etappen · ${ST.osm.length} OSM-Einträge`, attr: 'id="mDl"' })}${row({ ic: "info", t: "App installieren", s: "Auf den Startbildschirm, GPS und offline", attr: 'id="mInst"' })}</div>
  <div class="sec">Wissen</div><div class="list">${row({ ic: "route", icc: "n", t: "Fahren in den Ländern", s: "Maut, Brücken, Winterreifen, Licht, Promille, Tempo", attr: 'id="mCty"' })}${row({ ic: "drop", t: "Ver- und Entsorgung im Winter", s: DEMO ? "Regeln und Tipps" : "Regeln in Schweden und Finnland, Frost-Tipps", attr: 'id="mSvc"' })}</div>
  <div class="sec">Daten</div><div class="list">${DEMO ? "" : row({ ic: "lock", icc: srvOn() ? "y" : "", t: "Gemeinsame Reise", s: srvOn() ? (SRV.err ? "Problem beim Abgleich" : "Verbunden · " + srvTime(SRV.lastOk)) : "Mit zweitem Handy und Claude verbinden", attr: 'id="mSync"' })}${row({ ic: "more", t: "Sicherung und Zurücksetzen", attr: 'id="mBak"' })}</div>`;
  if (!DEMO) $("#mSync").onclick = srvSheet; $("#mSet").onclick = tripSheet; $("#mPack").onclick = () => render("pack"); $("#mFood").onclick = () => render("food");
  $("#mDl").onclick = () => openSheet("Offline-Daten", `<div class="card"><p style="margin-top:0">Einmal im WLAN vor der Abfahrt laden:</p><p><b>Straßenverlauf</b> – genauere km und GPS-Zuordnung.</p><p><b>OpenStreetMap</b> – Camping-, Stellplätze, Entsorgungsstationen und Wasserstellen ±15 km um die Route.</p><p><b>Fotos</b> – je bis zu 3 freie Bilder von Wikimedia Commons für alle Plätze und Ausflugsziele.</p><p class="note">Alle Texte, Plätze und Navi-Ziele sind ohnehin offline gespeichert. Satellitenbilder, weitere Fotos und Websites brauchen Internet.</p><div class="btns"><button class="btn n w" id="dl">${icon("dl")} Jetzt laden</button></div><div id="dlLog" class="small" style="margin-top:10px"></div></div>`, () => { $("#dl").onclick = download; });
  $("#mInst").onclick = () => openSheet("App installieren", `<div class="card"><p style="margin-top:0">1. Auf dem Handy in Chrome öffnen: <b>teracolors.github.io/etappe</b></p><p>2. Menü (⋮) → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.</p><p>3. Einmal im WLAN unter „Mehr“ die Offline-Daten laden.</p><p class="note">Neue Versionen kommen automatisch, sobald das Handy online ist. GPS und Offline-Betrieb funktionieren nur in der installierten App, nicht in der Vorschau in Claude.</p></div>`);
  $("#mCty").onclick = () => openSheet("Fahren in den Ländern", COUNTRY.map(C => `<div class="card"><h4 style="margin:0 0 8px">${esc(C.c)}</h4>${C.items.map(([h, t], k) => `<p style="margin:${k ? 10 : 0}px 0 0"><b>${esc(h)}:</b> ${esc(t)}</p>`).join("")}</div>`).join("") + `<div class="card small">${srcLinks(COUNTRY_SRC)}<p class="note" style="margin:0">Stand Dezember 2026. Preise je einfache Fahrt.</p></div>`);
  $("#mSvc").onclick = () => openSheet("Ver- und Entsorgung im Winter", `<div class="card">${SVC_RULES.map((r, k) => `<h4 style="margin:${k ? 16 : 0}px 0 4px">${esc(r.h)}</h4>${clampP(r.t, 220)}`).join("")}${srcLinks(SVC_SRC)}</div>`);
  $("#mBak").onclick = () => openSheet("Sicherung", `<div class="card"><p class="note" style="margin-top:0">Umplanungen, Fixpunkte, eigene Plätze, Muss-Stopps und Notizen als Text sichern.</p><div class="btns"><button class="btn w" id="cp">Kopieren</button><button class="btn w" id="ip">Einfügen</button></div><textarea id="ioBox" rows="4" style="margin-top:10px" aria-label="Sicherungsdaten"></textarea><div class="btns"><button class="btn w" id="rs">Alles zurücksetzen</button></div></div>`, () => {
    $("#cp").onclick = async () => { const t = JSON.stringify({ fixed: ST.fixed, must: ST.must, active: ST.active, own: ST.own, settings: ST.settings, trip: ST.trip, ferry: ST.ferry, fixpts: ST.fixpts, ownSights: ST.ownSights, sightNote: ST.sightNote, dayCfg: ST.dayCfg, pack: ST.pack }); $("#ioBox").value = t; try { await navigator.clipboard.writeText(t); toast("Kopiert."); } catch (e) { $("#ioBox").select(); toast("Text markiert – bitte kopieren."); } };
    $("#ip").onclick = () => { try { Object.assign(ST, JSON.parse($("#ioBox").value)); save(); load(); rebuild(); closeSheet(); render(); toast("Eingespielt."); } catch (e) { toast("Erst Sicherung ins Feld einfügen."); } };
    $("#rs").onclick = e => { const b = e.currentTarget; if (b.dataset.sure) { const keep = { osm: ST.osm, osmDone: ST.osmDone, geo: ST.geo, pack: ST.pack, photos: ST.photos, foodSeed: ST.foodSeed, sightNote: Object.fromEntries(Object.entries(ST.sightNote).filter(([k]) => isFoodKey(k))) }; ST = Object.assign(structuredClone(DEF), keep); save(); rebuild(); closeSheet(); render("today"); toast("Zurückgesetzt."); } else { b.dataset.sure = 1; b.textContent = "Wirklich zurücksetzen?"; } };
  });
}
// Eine Anfrage mit Zeitlimit; wirft bei Störung, damit das Laden weitergeht statt zu hängen
async function osmFetch(q) {
  let err = null;
  for (const ep of ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
    try {
      const r = await fetch(ep, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: c.signal });
      const x = await r.text(); if (!r.ok || x[0] !== "{") throw new Error("gestört");
      const j = JSON.parse(x); if (j.remark && /error|timed out/i.test(j.remark)) throw new Error("überlastet"); return j;
    } catch (e) { err = e; } finally { clearTimeout(t); }
  }
  throw err;
}
async function download() {
  const log = $("#dlLog"), btn = $("#dl"); btn.disabled = true;
  const say = t => { log.innerHTML += esc(t) + "<br>"; };
  for (const L of ROUTE_C.legs) {
    if (L.sea || ST.geo[L.to]) continue;
    try {
      const coords = L.pts.map(p => p[1].toFixed(5) + "," + p[0].toFixed(5)).join(";");
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(); const c = j.routes[0].geometry.coordinates;
      const pts = []; let last = null;
      c.forEach(([lo, la]) => { if (!last || hav(last, [la, lo]) > 0.4) { pts.push([+la.toFixed(5), +lo.toFixed(5)]); last = [la, lo]; } });
      const e = c[c.length - 1]; pts.push([+e[1].toFixed(5), +e[0].toFixed(5)]);
      ST.geo[L.to] = pts; save(); say(`Straße bis ${SHORT[L.to] || nm(L.to)}: ${Math.round(j.routes[0].distance / 1000)} km`);
    } catch (e) { say(`Straße bis ${SHORT[L.to] || nm(L.to)}: fehlgeschlagen (${e.message})`); }
    await new Promise(r => setTimeout(r, 400));
  }
  rebuild();
  const found = new Map(ST.osm.map(o => [o.id, o])); const P = ROUTE_C.pts;
  let down = 0, open = 0;
  for (const L of ROUTE_C.legs) {
    if (L.sea) continue; const leg = SHORT[L.to] || nm(L.to), done = L.from + ">" + L.to; if (ST.osmDone[done]) continue;
    if (down >= 2) { open++; continue; }
    const a0 = L.from === "muc" ? 0 : ROUTE_C.stopAlong[L.from], a1 = ROUTE_C.stopAlong[L.to];
    const samp = []; let next = a0;
    P.forEach(p => { if (p.al >= a0 && p.al <= a1 && p.al >= next) { samp.push(p.la.toFixed(4) + "," + p.lo.toFixed(4)); next = p.al + 12; } });
    if (samp.length < 2) continue;
    say(`Plätze bis ${leg} …`);
    const j = { elements: [] }; let ok = true;
    for (let k = 0; k < samp.length - 1; k += 14) { // höchstens rund 170 km je Anfrage
      const ar = `(around:15000,${samp.slice(k, k + 15).join(",")})`;
      try { j.elements.push(...(await osmFetch(`[out:json][timeout:25];(nwr["tourism"~"^(camp_site|caravan_site)$"]${ar};nwr["amenity"~"^(sanitary_dump_station|water_point)$"]${ar};);out center tags;`)).elements); } catch (e) { ok = false; break; }
      await new Promise(r => setTimeout(r, 1000));
    }
    if (ok) { ST.osmDone[done] = 1; down = 0; } else { down++; open++; say(`Plätze bis ${leg}: OpenStreetMap antwortet gerade nicht.`); if (!j.elements.length) continue; }
    let n = 0;
    j.elements.forEach(el => {
      const la = el.lat != null ? el.lat : el.center && el.center.lat, lo = el.lon != null ? el.lon : el.center && el.center.lon; if (la == null) return;
      const t = el.tags || {}, id = "osm" + el.type[0] + el.id; if (found.has(id)) return;
      const isSvc = !!t.amenity;
      const svc = isSvc ? { w: t.amenity === "water_point" || t.drinking_water === "yes" || t.water_point === "yes" ? 1 : null, g: t["sanitary_dump_station:grey_water"] === "yes" ? 1 : null, k: t.amenity === "sanitary_dump_station" ? 1 : null, n: "Aus OpenStreetMap – im Winter oft abgestellt." } : (t.sanitary_dump_station === "yes" || t.drinking_water === "yes" ? { w: t.drinking_water === "yes" ? 1 : null, g: null, k: t.sanitary_dump_station === "yes" ? 1 : null } : null);
      const notes = [t.opening_hours && "Öffnungszeiten: " + t.opening_hours, t.fee && "Gebühr: " + t.fee, t.phone && "Tel: " + t.phone, t.capacity && "Plätze: " + t.capacity, t.description].filter(Boolean).join(" · ");
      found.set(id, { id, svc, web: t.website || t["contact:website"] || undefined, n: t.name || (isSvc ? (t.amenity === "water_point" ? "Wasserstelle" : "Entsorgungsstation") : t.tourism === "camp_site" ? "Campingplatz (ohne Namen)" : "Wohnmobilplatz (ohne Namen)"), t: isSvc ? "svc" : t.tourism === "camp_site" ? "camp" : "stell", lat: +la.toFixed(5), lon: +lo.toFixed(5), win: isSvc ? "unklar" : winterFromOsm(t), sh: t.shower === "yes" ? true : t.shower === "no" ? false : null, el: t.power_supply === "yes" ? true : null, note: notes, src: ["osm", t.website || t["contact:website"] || ""].filter(Boolean) });
      n++;
    });
    say(`Plätze bis ${leg}: ${n} neue Einträge`); ST.osm = [...found.values()]; save();
    await new Promise(r => setTimeout(r, 1200));
  }
  rebuild();
  const places = [...SPOTS.filter(s => s.t !== "svc" && s.t !== "home" && s.t !== "port"), ...SIGHTS]; let pc = 0, tc = 0;
  say(`Fotos für ${places.length} Orte …`);
  for (const p of places) { const L = await loadPhotos(p); if (L && L.length) { pc++; for (const x of L.slice(0, 3)) { try { await fetch(x.th, { mode: "no-cors" }); tc++; } catch (e) { } } } }
  say(`Fotos: ${pc} Orte, ${tc} Bilder gespeichert.`); say(open ? `Fertig, aber für ${open} ${open === 1 ? "Etappe fehlen" : "Etappen fehlen"} noch die zusätzlichen Plätze aus OpenStreetMap. Bitte später noch einmal laden, es geht dort weiter. Die Plätze des Reiseplans sind immer dabei.` : "Fertig, alles offline gespeichert.");
  btn.disabled = false; renderHead();
}
function winterFromOsm(t) {
  const oh = (t.opening_hours || "").trim();
  if (!oh) return t.seasonal === "no" ? "ja" : "unklar";
  if (/24\/7/.test(oh) && !/[A-Z][a-z]{2}\s*-\s*[A-Z][a-z]{2}/.test(oh)) return "ja";
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; const cov = new Set(); let any = false;
  oh.replace(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?:\s*\d{1,2})?\s*(?:-\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec))?/g, (m, a, b) => { any = true; let x = M.indexOf(a), y = b ? M.indexOf(b) : x; for (let k = 0; k < 12; k++) { cov.add(x); if (x === y) break; x = (x + 1) % 12; } });
  if (!any) return "unklar";
  return cov.has(11) && cov.has(0) ? "ja" : "nein";
}


// ===== Packliste =====
const PACK_CATS = ["Vor der Abfahrt erledigen", "Fahrzeug und Winter", "Wandern und Hütte", "Hund", "Kleidung", "Küche und Vorräte", "Technik und Apps", "Dokumente", "Sonstiges"];

let packF = "all";
function packInit() { if (!Array.isArray(ST.pack)) { ST.pack = PACK_SEED.map(([c, t], k) => ({ id: "p" + k, t, c, done: false, buy: false })); save(); } }
function packStats() { packInit(); const n = ST.pack.length, d = ST.pack.filter(x => x.done).length, b = ST.pack.filter(x => x.buy && !x.done).length; return { n, d, b }; }
function renderPack() {
  packInit();
  const S = packStats(), cats = [...new Set([...PACK_CATS, ...ST.pack.map(x => x.c)])];
  let L = ST.pack; if (packF === "open") L = L.filter(x => !x.done); if (packF === "buy") L = L.filter(x => x.buy && !x.done); if (packF === "done") L = L.filter(x => x.done);
  let h = `<button class="btn" id="pkBack" style="margin:4px 0 8px">‹ Mehr</button>
  <div class="card hero"><div class="k">Packliste und To-dos</div><h2>${S.d} von ${S.n} erledigt</h2><div class="bar"><i style="width:${S.n ? Math.round(S.d / S.n * 100) : 0}%"></i></div>${S.b ? `<p class="note" style="margin:8px 0 0">${S.b} ${S.b === 1 ? "Sache" : "Sachen"} noch besorgen.</p>` : ""}</div>
  <div class="card"><div style="display:flex;gap:8px"><input type="text" id="pkT" placeholder="Was muss mit oder erledigt werden?" style="flex:1" aria-label="Neuer Eintrag"><button class="btn p" id="pkAdd" aria-label="Hinzufügen">${icon("plus")}</button></div>
   <div class="grid2" style="margin-top:8px"><select id="pkC" aria-label="Kategorie">${cats.map(c => `<option ${c === (ST.packCat || "Sonstiges") ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="__new">Neue Kategorie …</option></select><label class="li" style="padding:0;border:0"><span class="tx tt" style="font-size:14px">noch besorgen</span><span class="sw"><input type="checkbox" id="pkB"><span></span></span></label></div></div>
  <div class="fchips">${[["all", "Alle"], ["open", "Offen"], ["buy", "Besorgen"], ["done", "Erledigt"]].map(([k, t]) => `<button data-pf="${k}" class="${packF === k ? "on" : ""}">${t}</button>`).join("")}</div>`;
  cats.forEach(c => {
    const I = L.filter(x => x.c === c); if (!I.length) return;
    h += `<div class="phase">${esc(c)} · ${ST.pack.filter(x => x.c === c && x.done).length}/${ST.pack.filter(x => x.c === c).length}</div><div class="list">${I.map(x => `<div class="li pk${x.done ? " done" : ""}"><label class="pkc" style="flex:0 0 auto"><input type="checkbox" data-pd="${x.id}" ${x.done ? "checked" : ""} aria-label="erledigt: ${esc(x.t)}"></label><input type="text" class="pkt" data-pe="${x.id}" value="${esc(x.t)}" aria-label="Eintrag bearbeiten"><button class="pkb${x.buy ? " on" : ""}" data-pb="${x.id}" aria-label="noch besorgen" title="noch besorgen">🛒</button><button class="pkb" data-px="${x.id}" aria-label="löschen" title="löschen">✕</button></div>`).join("")}</div>`;
  });
  if (!L.length) h += `<p class="note">Nichts in dieser Ansicht.</p>`;
  h += `<div class="btns"><button class="btn w" id="pkShare">${icon("web")} Liste teilen</button><button class="btn w" id="pkImp">Liste einfügen</button></div>
  ${srvOn() ? `<p class="note">Die Liste wird mit eurer gemeinsamen Reise abgeglichen.</p>` : `<p class="note">Die Liste liegt auf diesem Handy. Zum Abgleichen mit einem zweiten Handy: „Liste teilen“ und dort „Liste einfügen“.</p>`}
  <button class="btn" id="pkReset" style="width:100%">Alle Haken entfernen</button>`;
  $("#v-pack").innerHTML = h;
  const add = () => { const t = $("#pkT").value.trim(); if (!t) return; let c = $("#pkC").value; if (c === "__new") { c = (prompt("Name der Kategorie") || "").trim() || "Sonstiges"; } ST.packCat = c; ST.pack.push({ id: "p" + Date.now(), t, c, done: false, buy: $("#pkB").checked }); save(); renderPack(); $("#pkT").focus(); };
  $("#pkAdd").onclick = add; $("#pkT").onkeydown = e => { if (e.key === "Enter") add(); };
  $("#pkC").onchange = e => { if (e.target.value !== "__new") { ST.packCat = e.target.value; save(); } };
  $("#pkBack").onclick = () => render("more");
  $$("[data-pf]").forEach(b => b.onclick = () => { packF = b.dataset.pf; renderPack(); });
  $$("[data-pd]").forEach(c => c.onchange = () => { const x = ST.pack.find(y => y.id === c.dataset.pd); x.done = c.checked; if (c.checked) x.buy = false; save(); renderPack(); });
  $$("[data-pe]").forEach(inp => { inp.onchange = () => { const x = ST.pack.find(y => y.id === inp.dataset.pe), v = inp.value.trim(); if (!x) return; if (v) { x.t = v; save(); toast("Geändert."); } else inp.value = x.t; }; inp.onkeydown = e => { if (e.key === "Enter") inp.blur(); }; });
  $$("[data-pb]").forEach(b => b.onclick = () => { const x = ST.pack.find(y => y.id === b.dataset.pb); x.buy = !x.buy; save(); renderPack(); });
  $$("[data-px]").forEach(b => b.onclick = () => { const x = ST.pack.find(y => y.id === b.dataset.px); if (b.dataset.sure) { ST.pack = ST.pack.filter(y => y !== x); save(); renderPack(); } else { b.dataset.sure = 1; b.textContent = "löschen?"; b.classList.add("on"); } });
  $("#pkShare").onclick = async () => {
    const txt = cats.filter(c => ST.pack.some(x => x.c === c)).map(c => `## ${c}\n` + ST.pack.filter(x => x.c === c).map(x => `${x.done ? "[x]" : x.buy ? "[$]" : "[ ]"} ${x.t}`).join("\n")).join("\n\n");
    try { if (navigator.share) { await navigator.share({ title: "Packliste und To-dos", text: txt }); return; } await navigator.clipboard.writeText(txt); toast("Liste kopiert."); } catch (e) { openSheet("Packliste und To-dos als Text", `<textarea rows="14">${esc(txt)}</textarea>`); }
  };
  $("#pkImp").onclick = () => openSheet("Liste einfügen", `<div class="card"><p class="note" style="margin-top:0">Text aus „Liste teilen“ vom anderen Handy einfügen. Neue Einträge kommen dazu, Haken werden übernommen.</p><textarea id="pkIn" rows="10"></textarea><div class="btns"><button class="btn p w" id="pkGo">Übernehmen</button></div></div>`, () => {
    $("#pkGo").onclick = () => {
      let c = "Sonstiges", n = 0;
      $("#pkIn").value.split(/\r?\n/).forEach(l => {
        l = l.trim(); if (!l) return; const m = /^##\s*(.+)$/.exec(l); if (m) { c = m[1].trim(); return; }
        const k = /^\[(x|\$| )\]\s*(.+)$/i.exec(l); const t = (k ? k[2] : l.replace(/^[-*•]\s*/, "")).trim(); if (!t) return;
        let x = ST.pack.find(y => y.t.toLowerCase() === t.toLowerCase()); if (!x) { x = { id: "p" + Date.now() + n, t, c, done: false, buy: false }; ST.pack.push(x); n++; }
        if (k) { if (k[1].toLowerCase() === "x") x.done = true; if (k[1] === "$" && !x.done) x.buy = true; }
      });
      save(); closeSheet(); renderPack(); toast(`${n} neue Einträge übernommen.`);
    };
  });
  $("#pkReset").onclick = e => { const b = e.currentTarget; if (b.dataset.sure) { ST.pack.forEach(x => x.done = false); save(); renderPack(); } else { b.dataset.sure = 1; b.textContent = "Wirklich alle Haken entfernen?"; } };
}

// ===== Reise-Server, Teil 2: Abgleich zwischen Handys und Claude =====
// Jeder Platz, Tag, Fixpunkt usw. ist auf dem Server ein eigener Eintrag. Geschickt wird nur, was sich hier geändert hat.
const SRV_MAPS = ["must", "active", "settings", "trip", "ferry", "sightNote", "dayCfg"], SRV_LISTS = ["own", "fixpts", "ownSights", "pack"];
function srvLocal() {
  const o = {}, put = (k, id, v) => { if (v !== undefined && v !== null) o[k + "|" + id] = srvCanon(JSON.parse(JSON.stringify(v))); };
  SRV_MAPS.forEach(k => Object.entries(ST[k] || {}).forEach(([id, v]) => { if (!(k === "ferry" && id === "ref")) put(k, id, v); }));
  SRV_LISTS.forEach(k => (ST[k] || []).forEach(x => { if (x && x.id) put(k, x.id, x); }));
  (ST.fixed || []).forEach(id => put("fixed", id, true));
  return o;
}
function srvPut(k, id, v, del) {
  if (SRV_MAPS.includes(k)) { if (del) delete ST[k][id]; else ST[k][id] = v; }
  else if (SRV_LISTS.includes(k)) { const L = ST[k] || (ST[k] = []), i = L.findIndex(x => x.id === id); if (del) { if (i >= 0) L.splice(i, 1); } else if (i >= 0) L[i] = v; else L.push(v); }
  else if (k === "fixed") { ST.fixed = ST.fixed.filter(x => x !== id); if (!del) ST.fixed.push(id); }
  if (k === "trip") { delete ST.geo[FIRST_LEG]; delete ST.geo.home; }
}
function srvTouch() { if (!srvOn() || srvApplying) return; clearTimeout(srvTimer); srvTimer = setTimeout(() => srvSync(), 2500); }
async function srvRpc(fn, body) {
  const r = await fetch(SERVER.url + "/rest/v1/rpc/etappe_" + fn, { method: "POST", cache: "no-store", headers: { apikey: SERVER.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
  if (!r.ok) throw new Error(j && /invite/.test(j.message || "") ? "Einladung ungültig, abgelaufen oder schon benutzt" : j && /unknown device/.test(j.message || "") ? "Dieses Handy ist nicht mehr verbunden" : "Server-Fehler " + r.status);
  return j;
}
const srvEditing = () => $("#sheet").classList.contains("on") || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
async function srvSync(manual, force) {
  adopt();
  if (!srvOn() || srvBusy) return;
  if (!navigator.onLine) { if (manual) toast("Offline – wird abgeglichen, sobald wieder Netz da ist."); if (force) SRV.err = "Keine Verbindung zum Server"; return; }
  const wait = () => !manual && !force && srvEditing(); // nicht mitten in einer Eingabe umbauen
  if (wait()) { clearTimeout(srvTimer); srvTimer = setTimeout(() => srvSync(), 4000); return; }
  srvBusy = true; let reload = false;
  try {
    const R = await srvRpc("pull", { p_token: SRV.token, p_since: SRV.version || 0 });
    if (wait()) { srvBusy = false; srvTouch(); return; }
    if (R.version === 0 && SRV.fresh) { // erstes Handy: diese Reise hochladen
      const cur = srvLocal(), items = [...SRV_BUILTIN, ...Object.entries(cur).map(([p, v]) => srvItem(p, v))];
      await srvRpc("push", { p_token: SRV.token, p_items: items });
      SRV.shadow = cur; SRV.fresh = false; SRV.up = items.length;
      SRV.base = {}; SRV_BUILTIN.forEach(x => (SRV.base[x.k] || (SRV.base[x.k] = {}))[x.id] = x.v); SRV.baseV = 0;
    } else {
      const fresh = SRV.fresh, local = srvLocal(), by = new Set(); let n = 0, baseN = 0;
      srvApplying = true;
      if (fresh) { // weiteres Handy: der gemeinsame Stand gilt, der bisherige bleibt als Sicherung
        try { localStorage.setItem(SRV_PREV, JSON.stringify({ t: Date.now(), data: srvPlan() })); } catch (e) { }
        SRV.shadow = {}; SRV.base = {};
        Object.keys(local).forEach(p => { const i = p.indexOf("|"); srvPut(p.slice(0, i), p.slice(i + 1), null, true); delete local[p]; });
      }
      R.items.forEach(x => {
        if (SRV_BASEKINDS.includes(x.k)) {
          const B = SRV.base[x.k] || (SRV.base[x.k] = {}), a = B[x.id] === undefined ? undefined : srvCanon(B[x.id]), b = x.del ? undefined : srvCanon(x.v);
          if (a !== b) { if (x.del) delete B[x.id]; else B[x.id] = x.v; baseN++; by.add(x.by); SRV.baseV = x.ver; }
          return;
        }
        const p = x.k + "|" + x.id, was = SRV.shadow[p], now = x.del ? undefined : srvCanon(x.v);
        if (local[p] !== was && local[p] !== now) { SRV.shadow[p] = now; return; } // hier gleichzeitig geändert: die eigene Änderung bleibt und geht gleich raus
        if (local[p] !== now) { srvPut(x.k, x.id, x.v, x.del); n++; by.add(x.by); }
        if (now === undefined) delete SRV.shadow[p]; else SRV.shadow[p] = now;
      });
      if (n || fresh) { save(); load(); }
      srvApplying = false;
      const cur = srvLocal(), out = [];
      Object.keys(cur).forEach(p => { if (cur[p] !== SRV.shadow[p]) out.push(srvItem(p, cur[p])); });
      Object.keys(SRV.shadow).forEach(p => { if (SRV.shadow[p] !== undefined && cur[p] === undefined) out.push(srvItem(p)); });
      SRV.version = R.version; SRV.fresh = false; reload = baseN > 0;
      if (n && !reload) { rebuild(); render(); }
      if (out.length) await srvRpc("push", { p_token: SRV.token, p_items: out });
      SRV.shadow = cur;
      if (n + baseN) {
        SRV.news = fresh ? "Verbunden – ihr seht jetzt denselben Stand." : `${[...by].filter(x => x !== SRV.name).join(" und ") || "Server"}: ${n + baseN} ${n + baseN === 1 ? "Änderung" : "Änderungen"} übernommen.`;
        if (!reload) { toast(SRV.news); SRV.news = ""; }
      } else if (manual) toast(out.length ? "Abgeglichen." : "Alles aktuell.");
    }
    SRV.lastOk = Date.now(); SRV.err = "";
  } catch (e) { SRV.err = /fetch|network|load failed/i.test(e.message) ? "Keine Verbindung zum Server" : e.message; if (manual) toast("Abgleich: " + SRV.err); }
  srvApplying = false; srvBusy = false; const saved = srvSave();
  if (reload && saved) location.reload(); // neue Orte, Tage oder Texte: App mit den neuen Reisedaten starten
}
function srvItem(p, v) { const i = p.indexOf("|"), o = { k: p.slice(0, i), id: p.slice(i + 1) }; if (v === undefined) o.del = true; else o.v = JSON.parse(v); return o; }
function srvPlan() { const o = {}; [...SRV_MAPS, ...SRV_LISTS, "fixed"].forEach(k => { if (ST[k] !== undefined) o[k] = ST[k]; }); return JSON.parse(JSON.stringify(o)); }
async function srvJoin(raw) {
  const m = /([0-9a-f]{32})\s*$/i.exec(raw || ""); if (!m) throw new Error("Das ist keine etappe-Einladung");
  const r = await srvRpc("join", { p_code: m[1].toLowerCase() });
  SRV = { token: r.token, name: r.name, version: 0, shadow: {}, base: null, baseV: 0, fresh: true };
  if (!srvSave()) throw new Error("Speicher auf diesem Handy ist voll");
  await srvSync(false, true);
  if (SRV.err) throw new Error(SRV.err + " – die App versucht es gleich noch einmal.");
}
const srvTime = t => t ? new Date(t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "noch nie";
function srvSheet() {
  let prev = null; try { prev = JSON.parse(localStorage.getItem(SRV_PREV) || "null"); } catch (e) { }
  const intro = `<p class="note" style="margin-top:0">Eure Reise liegt auf dem Reise-Server. Verbundene Handys und Claude arbeiten am selben Stand, ohne Netz läuft die App mit dem letzten weiter. Standort, Fotos und Buchungsnummer der Fähre bleiben auf diesem Handy.</p>`;
  const html = srvOn()
    ? `<div class="card">${intro}<p><b>Verbunden als ${esc(SRV.name)}</b> · zuletzt ${esc(srvTime(SRV.lastOk))}</p>${SRV.err ? `<p style="color:var(--warn)">${esc(SRV.err)}</p>` : ""}${SRV.skip != null && SRV.skip === SRV.baseV ? `<p style="color:var(--warn)">Die letzten Reisedaten vom Server ließen sich nicht öffnen. Die App nutzt die eingebauten.</p>` : ""}
      <div class="btns"><button class="btn w" id="svNow">Jetzt abgleichen</button></div>
      <h4 style="margin:20px 0 4px">Weiteres Handy einladen</h4><input type="text" id="svWho" placeholder="Name, z. B. Mariana" aria-label="Name"><div class="btns"><button class="btn w" id="svInv">Einladung teilen</button></div>
      <p class="note">Gilt einmal und 2 Tage lang. Das Handy braucht auch euer App-Passwort.</p>
      ${prev ? `<div class="btns"><button class="btn w" id="svPrev">Stand vor dem Verbinden wiederherstellen</button></div>` : ""}
      <div class="btns"><button class="btn w" id="svOff">Dieses Handy trennen</button></div></div>`
    : `<div class="card">${intro}<label class="k" for="svIn">Einladung</label><input type="text" id="svIn" autocomplete="off" placeholder="Link oder Code einfügen"><div class="btns"><button class="btn p w" id="svJoin">Verbinden</button></div></div>`;
  openSheet("Gemeinsame Reise", html, () => {
    const on = (s, f) => { const b = $(s); if (b) b.onclick = f; };
    on("#svNow", async () => { await srvSync(true); if (srvOn()) srvSheet(); });
    on("#svInv", async () => {
      const who = $("#svWho").value.trim(); if (!who) { toast("Erst einen Namen eintragen."); return; }
      try {
        const url = location.origin + location.pathname + "#verbinden=" + await srvRpc("invite", { p_token: SRV.token, p_name: who });
        try { if (navigator.share) { await navigator.share({ title: "etappe – gemeinsame Reise", url }); return; } } catch (e) { if (e.name === "AbortError") return; }
        try { await navigator.clipboard.writeText(url); toast("Einladung kopiert."); } catch (e) { $("#svWho").value = url; $("#svWho").select(); toast("Einladung markiert – bitte kopieren."); }
      } catch (e) { toast(e.message); }
    });
    on("#svPrev", () => { Object.assign(ST, prev.data); try { localStorage.removeItem(SRV_PREV); } catch (e) { } save(); load(); rebuild(); closeSheet(); render(); toast("Wiederhergestellt – gilt jetzt für alle Handys."); });
    on("#svOff", async e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Wirklich trennen?"; return; } try { await srvRpc("leave", { p_token: SRV.token }); } catch (x) { } localStorage.removeItem(SRV_KEY); location.reload(); });
    on("#svJoin", async e => { const b = e.currentTarget; b.disabled = true; b.textContent = "Verbinde …"; try { await srvJoin($("#svIn").value); srvWelcome(); } catch (x) { toast(x.message); b.disabled = false; b.textContent = "Verbinden"; } });
  });
}
function srvWelcome() { closeSheet(); render("more"); if (SRV.up) toast(`Verbunden – Reise hochgeladen (${SRV.up} Einträge).`); }
if (!DEMO) {
  const m = /^#verbinden=([0-9a-f]{32})$/i.exec(location.hash);
  if (m) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { }
    setTimeout(async () => { if (srvOn()) { toast("Dieses Handy ist schon verbunden."); return; } try { await srvJoin(m[1]); srvWelcome(); } catch (e) { toast(e.message); } }, 300);
  }
  addEventListener("online", () => srvSync());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") srvSync(); });
  setInterval(() => { if (document.visibilityState === "visible") srvSync(); }, 20000);
  setTimeout(() => { if (SRV && SRV.news) { toast(SRV.news); SRV.news = ""; srvSave(); } srvSync(); }, 1200);
}

// ===== Plätze per Link übernehmen: …/#import=<base64url-JSON-Liste> =====
// Der Teil nach # wird nie an einen Server geschickt. Übernommene Plätze landen bei den eigenen Plätzen
// (und mit dem Handy-Abgleich auch auf dem zweiten Handy). Gleiche id = Platz wird aktualisiert.
function importSpots(list) {
  const pick = (v, ok, d) => ok.includes(v) ? v : d, tri = v => v === 1 ? 1 : v === 0 ? 0 : null;
  let added = 0, updated = 0;
  (Array.isArray(list) ? list : []).forEach(s => {
    if (!s || !s.id || !s.n || !isFinite(+s.lat) || !isFinite(+s.lon)) return;
    const o = {
      id: "own_" + String(s.id).replace(/[^\w-]/g, "").slice(0, 40), n: String(s.n).slice(0, 120), lat: +s.lat, lon: +s.lon,
      t: pick(s.t, ["privat", "stell", "camp", "frei"], "stell"), win: pick(s.win, ["ja", "teil", "unklar", "nein"], "unklar"),
      sh: s.sh === true ? true : s.sh === false ? false : null, note: s.note ? String(s.note).slice(0, 600) : "",
      addr: s.addr ? String(s.addr).slice(0, 200) : undefined, navAddr: !!s.addr, approx: !!s.approx,
      web: /^https:\/\//.test(s.web || "") ? String(s.web) : undefined,
      svc: s.svc ? { w: tri(s.svc.w), g: tri(s.svc.g), k: tri(s.svc.k), n: s.svc.n ? String(s.svc.n).slice(0, 200) : undefined } : undefined,
      el: null, c: s.c ? String(s.c).slice(0, 2) : ""
    };
    const i = ST.own.findIndex(x => x.id === o.id);
    if (i >= 0) { ST.own[i] = o; updated++; } else { ST.own.push(o); added++; }
  });
  return { added, updated };
}
(function importFromLink() {
  const m = /^#import=([\w-]+)$/.exec(location.hash); if (!m) return;
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { }
  try {
    const b = m[1].replace(/-/g, "+").replace(/_/g, "/");
    const list = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b + "===".slice((b.length + 3) % 4)), c => c.charCodeAt(0))));
    const r = importSpots(list); save(); rebuild();
    setTimeout(() => toast(`${r.added} Plätze übernommen${r.updated ? `, ${r.updated} aktualisiert` : ""} – zu finden unter „Plätze“.`), 300);
  } catch (e) { setTimeout(() => toast("Der Import-Link ist ungültig."), 300); }
})();

// ===== Mehrere Fenster (Browser-Tab und App-Symbol) =====
// Hat ein anderes Fenster gespeichert, übernimmt dieses den Stand, statt ihn später zu überschreiben.
const BOOT_V = SRV && SRV.baseV || 0;
function adopt() {
  let a, r; try { a = localStorage.getItem(KEY); r = DEMO ? null : localStorage.getItem(SRV_KEY); } catch (e) { return; }
  if (!DEMO && !srvBusy) { try { const n = JSON.parse(r || "null"); if (n || SRV) SRV = n; } catch (e) { } if (SRV && (SRV.baseV || 0) !== BOOT_V && !srvEditing()) { location.reload(); return; } }
  if (!a || a === LAST) return;
  const v = ST.view; load(); ST.view = v; rebuild(); if (!srvEditing()) render();
}
addEventListener("storage", e => { if (!e.key || e.key === KEY || (!DEMO && e.key === SRV_KEY)) adopt(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") adopt(); });
addEventListener("pageshow", adopt);

// ===== Render =====
function render(v) {
  freshDay();
  if (v) { ST.view = v; save(); window.scrollTo(0, 0); }
  v = ST.view || "today"; if (!["today", "route", "map", "sos", "spots", "more", "pack", "food"].includes(v)) v = "today";
  renderHead();
  $$("main .view").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  const tv = v === "pack" || v === "food" ? "more" : v;
  $$("#tabs button").forEach(b => { b.classList.toggle("on", b.dataset.v === tv); b.setAttribute("aria-current", b.dataset.v === tv ? "page" : "false"); });
  ({ today: renderToday, route: renderRoute, map: renderMap, sos: renderSos, spots: renderSpots, more: renderMore, pack: renderPack, food: renderFood })[v]();
  thumbs($("#v-" + v));
}
addEventListener("resize", () => { if (ST.view === "map") renderMap(); });
addEventListener("online", renderHead); addEventListener("offline", renderHead);
render();
if (SRV && SRV.booting) { SRV.booting = false; srvSave(); }
window.scrollTo(0, 0);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { });
}
