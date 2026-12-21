// ===== Rechenkern: Route, Projektion, Notfallsuche, Neuplanung (kein DOM) =====

const R_EARTH = 6371;
function hav(a, b) { // [lat,lon] -> km
  const toR = Math.PI / 180;
  const dLa = (b[0] - a[0]) * toR, dLo = (b[1] - a[1]) * toR;
  const s = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLo / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

// Route aus Stützpunkten (oder geladener Straßengeometrie) bauen.
// Jede Etappe wird auf die km-Angabe der Tagesetappe kalibriert -> "along" = Straßen-km ab Start.
// Fährstrecken (Tag mit sea:true) zählen nicht als Fahrstrecke.
// legGeo: optional { stopId: [[lat,lon],...] } echte Geometrie je Etappe (Ende = stopId)
function buildRoute(legGeo) {
  const legs = []; // {from,to,pts:[[la,lo]], km}
  let cur = null, pts = [];
  for (const p of ROUTE) {
    if (!cur) { cur = p[2]; pts = [[p[0], p[1]]]; continue; }
    pts.push([p[0], p[1]]);
    if (p[2]) { legs.push({ from: cur, to: p[2], pts }); cur = p[2]; pts = [[p[0], p[1]]]; }
  }

  const out = []; // flat points {la,lo,al}
  const stopAlong = { muc: 0 };
  let base = 0;
  for (const L of legs) {
    let g = (legGeo && legGeo[L.to] && legGeo[L.to].length > 1) ? legGeo[L.to] : L.pts;
    let raw = 0; const cum = [0];
    for (let i = 1; i < g.length; i++) { raw += hav(g[i - 1], g[i]); cum.push(raw); }
    const planKm = LEGKM[L.to] != null ? LEGKM[L.to] : raw;
    const f = raw > 0 ? planKm / raw : 1;
    L.sea = !!LEGSEA[L.to];
    for (let i = (out.length ? 1 : 0); i < g.length; i++) out.push({ la: g[i][0], lo: g[i][1], al: base + cum[i] * f, sea: L.sea && i > 0 });
    base += planKm; stopAlong[L.to] = base;
  }
  return { pts: out, stopAlong, total: base, legs };
}

// Punkt auf Route projizieren -> {al, off(km), seg}
// near: bevorzugter along-Wert (bei Routenabschnitten, die sich wiederholen)
function project(route, lat, lon, near) {
  const P = route.pts; let best = null;
  const kx = Math.cos(lat * Math.PI / 180) * 111.32, ky = 110.57;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]; if (b.sea) continue;
    const ax = (a.lo - lon) * kx, ay = (a.la - lat) * ky, bx = (b.lo - lon) * kx, by = (b.la - lat) * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? -(ax * dx + ay * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py);
    const al = a.al + t * (b.al - a.al);
    const score = d + (near != null ? Math.abs(al - near) * 0.02 : 0);
    if (!best || score < best.score) best = { al, off: d, seg: i, score };
  }
  return best;
}

function routeBoxes(P) {
  const out = [];
  for (let i = 1; i < P.length; i += 50) {
    const z = Math.min(P.length, i + 50), b = { i, z, a0: 90, a1: -90, o0: 180, o1: -180 };
    for (let k = i - 1; k < z; k++) { b.a0 = Math.min(b.a0, P[k].la); b.a1 = Math.max(b.a1, P[k].la); b.o0 = Math.min(b.o0, P[k].lo); b.o1 = Math.max(b.o1, P[k].lo); }
    out.push(b);
  }
  return out;
}

// Alle Stellen, an denen die Route nahe an einem Punkt vorbeiführt (Hin- und Rückweg getrennt)
function projectAll(route, lat, lon, maxOff) {
  maxOff = maxOff == null ? 30 : maxOff;
  const P = route.pts, hits = []; let best = null;
  const kx = Math.cos(lat * Math.PI / 180) * 111.32, ky = 110.57;
  const B = route.boxes || (route.boxes = routeBoxes(P)); // weit entfernte Abschnitte überspringen (gleiches Ergebnis, viel schneller)
  for (const x of B) {
   const ex = Math.max(0, x.o0 - lon, lon - x.o1) * kx, ey = Math.max(0, x.a0 - lat, lat - x.a1) * ky, min = Math.hypot(ex, ey);
   if (best && min > maxOff && min >= best.off) continue;
   for (let i = x.i; i < x.z; i++) {
    const a = P[i - 1], b = P[i]; if (b.sea) continue;
    const ax = (a.lo - lon) * kx, ay = (a.la - lat) * ky, bx = (b.lo - lon) * kx, by = (b.la - lat) * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? -(ax * dx + ay * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py), al = a.al + t * (b.al - a.al);
    if (!best || d < best.off) best = { al, off: d };
    if (d <= maxOff) hits.push({ al, off: d });
   }
  }
  if (!hits.length) return [best];
  hits.sort((p, q) => p.al - q.al);
  const out = []; let cl = null, last = -1e9;
  for (const h of hits) { if (h.al - last > 60) { cl = h; out.push(cl); } else if (h.off < cl.off) { out[out.length - 1] = cl = h; } last = h.al; }
  return out;
}

