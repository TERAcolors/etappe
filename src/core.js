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

// Alle Stellen, an denen die Route nahe an einem Punkt vorbeiführt (Hin- und Rückweg getrennt)
function projectAll(route, lat, lon, maxOff) {
  maxOff = maxOff == null ? 30 : maxOff;
  const P = route.pts, hits = []; let best = null;
  const kx = Math.cos(lat * Math.PI / 180) * 111.32, ky = 110.57;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]; if (b.sea) continue;
    const ax = (a.lo - lon) * kx, ay = (a.la - lat) * ky, bx = (b.lo - lon) * kx, by = (b.la - lat) * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? -(ax * dx + ay * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py), al = a.al + t * (b.al - a.al);
    if (!best || d < best.off) best = { al, off: d };
    if (d <= maxOff) hits.push({ al, off: d });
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

// Bewertung eines Übernachtungsplatzes
function spotScore(s, ideal, needShower, origId) {
  let sc = Math.abs(s.al - ideal) + s.off * 2;
  if (s.id === origId) sc -= 60;
  if (s.win === "ja") sc -= 15; else if (s.win === "teil") sc -= 5; else if (s.win === "unklar") sc += 25;
  if (needShower) { if (s.sh === true) sc -= 45; else if (s.sh === null) sc -= 5; else sc += 30; }
  if (s.t === "camp") sc -= 3;
  if (s.t === "frei") sc += 8;
  if (s.src && s.src[0] === "osm") sc += 10;
  if (s.own) sc -= 10;
  return sc;
}

// Neuplanung.
// start: {al, day} = Übernachtung am Abend von Tag-Index `day` (day=-1 -> Start)
// anchors: [{i, id}] – an Tag i muss in Platz id übernachtet werden (Fähren, Reservierungen, Termine, Ziel)
// mustSights: Muss-Stopps; Zeit (hrs*speed) plus Umweg-km (det) gehen vom Tageslimit ab
// mode: "even" (gleichmäßig) | "catch" (möglichst schnell wieder auf die bisherigen Plätze)
function replan(route, placed, start, S, anchorList, mustSights, mode, lastShowerDay) {
  const res = { days: [], warn: [], ok: true };
  const anchors = []; let ap = start.al;
  (anchorList || []).filter(a => a.i > start.day).sort((a, b) => a.i - b.i).forEach(a => {
    const p = pickPlaced(placed, a.id, ap); const al = p ? p.al : route.stopAlong[a.id];
    if (al == null) return; anchors.push({ i: a.i, al, id: a.id }); ap = al;
  });
  const speed = S.speed;
  const sightsL = (mustSights || []).map(a => ({ a, al: a.alHint != null && a.alHint >= start.al - 0.5 ? a.alHint : alFrom(route, a.lat, a.lon, start.al), km: a.hrs * speed + (a.det || 0) }));
  // Zeitbedarf für Sehenswürdigkeiten im Abschnitt (x0, x1], ausgenommen Aktivitäten direkt am Anker
  const sightKm = (x0, x1, anchorAl) => sightsL.filter(z => z.al > x0 + 0.5 && z.al <= x1 + 0.5 && Math.abs(z.al - anchorAl) > 5).reduce((t, z) => t + z.km, 0);
  let pos = start.al, i = start.day + 1;
  let showerAgo = lastShowerDay == null ? 0 : (start.day - lastShowerDay);
  for (const A of anchors) {
    if (pos > A.al + 1) res.warn.push(`Ihr seid schon über „${spotName(A.id)}“ hinaus.`);
    while (i <= A.i) {
      const D = DAYS[i];
      const bud = dayBudget(i, S);
      const R = Math.max(0, A.al - pos);
      const Reff = R + sightKm(pos, A.al, A.al);            // Gesamtaufwand bis Anker
      let restBudget = 0; for (let k = i + 1; k <= A.i; k++) restBudget += dayBudget(k, S);
      const need = Math.max(0, Reff - restBudget);           // so viel muss heute mindestens weg
      const cons = x => Math.max(0, x - pos) + sightKm(pos, x, A.al); // Tagesaufwand bis Punkt x
      let chosen;
      if (i === A.i) {
        chosen = pickPlaced(placed, A.id, pos) || { id: A.id, n: spotName(A.id), al: A.al, off: 0, t: "frei", win: "ja", sh: null };
        const c = cons(A.al);
        if (c > bud + 1) { res.ok = false; res.warn.push(`${fmtDate(D.d)}: ${Math.round(c)} km Aufwand nötig, Limit ${bud} km – „${spotName(A.id)}“ so nicht erreichbar.`); }
      } else {
        const orig = D.to, origAl = route.stopAlong[orig];
        let idealC;
        if (mode === "catch" && origAl != null && origAl > pos) idealC = Math.max(cons(origAl), need);
        else { let sumB = 0; for (let k = i; k <= A.i; k++) sumB += dayBudget(k, S); idealC = Math.max(Reff * bud / sumB, need); }
        idealC = Math.min(idealC, bud);
        if (need > bud + 1) { res.ok = false; res.warn.push(`${fmtDate(D.d)}: Es fehlen ${Math.round(need - bud)} km, um „${spotName(A.id)}“ rechtzeitig zu erreichen.`); }
        const needSh = showerAgo >= 1;
        const cands = placed.filter(s => {
          if (s.t === "port" || s.t === "svc" || s.win === "nein" || s.off > S.maxOff || s.al <= pos + 0.5 || s.al >= A.al - 0.5) return false;
          const c = cons(s.al) + s.off;
          return c <= bud + 1 && c >= Math.min(need, bud) - 2;
        });
        if (R < 1) {
          chosen = { id: "stay", n: "Hier bleiben (Ziel schon erreicht)", t: "frei", al: pos, off: 0, win: "ja", sh: null };
        } else if (cands.length) {
          const sc = s => spotScore(Object.assign({}, s, { al: cons(s.al) }), idealC, needSh, orig);
          cands.sort((a, b) => sc(a) - sc(b));
          chosen = Object.assign({}, cands[0], { alts: cands.slice(1, 4) });
        } else {
          // ideal-Punkt in km zurückrechnen (grob: Sehenswürdigkeiten ignorieren)
          const x = Math.min(A.al - 1, pos + idealC);
          const p = pointAt(route, x);
          chosen = { id: "free_" + Math.round(x), n: "Kein recherchierter Platz – Parkplatz/Stellplatz vor Ort suchen", t: "frei", al: x, off: 0, lat: p[0], lon: p[1], win: "unklar", sh: false, gen: true };
          res.warn.push(`${fmtDate(D.d)}: Im passenden Bereich kein Platz in der Liste – Offline-Daten laden oder eigenen Platz eintragen.`);
        }
      }
      const km = Math.max(0, chosen.al - pos) + (chosen.off || 0);
      const sightsDone = sightsL.filter(z => z.al > pos + 0.5 && z.al <= chosen.al + 0.5).map(z => z.a.n);
      const sh = chosen.sh === true;
      res.days.push({ i, d: D.d, over: km > bud + 1, from: pos, to: chosen.al, km: Math.round(km), hrs: km / speed, spot: chosen, budget: bud, sights: sightsDone, work: D.work, noShower: showerAgo >= 1 && !sh, orig: D.to });
      showerAgo = sh ? 0 : showerAgo + 1;
      pos = chosen.al; i++;
    }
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
