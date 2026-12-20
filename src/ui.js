{
// ===== Zustand =====
const KEY = "rt_fin_v1";
const DEF = { v: 4, dayCfg: {}, photos: {}, settings: { freeKm: 650, workKm: 400, ferryKm: 60, speed: 75, maxOff: 20 }, fixed: ["gal", "rii"], must: { a_rii: true }, active: {}, pos: null, own: [], osm: [], geo: {}, view: "today", dayOv: null, sosKm: 100, sosFilter: "all", trip: {}, ferry: {}, fixpts: [], ownSights: [], sightNote: {}, detF: "all" };
let ST;
function load() {
  try { ST = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { ST = structuredClone(DEF); }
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
function save() { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { } }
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
  out.forEach(D => { if (D.sea && !D.seaMid && D.lim == null && ((ST.fixpts || []).some(f => f.d === D.d) || ST.active[D.d])) D.lim = 200; if (D.sea && !D.seaMid && D.lim != null && !D.dep) D.dep = F.arrTime; });
  (ST.fixpts || []).forEach(f => { const D = out.find(x => x.d === f.d); if (D && f.time && toMin(f.time) != null && (!D.arr || toMin(f.time) < toMin(D.arr))) D.arr = f.time; });
  DAYS.length = 0; DAYS.push(...out);
}
// Wo die Vorlage nicht mehr passt, verteilt die App die Etappen automatisch neu (bis zum Ziel)
let AUTO = {}, AUTO_WARN = [], AUTO_FROM = -1;
function autoPlan() {
  AUTO = {}; AUTO_WARN = []; AUTO_FROM = -1;
  let k = -1; const t = T();
  DAYS.forEach((D, i) => {
    const B = BASE_DAYS.find(x => x.d === D.d), c = ST.dayCfg[D.d] || {};
    const ch = !B || B.to !== D.to || D.gen || (i === 0 && D.d !== BASE_DAYS[0].d) || c.lim != null || c.dep || c.arr || (i === 0 && t.startTime) || (i === DAYS.length - 1 && t.endTime) || ST.fixpts.some(f => f.d === D.d && f.time);
    if (ch && k < 0) k = i;
  });
  if (k < 0) return;
  AUTO_FROM = k;
  const s0 = k > 0 ? planDay(k - 1).spot : null, start = { al: s0 ? s0.al : 0, day: k - 1 };
  const must = allSights().filter(a => ST.must[a.id]).map(a => Object.assign({}, a, { alHint: sightDay(a).al })), anchors = anchorsNow();
  let r = replan(ROUTE_C, PLACED, start, ST.settings, anchors, must, "catch", null);
  if (!r.ok) { const r2 = replan(ROUTE_C, PLACED, start, ST.settings, anchors, must, "even", null); if (r2.ok || r2.warn.length < r.warn.length) r = r2; }
  r.days.forEach(d => { if (d.spot.id === "stay") return; AUTO[DAYS[d.i].d] = { id: d.spot.id, km: d.km, spot: d.spot.gen || d.spot.own || String(d.spot.id).startsWith("osm") ? Object.assign({}, d.spot, { alts: undefined }) : undefined }; });
  AUTO_WARN = r.warn;
}
function rebuild() {
  applyTrip(); makeDays();
  ROUTE_C = buildRoute(ST.geo);
  const cur = new Set(SPOTS.map(s => s.id));
  const extra = [...ST.own.map(s => Object.assign({ own: true }, s)), ...ST.osm.filter(o => !SPOTS.some(s => hav([s.lat, s.lon], [o.lat, o.lon]) < 0.4))];
  PLACED = placeSpots(ROUTE_C, [...SPOTS, ...extra.filter(s => !cur.has(s.id))]);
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
  if (L == null) { box.innerHTML = `<p class="note" style="margin:0">${navigator.onLine ? "Fotos konnten gerade nicht geladen werden (in der Vorschau hier in Claude gesperrt)." : "Fotos brauchen Internet – oder vorher „Mehr → Offline-Daten laden“."}</p>`; return; }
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
  $("#sheet").classList.add("on"); $("#scrim").classList.add("on"); if (after) after(); thumbs($("#shB"));
}
function closeSheet() { $("#sheet").classList.remove("on"); $("#scrim").classList.remove("on"); }
$("#shX").onclick = closeSheet; $("#scrim").onclick = closeSheet;
addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

document.addEventListener("click", e => {
  const m = e.target.closest("[data-more]"); if (m) { const p = m.previousElementSibling; p.classList.toggle("open"); m.textContent = p.classList.contains("open") ? "weniger" : "… mehr"; return; }
  const sp = e.target.closest("[data-spot]"); if (sp) { spotSheet(sp.dataset.spot, sp.dataset.ctx, sp.dataset.al != null ? +sp.dataset.al : null); return; }
  const dy = e.target.closest("[data-day]"); if (dy) { daySheet(+dy.dataset.day); return; }
  const si = e.target.closest("[data-sight]"); if (si) { sightSheet(si.dataset.sight); return; }
});

// ===== Etappen (aktueller Stand) =====
const act = i => ST.active[DAYS[i].d];
function planDay(i) {
  const D = DAYS[i], u = ST.active[D.d], au = AUTO[D.d], a = u || au, id = a ? a.id : D.to;
  const pv = i === 0 ? null : planDay(i - 1);
  const prevAl = i === 0 ? 0 : (pv.spot ? pv.spot.al : 0);
  let s = id ? pickPlaced(PLACED, id, prevAl) : null; if (!s && a && a.spot) s = a.spot; if (!s && id) s = spotById(id);
  if (!s) return { D, spot: pv ? pv.spot : null, km: 0, changed: false, auto: false, missing: true };
  const base = BASE_DAYS.find(x => x.d === D.d && x.to === s.id);
  const al = s.al != null ? s.al : ROUTE_C.stopAlong[D.to];
  return { D, spot: s, km: a && a.km != null ? a.km : (i === 0 && base && base.km != null ? base.km : Math.max(0, al - prevAl) + (s.off || 0)), changed: !!u, auto: !u && !!au };
}
const guideFor = i => { const D = DAYS[i], P = planDay(i), k = BASE_DAYS.findIndex(B => B.d === D.d && B.to === D.to && D.to); if (k >= 0 && GUIDE[k]) return GUIDE[k]; const j = BASE_DAYS.findIndex(B => P.spot && B.to === P.spot.id); return j >= 0 && GUIDE[j] ? GUIDE[j] : { sec: [] }; };
function curDayIdx() {
  if (ST.dayOv != null) { const k = dayIndex(ST.dayOv); if (k >= 0) return k; }
  const t = todayIso(); const i = dayIndex(t);
  if (i >= 0) return i;
  return t < DAYS[0].d ? 0 : DAYS.length - 1;
}
const shortName = i => { const P = planDay(i); return (P.changed || P.auto || !DAYS[i].to) && P.spot ? (SHORT[P.spot.id] || (P.spot.t === "privat" && P.spot.n.length < 16 ? P.spot.n : shortOf(P.spot.n))) : (SHORT[DAYS[i].to] || DAYS[i].to); };
const lastI = () => DAYS.length - 1;
const shortOf = n => { const m = /[,(]\s*([A-ZÄÖÜÅ][\wäöüåÄÖÜÅ-]+)/.exec(n); const w = String(n).replace(/^(Wohnmobilstellplatz|Stellplatz|Ställplats|Parkplatz|Camping|Campingplatz|First Camp|Matkailukeskus|Lomakeskus|Kein recherchierter Platz)\s*/i, "").split(/[ ,–(-]/)[0]; return (m && m[1]) || w || n; };
const nm = id => { const s = spotById(id); return s ? s.n : id; };

// ===== Fixpunkte =====
function fixList() {
  const L = [], t = T(), F = TRIP.ferry;
  DAYS.forEach((D, i) => {
    if (D.ferry) L.push({ key: "ferry", type: "ferry", i, id: D.to, title: F.name, sub: `${fmtDate(D.d)} · Abfahrt ${F.time} · Check-in ${F.checkin.split(" ")[0]}`, locked: true });
    else if (D.sea && !D.seaMid) { const go = (D.lim != null && D.lim > 0) || ST.fixpts.some(f => f.d === D.d) || !!ST.active[D.d]; L.push({ key: "arr", type: go ? "info" : "arr", i, id: D.to, title: `Ankunft ${F.arrPort}`, sub: `${fmtDate(D.d)} · ca. ${F.arrTime} Uhr · ${go ? "danach weiterfahren (bis " + D.lim + " km)" : "danach " + nm(D.to)}`, locked: true }); }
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
// Kleiner VW-Bus (T6.1 California mit Aufstelldach) im Linienstil
const VAN = `<svg viewBox="0 0 40 24" aria-hidden="true"><path d="M7 6.2l2.2-3.6h15.6l2.6 3.6" fill="#e9eef2" stroke="#1d2b37" stroke-width="1" stroke-linejoin="round"/><path d="M2.4 17.6V8.4C2.4 7.1 3.4 6 4.8 6h21.6c1.2 0 2.3.6 3 1.6l3.9 5.4 3.3 1.1c1 .3 1.6 1.2 1.6 2.2v1.3c0 .8-.6 1.4-1.4 1.4H3.8c-.8 0-1.4-.6-1.4-1.4z" fill="#8f9aa4" stroke="#1d2b37" stroke-width="1.1" stroke-linejoin="round"/><path d="M2.4 13.4h35" stroke="#7b8790" stroke-width="1"/><path d="M27.3 7.6h2.2l3.6 5h-5.8z" fill="#c9e3f2" stroke="#1d2b37" stroke-width=".9" stroke-linejoin="round"/><rect x="5" y="7.6" width="8.6" height="4.4" rx="1" fill="#c9e3f2" stroke="#1d2b37" stroke-width=".9"/><rect x="15" y="7.6" width="10.6" height="4.4" rx="1" fill="#c9e3f2" stroke="#1d2b37" stroke-width=".9"/><path d="M26 8v9" stroke="#1d2b37" stroke-width=".7"/><path d="M36.8 15.4h1.4" stroke="#ffe9a8" stroke-width="1.6" stroke-linecap="round"/><circle cx="10" cy="18.6" r="3.3" fill="#1b2026"/><circle cx="10" cy="18.6" r="1.4" fill="#c5ccd2"/><circle cx="30.5" cy="18.6" r="3.3" fill="#1b2026"/><circle cx="30.5" cy="18.6" r="1.4" fill="#c5ccd2"/></svg>`;
let VAN_DONE = false;
function renderHead() {
  const i = curDayIdx(), D = DAYS[i], t = todayIso();
  const before = t < DAYS[0].d ? Math.round((new Date(DAYS[0].d) - new Date(t)) / 864e5) : 0;
  $("#hTitle").textContent = `Tag ${i + 1} · ${fmtDate(D.d)}`;
  $("#hSub").textContent = before > 0 ? `Abfahrt in ${before} Tag${before > 1 ? "en" : ""} · ${SHORT.muc} → ${SHORT.home}` : `${i > 0 ? shortName(i - 1) : SHORT.muc} → ${shortName(i)}${DAYS[i].sea && DAYS[i].lim == null ? "" : " · " + Math.round(planDay(i).km) + " km"}`;
  $("#net").textContent = navigator.onLine ? "online" : "offline"; $("#net").classList.toggle("off", !navigator.onLine);
  const fx = new Set(fixList().filter(f => f.type !== "info").map(f => f.i));
  const pre = t < DAYS[0].d;
  let h = `<button class="stop done" data-goday="-1" role="listitem" aria-label="Start ${esc(SHORT.muc)} – Start und Zeit einstellen"><span class="dot"></span><b>${esc(SHORT.muc)}</b><span>Start</span></button>`;
  DAYS.forEach((d, k) => {
    const cls = k < i ? "done" : k === i ? "cur" : "";
    const ic = d.ferry || d.sea ? icon("ferry") : k === lastI() ? icon("home") : fx.has(k) ? icon("lock") : "";
    const pk = planDay(k).km, kmTxt = d.sea && d.lim == null ? "Fähre" : Math.round(pk) + " km";
    h += `<button class="stop ${cls}${ic ? " sym" : ""}${k === i ? " vanhere" : ""}" data-goday="${k}" role="listitem" aria-label="Tag ${k + 1} ${esc(shortName(k))}, ${kmTxt}${fx.has(k) ? ", Fixpunkt" : ""}"><span class="seg">${kmTxt}</span><span class="dot">${ic}</span><b>${esc(shortName(k))}</b><span>${dShort(d.d)}</span></button>`;
  });
  const st = $("#stops"); st.innerHTML = h + `<div id="van" aria-hidden="true">${VAN}</div>`;
  const vh = st.querySelector(".vanhere"), van = $("#van");
  if (vh) { const x = vh.offsetLeft - 19, prev = vh.previousElementSibling && vh.previousElementSibling.classList.contains("stop") ? vh.previousElementSibling : null; if (!VAN_DONE && prev) { van.style.transition = "none"; van.style.left = (prev.offsetLeft - 19) + "px"; void van.offsetWidth; van.style.transition = ""; requestAnimationFrame(() => van.style.left = x + "px"); VAN_DONE = true; } else van.style.left = x + "px"; } else van.style.display = "none";
  st.querySelectorAll("[data-goday]").forEach(b => b.onclick = () => { const k = +b.dataset.goday; if (k < 0) { tripSheet(); return; } ST.dayOv = k === dayIndex(todayIso()) ? null : DAYS[k].d; save(); render("today"); });
  const cur = st.querySelector(".stop.cur"); if (cur) st.scrollLeft = cur.offsetLeft - st.clientWidth / 2 + cur.clientWidth / 2;
}

// ===== Tabs =====
const TABS = [["today", "Heute", "sun"], ["route", "Route", "route"], ["sos", "Umplanen", "sos"], ["spots", "Plätze", "pin"], ["more", "Mehr", "more"]];
$("#tabs").innerHTML = TABS.map(([v, t, ic]) => `<button data-v="${v}"${v === "sos" ? ' class="sos"' : ""}>${icon(ic)}<span>${t}</span></button>`).join("");
$$("#tabs button").forEach(b => b.onclick = () => render(b.dataset.v));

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
  if (D.sea) {
    h = `<div class="card hero"><div class="k">Auf See · ${esc(F.name)}</div><h2>Ankunft ${esc(F.arrPort)} ca. ${esc(F.arrTime)} Uhr</h2>
     <p class="note" style="margin:6px 0 0">Danach: ${esc(s ? s.n : "")}</p>${s ? chipsFor(s).replace('class="chips"', 'class="chips" style="margin-top:6px"') : ""}${navBtns(s)}
     <div class="btns"><button class="btn w" data-spot="${esc(s ? s.id : "")}" data-al="${toAl}">${icon("info")} Platz, Fotos, Satellit</button></div></div>`;
  } else {
    h = `<div class="card hero"><div class="k">Ziel heute · von ${esc(prev ? (SHORT[prev.id] || prev.n) : SHORT.muc)}</div><h2>${esc(s ? s.n : D.to)}</h2>
     <div class="kpis"><div><b>${km(P.km)}</b><span>Fahrt</span></div><div><b>${hrs(P.km / ST.settings.speed)}</b><span>bei ${ST.settings.speed} km/h</span></div>${D.work ? `<div><b>${D.work} h</b><span>Arbeit</span></div>` : ""}</div>
     <div class="chips">${isFixDay(i) ? `<span class="chip c-fix">Fixpunkt</span>` : ""}${P.changed ? `<span class="chip c-teil">umgeplant</span>` : ""}${G.light ? `<span class="chip">${esc(G.light)}</span>` : ""}</div>
     ${s ? chipsFor(s).replace('class="chips"', 'class="chips" style="margin-top:6px"') : ""}
     ${s && s.warn ? `<div class="warn">${esc(s.warn)}</div>` : ""}${D.ferry ? ferryBox() : ""}
     ${navBtns(s)}
     <div class="btns"><button class="btn w" data-spot="${esc(s ? s.id : "")}" data-al="${toAl}">${icon("info")} Platz, Fotos, Satellit</button></div></div>
     <button class="btn p" id="goSos" style="width:100%;margin-bottom:4px">${icon("sos")} Ziel heute nicht erreichbar?</button>`;
  }
  h += `<div class="sec">Reiseführer</div><div class="card">${G.sec.map((x, k) => `<h4 style="font-size:16px;margin:${k ? 16 : 0}px 0 4px">${esc(x.h)}</h4>${clampP(x.t)}`).join("")}${D.txt || D.note ? `<h4 style="font-size:16px;margin:16px 0 4px">Hinweise für den Tag</h4>${clampP([D.note, D.txt].filter(Boolean).join(" "))}` : ""}</div>`;
  const sg = sightsBetween(fromAl, toAl);
  if (sg.length) h += `<div class="sec">Unterwegs ansehen</div><div class="list">${sg.map(a => row({ ic: "star", icc: ST.must[a.id] ? "y" : "", t: esc(a.n), s: esc([a.det > 2 ? `+${Math.round(a.det)} km Umweg` : "am Weg", `ca. ${a.hrs} h`, ST.must[a.id] ? "Muss-Stopp" : ""].filter(Boolean).join(" · ")), attr: `data-sight="${a.id}"` })).join("")}</div>`;
  if (!D.sea) {
    const sv = legSvc(fromAl, toAl);
    h += `<div class="sec">Wasser und Entsorgung auf der Etappe</div><div class="list">${sv.length ? sv.map(x => row({ ic: "drop", t: esc(x.n), s: svcShort(x), r: x.al >= toAl - 2 ? "Ziel" : x.al <= fromAl + 2 ? "Start" : "km " + Math.round(x.al - fromAl), attr: `data-spot="${esc(x.id)}" data-al="${x.al}"` })).join("") : `<div class="li"><span class="tx note">Keine bekannte Station – vorher auffüllen.</span></div>`}</div>`;
  }
  if (s && s.t !== "home" && !D.ferry) {
    const seen = new Set([s.id]);
    const alts = aheadSpots(PLACED, s.al - 60, 120, ST.settings.maxOff).filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 5);
    if (alts.length) h += `<div class="sec">Ausweichplätze rund ums Ziel</div><div class="list">${alts.map(x => row({ ic: "bed", t: esc(x.n), s: spotSub(x), r: x.al < s.al ? `−${Math.round(s.al - x.al)} km` : `+${Math.round(x.al - s.al)} km`, attr: `data-spot="${esc(x.id)}" data-al="${x.al}"` })).join("")}</div>`;
  }
  $("#v-today").innerHTML = h;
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
  let h = `<div class="card">${chipsFor(s)}${s.note ? `<p style="margin:10px 0 0">${esc(s.note)}</p>` : ""}${s.warn ? `<div class="warn">${esc(s.warn)}</div>` : ""}
   ${s.lage ? `<h4 style="margin:14px 0 4px">Lage</h4>${clampP(s.lage, 220)}` : ""}${s.altTxt ? `<p class="note">${esc(s.altTxt)}</p>` : ""}
   ${s.svc ? `<h4 style="margin:14px 0 0">Ver- und Entsorgung</h4>${svcBlock(s)}` : ""}
   ${navBtns(s)}<div class="btns">${webBtn(s)}</div>${useRow(s)}${ctx === "sos" ? `<div class="btns"><button class="btn p w" id="stayHere">${icon("bed")} Heute hier übernachten → neu verteilen</button></div>` : ""}</div>
   ${photoCard(s)}<div class="card"><h4 style="margin:0 0 8px">Satellitenbild</h4>${satellite(s)}</div>
   <div class="card small"><div class="k">${s.approx && s.addr ? "Adresse (Koordinate ungefähr)" : "Koordinaten"}</div><div>${s.approx && s.addr ? esc(s.addr) : s.lat.toFixed(5) + ", " + s.lon.toFixed(5)}${!s.approx && s.addr ? " · " + esc(s.addr) : ""}</div>${s.al != null ? `<div class="k" style="margin-top:6px">Routen-km ${Math.round(s.al)}${s.off > 2 ? ` · ${Math.round(s.off)} km abseits der Route` : ""}</div>` : ""}${srcLinks(s.src)}
   ${s.own ? `<button class="btn" id="delOwn" style="margin-top:8px">Eigenen Platz löschen</button>` : ""}</div>`;
  openSheet(s.n, h, () => {
    fillPhotos(s);
    const ub = $("#useBtn"); if (ub) ub.onclick = () => { const i = +$("#useDay").value, D = DAYS[i]; ST.active[D.d] = { id: s.id, spot: s.own || String(s.id).startsWith("osm") ? strip(s) : undefined }; if (DAYS[i + 1] && ST.active[DAYS[i + 1].d]) delete ST.active[DAYS[i + 1].d].km; save(); rebuild(); closeSheet(); render(); toast(`${fmtDate(D.d)}: ${s.n} ist jetzt Etappenziel.`); };
    const b = $("#stayHere"); if (b) b.onclick = () => { closeSheet(); startReplan(s); };
    const d = $("#delOwn"); if (d) d.onclick = () => { ST.own = ST.own.filter(x => x.id !== s.id); save(); rebuild(); closeSheet(); render(); };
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
  if (D.ferry || D.sea) fixRow = `<button class="li" id="fEdit" style="padding:12px 0 0;border:0"><span class="ic n">${icon("ferry")}</span><span class="tx"><span class="tt">${D.ferry ? "Fähre – immer fix" : "Fährankunft – immer fix"}</span><span class="st">${esc(fx ? fx.sub : "")}</span></span>${chev}</button>`;
  else if (i === lastI()) fixRow = `<label class="li" style="padding:14px 0 0;border:0"><span class="tx"><span class="tt">Ankunft zu Hause fest</span><span class="st">Beim Umplanen spätestens am ${fmtDate(D.d)} ankommen.</span></span><span class="sw"><input type="checkbox" id="endSw" ${T().endFixed !== false ? "checked" : ""} aria-label="Ankunft fest"><span></span></span></label>`;
  else if (fx && fx.type === "own") fixRow = `<button class="li" data-fp="${esc(fx.key)}" style="padding:12px 0 0;border:0"><span class="ic y">${icon("flag")}</span><span class="tx"><span class="tt">${esc(fx.title)}</span><span class="st">${esc(fx.sub)}</span></span>${chev}</button>`;
  else fixRow = `<label class="li" style="padding:14px 0 0;border:0"><span class="tx"><span class="tt">Fixpunkt</span><span class="st">Am ${fmtDate(D.d)} auf jeden Fall in „${esc(s ? s.n : "")}“ übernachten${s && s.booked ? " (reserviert)" : ""}.</span></span><span class="sw"><input type="checkbox" id="fixSw" ${s && ST.fixed.includes(s.id) ? "checked" : ""} aria-label="Fixpunkt"><span></span></span></label>`;
  let h = `<div class="card">${D.sea ? "" : `<div class="kpis"><div><b>${km(P.km)}</b><span>Fahrt</span></div><div><b>${hrs(P.km / ST.settings.speed)}</b><span>Fahrzeit</span></div>${D.work ? `<div><b>${D.work} h</b><span>Arbeit</span></div>` : ""}</div>`}${s ? `<p style="margin:8px 0 4px"><b>${esc(s.n)}</b></p>` + chipsFor(s) : ""}
  ${fixRow}${navBtns(s)}<div class="btns"><button class="btn w" data-spot="${esc(s ? s.id : "")}" data-al="${s ? s.al : ""}">${icon("info")} Platz, Fotos, Satellit</button></div>
  <button class="li" id="dCfg" style="padding:12px 0 0;border:0"><span class="ic">${icon("gear")}</span><span class="tx"><span class="tt">Einstellungen für diesen Tag</span><span class="st">${esc(dayCfgText(i))}</span></span>${chev}</button></div>`;
  if (!D.ferry && !D.sea && i !== lastI()) h += `<div class="sec">Anderen Übernachtungsplatz wählen</div><div class="list" id="swapList">${swapRows(i, s)}</div>`;
  if (sg.length) h += `<div class="sec">Unterwegs und Abstecher</div><div class="list">${sg.map(a => `<label class="li"><span class="ic ${ST.must[a.id] ? "y" : ""}">${icon("star")}</span><span class="tx"><span class="tt">${esc(a.n)}</span><span class="st">${esc([a.det > 2 ? `+${Math.round(a.det)} km` : "am Weg", `ca. ${a.hrs} h`].join(" · "))} · Muss-Stopp</span></span><span class="sw"><input type="checkbox" data-mustsw="${a.id}" ${ST.must[a.id] ? "checked" : ""} aria-label="Muss-Stopp ${esc(a.n)}"><span></span></span></label>`).join("")}</div>`;
  h += `<div class="sec">Reiseführer</div><div class="card">${G.sec.map((x, k) => `<h4 style="font-size:16px;margin:${k ? 16 : 0}px 0 4px">${esc(x.h)}</h4>${clampP(x.t)}`).join("")}${D.txt || D.note ? `<h4 style="font-size:16px;margin:16px 0 4px">Hinweise für den Tag</h4>${clampP([D.note, D.txt].filter(Boolean).join(" "))}` : ""}</div>`;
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
      if (id === D.to) delete ST.active[D.d]; else ST.active[D.d] = { id, spot: sp && (sp.own || String(sp.id).startsWith("osm")) ? strip(sp) : undefined };
      if (DAYS[i + 1] && ST.active[DAYS[i + 1].d]) delete ST.active[DAYS[i + 1].d].km;
      rebuild();
      save(); closeSheet(); render(); toast(`Tag ${i + 1}: ${sp ? sp.n : id}`);
    });
  });
}
function dayCfgText(i) { const D = DAYS[i], S = ST.settings; return [`Limit ${dayBudget(i, S)} km${D.lim != null ? " (eigenes)" : ""}`, D.dep ? "ab " + D.dep : "", D.arr ? "bis " + D.arr : "", D.work ? D.work + " h Arbeit" : ""].filter(Boolean).join(" · "); }
function swapRows(i, cur) {
  const base = cur ? cur.al : ROUTE_C.stopAlong[DAYS[i].to]; const seen = new Set();
  const L = PLACED.filter(x => x.t !== "port" && x.t !== "svc" && x.t !== "home" && x.win !== "nein" && Math.abs(x.al - base) <= 40 && x.off <= ST.settings.maxOff && (!cur || x.id !== cur.id)).sort((p, q) => Math.abs(p.al - base) - Math.abs(q.al - base)).filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 8);
  if (!L.length) return `<div class="li note">Keine Alternativen im Umkreis von 40 km.</div>`;
  return L.map(x => `<div class="li"><span class="ic">${icon("bed")}</span><button class="tx" style="text-align:left" data-spot="${esc(x.id)}" data-al="${x.al}"><span class="tt">${esc(x.n)}${x.id === DAYS[i].to ? " (vorgeschlagen)" : ""}</span><span class="st">${spotSub(x)} · ${x.al < base ? Math.round(base - x.al) + " km früher" : Math.round(x.al - base) + " km weiter"}</span></button><button class="btn p" style="min-height:40px;padding:6px 12px" data-pick="${esc(x.id)}" data-al="${x.al}">Wählen</button></div>`).join("");
}
function strip(s) { const o = Object.assign({}, s); delete o.alts; return o; }

// ===== Route =====
function phaseOf(i) {
  const fi = DAYS.findIndex(d => d.ferry); if (i > fi) return "Rückreise";
  const s = planDay(i).spot, c = s && s.c;
  return c === "SE" ? "Schweden" : c === "FI" ? "Finnland" : "Deutschland und Dänemark";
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
    const bud = dayBudget(i, ST.settings), over = !D.seaMid && P.km > bud + 1 && !(D.sea && D.lim == null);
    const flags = [D.sea && D.lim == null ? "auf See" : km(P.km), over ? `über Limit (${bud} km)` : "", D.dep || D.arr ? `${D.dep || "…"}–${D.arr || "…"} Uhr` : "", D.work ? D.work + " h Arbeit" : "", sh ? "Dusche" : gap >= 2 && !D.sea ? `${gap} Tage ohne Dusche` : "", P.changed ? "geändert" : P.auto ? "neu verteilt" : "", ST.dayCfg[D.d] ? "eigene Einstellung" : ""].filter(Boolean).join(" · ");
    h += row({ ic: D.ferry || D.sea ? "ferry" : i === lastI() ? "home" : "bed", icc: isFixDay(i) ? "y" : "", t: `${esc(fmtDate(D.d))} · ${esc(shortName(i))}`, s: `${esc(s ? s.n : "")}<br>${esc(flags)}`, attr: `data-day="${i}"` });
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
    $("#tSave").onclick = () => {
      const v = { startName: $("#tsN").value.trim() || "Start", startLat: num($("#tsLa").value), startLon: num($("#tsLo").value), startDate: $("#tsD").value, startTime: $("#tsT").value, endName: $("#teN").value.trim() || "Ziel", endLat: num($("#teLa").value), endLon: num($("#teLo").value), endDate: $("#teD").value, endTime: $("#teT").value, endFixed: $("#teF").checked, startAddr: $("#tsAd").value.trim(), endAddr: $("#teAd").value.trim() };
      if (![v.startLat, v.startLon, v.endLat, v.endLon].every(isFinite)) { toast("Koordinaten prüfen."); return; }
      if (!v.startDate || !v.endDate || v.endDate < v.startDate) { toast("Daten prüfen: Ankunft muss nach dem Start liegen."); return; }
      const F = TRIP.ferry; if (F.date < v.startDate || F.date >= v.endDate) { toast(`Die Fähre (${fmtDate(F.date)}) liegt nicht zwischen Start und Ankunft.`); return; }
      const old = T();
      if (old.startLat !== v.startLat || old.startLon !== v.startLon) delete ST.geo[FIRST_LEG];
      if (old.endLat !== v.endLat || old.endLon !== v.endLon) delete ST.geo["home"];
      ST.trip = v;
      ST.settings = { freeKm: +$("#sF").value || 650, workKm: +$("#sW").value || 400, ferryKm: S.ferryKm, speed: +$("#sS").value || 75, maxOff: +$("#sO").value || 20 };
      save(); rebuild(); closeSheet(); render("route"); toast(AUTO_WARN.length ? "Gespeichert – bitte Hinweise unter Route prüfen." : "Reise gespeichert.");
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