// Alle Plätze (kuratiert + OSM + eigene) mit along/off versehen; ein Platz kann auf Hin- und Rückweg je einmal auftauchen
function placeSpots(route, spots) {
  const out = [];
  spots.forEach(s => {
    const near = route.stopAlong[s.id];
    if (near != null && s.id !== "muc") { out.push(Object.assign({}, s, { al: near, off: 0 })); return; }
    projectAll(route, s.lat, s.lon, 30).forEach(p => out.push(Object.assign({}, s, { al: p.al, off: p.off })));
  });
  return out;
}
// Passende Platzierung eines Platzes ab einer Position wählen
function pickPlaced(placed, id, minAl) {
  const L = placed.filter(s => s.id === id); if (!L.length) return null;
  const f = L.filter(s => s.al >= minAl - 1).sort((a, b) => a.al - b.al);
  return f[0] || L[L.length - 1];
}
// Erste Stelle eines Ziels (Sehenswürdigkeit) ab Position x
function alFrom(route, lat, lon, x) {
  const L = projectAll(route, lat, lon, 40); const f = L.filter(p => p.al >= x - 0.5);
  return (f[0] || L[L.length - 1]).al;
}

// Notfall: Plätze in den nächsten maxKm ab Position (nach vorne entlang der Route)
function aheadSpots(placed, pos, maxKm, maxOff, opts) {
  opts = opts || {};
  return placed
    .filter(s => s.t !== "port" && s.t !== "svc" && s.al > pos - 3 && s.al <= pos + maxKm && s.off <= maxOff && (opts.showClosed || s.win !== "nein"))
    .map(s => Object.assign({}, s, { dist: Math.max(0, s.al - pos) + s.off * 1.3 }))
    .sort((a, b) => a.dist - b.dist);
}

// Tageslimit
// Tageslimit: eigenes Limit des Tages > Standard; mit Abfahrts- und Ankunftszeit zusätzlich durch die Fahrzeit begrenzt (10 % Pausen)
const toMin = t => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(t || "").trim()); return m ? +m[1] * 60 + +m[2] : null; };
function dayWindowKm(D, S) {
  const a = toMin(D.dep), b = toMin(D.arr); if (a == null || b == null) return null;
  let h = (b - a) / 60; if (h <= 0) h += 24; return Math.round(h * 0.9 * S.speed);
}
function dayBudget(i, S) {
  const D = DAYS[i];
  let b = D.lim != null ? D.lim : (D.ferry || D.sea) ? S.ferryKm : D.work > 0 ? S.workKm : S.freeKm;
  const w = dayWindowKm(D, S); if (w != null) b = Math.min(b, w);
  return Math.max(0, b);
}

function addDays(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
function dayIndex(iso) { return DAYS.findIndex(d => d.d === iso); }

// Neuplanung: beste Abfolge von Übernachtungen bis zum jeweils nächsten Fixpunkt (alle Tage zusammen betrachtet).
// start: {al, day, spot} = Übernachtung am Abend von Tag-Index `day` (day=-1 -> Start der Reise)
// anchors: [{i, id, al?}] – an Tag i muss in Platz id übernachtet werden (Fähren, Reservierungen, Termine, Ziel)
// mustSights: Muss-Stopps; Zeit (hrs*speed) plus Umweg-km (det) gehen vom Tageslimit ab
// mode: "even" (gleichmäßig) | "catch" (möglichst schnell wieder auf die bisherigen Plätze)
// plan: optional { orig: {i: Platz-ID}, km: {i: km} } = bisheriger Plan. Ohne plan gilt die Tagesvorlage.
function replan(route, placed, start, S, anchorList, mustSights, mode, lastShowerDay, plan) {
  plan = plan || { orig: {}, km: {} };
  const res = { days: [], warn: [], ok: true }, speed = S.speed, MAXOFF = Math.max(40, S.maxOff);
  const anchors = []; let ap = start.al;
  (anchorList || []).filter(a => a.i > start.day).sort((a, b) => a.i - b.i).forEach(a => {
    const p = pickPlaced(placed, a.id, ap), al = a.al != null ? a.al : p ? p.al : route.stopAlong[a.id];
    if (al == null) return; anchors.push({ i: a.i, al, id: a.id }); ap = al;
  });
  const sightsL = (mustSights || []).map(a => ({ a, al: a.alHint != null && a.alHint >= start.al - 0.5 ? a.alHint : alFrom(route, a.lat, a.lon, start.al), km: a.hrs * speed + (a.det || 0) }));
  // Zeitbedarf für Sehenswürdigkeiten im Abschnitt (x0, x1], ausgenommen Aktivitäten direkt am Fixpunkt
  const sightKm = (x0, x1, anchorAl) => sightsL.filter(z => z.al > x0 + 0.5 && z.al <= x1 + 0.5 && Math.abs(z.al - anchorAl) > 5).reduce((t, z) => t + z.km, 0);
  let pos = start.al, here = start.spot || null, i = start.day + 1;
  let ago = lastShowerDay == null ? 0 : Math.min(3, start.day - lastShowerDay);
  for (const A of anchors) {
    if (A.i < i) continue;
    if (pos > A.al + 5) res.warn.push(`„${spotName(A.id)}“ liegt ${Math.round(pos - A.al)} km hinter euch, dafür müsstet ihr zurückfahren.`);
    const days = []; for (let k = i; k <= A.i; k++) days.push(k);
    const bud = days.map(k => dayBudget(k, S)), sumB = bud.reduce((x, y) => x + y, 0) || 1, total = Math.max(0, A.al - pos) + sightKm(pos, A.al, A.al);
    const end = Object.assign({}, placed.filter(s => s.id === A.id).sort((x, y) => Math.abs(x.al - A.al) - Math.abs(y.al - A.al))[0] || { id: A.id, n: spotName(A.id), off: 0, t: "frei", win: "ja", sh: null }, { al: A.al });
    const orig = days.map(k => plan.orig[k] || DAYS[k].to), oal = orig.map(id => { const p = id && pickPlaced(placed, id, pos); return p ? p.al : route.stopAlong[id]; });
    const C0 = placed.filter(s => !(s.t === "port" || s.t === "svc" || s.t === "home" || s.win === "nein" || s.off > MAXOFF || s.al <= pos + 0.5 || s.al >= A.al - 0.5));
    // Nach dem Laden der OpenStreetMap-Plätze sind es Tausende: je Abschnitt von 15 km nur die besten in Betracht ziehen
    const fit = s => (s.off || 0) + ({ ja: 0, teil: 10, unklar: 40 }[s.win] || 0) + (s.sh === true ? 0 : 15) + (s.t === "frei" ? 15 : 0) + (String(s.id).startsWith("osm") ? 10 : 0) - (s.own ? 10 : 0);
    const keepAll = C0.length <= 120, box = new Map(), C = keepAll ? C0 : [];
    if (!keepAll) C0.slice().sort((x, y) => fit(x) - fit(y)).forEach(s => { const b = Math.floor(s.al / 15), n = box.get(b) || 0; if (orig.includes(s.id) || !String(s.id).startsWith("osm") || n < 2) { C.push(s); box.set(b, n + 1); } });
    const S0 = here ? Object.assign({}, here, { al: pos, off: 0 }) : { al: pos, off: 0, none: true }; // "hier bleiben"
    const P = [S0, ...C], drive = (p, q) => q === p ? 0 : Math.abs(q.al - p.al) + (q.off || 0), load = (p, q) => drive(p, q) + (q === p ? 0 : sightKm(p.al, q.al, A.al));
    const limit = (d, q) => Math.max(bud[d], q.id === orig[d] ? (plan.km[days[d]] || 0) + 30 : 0) + 5;
    const price = (d, p, q, ag) => {
      const l = load(p, q), over = l - limit(d, q); let c = over > 0 ? 500 + over * 15 : 0;
      if (q === end) return c;
      if (mode === "catch") c += q.id === orig[d] ? -160 : oal[d] != null ? Math.min(150, Math.abs(q.al - oal[d]) * 0.25) : 0;
      else c += Math.abs(l - total * bud[d] / sumB) * 0.6 - (q.id === orig[d] ? 25 : 0);
      if (q === p) c += 60;
      c += (q.off || 0) + (q.off > S.maxOff ? 40 : 0) + ({ ja: 0, teil: 10, unklar: 40 }[q.win] || 0) + (q.t === "frei" ? 15 : 0) + (String(q.id).startsWith("osm") ? 10 : 0) - (q.own ? 10 : 0) + (ag >= 2 ? 25 * (ag - 1) : 0);
      return c;
    };
    // Zustand: Platz × Tage ohne Dusche
    let L = new Map([["0|" + ago, { c: 0, p: 0, ag: ago, prev: null }]]);
    days.forEach((k, d) => {
      const N = new Map(), fin = k === A.i;
      L.forEach(s => {
        const p = P[s.p];
        (fin ? [-1] : P.keys()).forEach(j => {
          const q = j < 0 ? end : P[j]; if (q.none || (j >= 0 && q !== p && q.al <= p.al + 0.5)) return;
          const ag = q.sh === true ? 0 : Math.min(3, s.ag + 1), c = s.c + price(d, p, q, ag), key = j + "|" + ag, o = N.get(key);
          if (!o || c < o.c) N.set(key, { c, p: j, ag, prev: s });
        });
      });
      if (!N.size) { // nichts bekannt und kein Platz zum Bleiben: Stelle auf der Strecke
        const x = Math.min(A.al - 1, pos + Math.min(bud[d], total)), g = pointAt(route, x);
        P.push({ id: "free_" + Math.round(x), n: "Kein bekannter Platz – vor Ort suchen", t: "frei", al: x, off: 0, lat: g[0], lon: g[1], win: "unklar", sh: null, gen: true });
        L.forEach(s => N.set(P.length - 1 + "|1", { c: s.c + 1000, p: P.length - 1, ag: 1, prev: s }));
      }
      L = N;
    });
    let z = [...L.values()].sort((x, y) => x.c - y.c)[0]; const path = []; for (; z && z.prev; z = z.prev) path.unshift(z);
    path.forEach((st, d) => {
      const k = days[d], D = DAYS[k], q = st.p < 0 ? end : P[st.p], from = d ? P[path[d - 1].p] : S0, km = drive(from, q), l = load(from, q), over = l > limit(d, q);
      if (q.gen) res.warn.push(`${fmtDate(D.d)}: In Reichweite ist kein Platz bekannt. Offline-Daten laden oder einen eigenen Platz eintragen.`);
      else if (over) { res.ok = false; res.warn.push(`${fmtDate(D.d)}: ${Math.round(l)} km bis „${q.n}“${l - km > 5 ? " (mit Muss-Stopps)" : ""}, das Limit sind ${Math.round(bud[d])} km.`); }
      else if (q.off > S.maxOff && q !== end) res.warn.push(`${fmtDate(D.d)}: „${q.n}“ liegt ${Math.round(q.off)} km neben der Route.`);
      res.days.push({ i: k, d: D.d, over, from: from.al, to: q.al, km: Math.round(km), hrs: km / speed, spot: Object.assign({}, q), budget: bud[d], sights: sightsL.filter(y => y.al > from.al + 0.5 && y.al <= q.al + 0.5).map(y => y.a.n), work: D.work, noShower: st.ag >= 2, orig: orig[d] });
    });
    ago = path.length ? path[path.length - 1].ag : ago; pos = A.al; here = end; i = A.i + 1;
  }
  return res;
}

function pointAt(route, al) {
  const P = route.pts;
  for (let i = 1; i < P.length; i++) if (P[i].al >= al) {
    const a = P[i - 1], b = P[i], t = (al - a.al) / Math.max(1e-9, b.al - a.al);
    return [a.la + t * (b.la - a.la), a.lo + t * (b.lo - a.lo)];
  }
  const l = P[P.length - 1]; return [l.la, l.lo];
}

function spotName(id) { const s = SPOTS.find(x => x.id === id); return s ? s.n : id; }
function fmtDate(iso) { const d = new Date(iso + "T12:00:00"); return d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }); }

if (typeof module !== "undefined") module.exports = { hav, buildRoute, project, projectAll, placeSpots, pickPlaced, aheadSpots, replan, dayBudget, pointAt, addDays, dayIndex };
