// ===== Übersichtskarte: schematisch, komplett offline (Umrisse aus src/geo.js) =====
// Rechnet in km um die Mitte der Reise (flächentreue Azimutalprojektion); MAP.k = Pixel je km.
const MAP_LAND = [["DE", "Deutschland", 51.3, 9.6], ["DK", "Dänemark", 56.1, 9.1], ["SE", "Schweden", 62.6, 15.3], ["NO", "Norwegen", 61.3, 8.6], ["FI", "Finnland", 63.3, 27.2], ["PL", "Polen", 52.2, 19.3], ["EE", "Estland", 58.7, 25.6], ["LV", "Lettland", 56.9, 25.6], ["LT", "Litauen", 55.4, 23.8], ["AT", "Österreich", 47.4, 14.2], ["CZ", "Tschechien", 49.8, 15.4], ["CH", "Schweiz", 46.8, 8.2], ["IT", "Italien", 43.2, 12.2], ["FR", "Frankreich", 46.8, 2.4], ["ES", "Spanien", 40.1, -3.6], ["PT", "Portugal", 39.6, -8.1], ["NL", "Niederlande", 52.4, 5.7], ["BE", "Belgien", 50.6, 4.6], ["GB", "Großbritannien", 53.2, -1.6], ["IE", "Irland", 53.2, -8], ["IS", "Island", 64.9, -18.6], ["HU", "Ungarn", 47.1, 19.3], ["SK", "Slowakei", 48.7, 19.6], ["SI", "Slowenien", 46, 14.7], ["HR", "Kroatien", 45.4, 16.4], ["", "Belarus", 53.6, 28], ["", "Ukraine", 49.3, 31], ["", "Russland", 58, 34]];
const MAP_CITY = [["Berlin", 52.52, 13.4, 1], ["Hamburg", 53.55, 9.99, 1], ["München", 48.14, 11.58, 1], ["Köln", 50.94, 6.96, 2], ["Frankfurt", 50.11, 8.68, 2], ["Hannover", 52.37, 9.73, 2], ["Leipzig", 51.34, 12.37, 2], ["Nürnberg", 49.45, 11.08, 2], ["Stuttgart", 48.78, 9.18, 2], ["Kassel", 51.31, 9.49, 3], ["Würzburg", 49.79, 9.95, 3], ["Rostock", 54.09, 12.13, 3], ["Bremen", 53.08, 8.8, 3], ["Flensburg", 54.78, 9.44, 3], ["Kopenhagen", 55.68, 12.57, 1], ["Aarhus", 56.16, 10.2, 2], ["Odense", 55.4, 10.39, 3], ["Stockholm", 59.33, 18.07, 1], ["Göteborg", 57.71, 11.97, 1], ["Malmö", 55.6, 13, 2], ["Jönköping", 57.78, 14.16, 3], ["Linköping", 58.41, 15.62, 3], ["Uppsala", 59.86, 17.64, 3], ["Sundsvall", 62.39, 17.31, 2], ["Östersund", 63.18, 14.64, 3], ["Umeå", 63.83, 20.26, 2], ["Luleå", 65.58, 22.15, 2], ["Kiruna", 67.86, 20.23, 2], ["Oslo", 59.91, 10.75, 1], ["Bergen", 60.39, 5.32, 1], ["Stavanger", 58.97, 5.73, 2], ["Trondheim", 63.43, 10.4, 1], ["Bodø", 67.28, 14.4, 2], ["Tromsø", 69.65, 18.96, 1], ["Alta", 69.97, 23.27, 3], ["Narvik", 68.44, 17.43, 3], ["Helsinki", 60.17, 24.94, 1], ["Turku", 60.45, 22.27, 2], ["Tampere", 61.5, 23.76, 2], ["Oulu", 65.01, 25.47, 1], ["Rovaniemi", 66.5, 25.73, 2], ["Kuopio", 62.89, 27.68, 3], ["Vaasa", 63.1, 21.62, 3], ["Joensuu", 62.6, 29.76, 3], ["Tallinn", 59.44, 24.75, 1], ["Riga", 56.95, 24.11, 1], ["Vilnius", 54.69, 25.28, 1], ["St. Petersburg", 59.93, 30.32, 1], ["Warschau", 52.23, 21.01, 1], ["Danzig", 54.35, 18.65, 1], ["Krakau", 50.06, 19.94, 2], ["Prag", 50.08, 14.44, 1], ["Wien", 48.21, 16.37, 1], ["Salzburg", 47.81, 13.04, 2], ["Innsbruck", 47.27, 11.39, 3], ["Budapest", 47.5, 19.04, 1], ["Zürich", 47.37, 8.54, 1], ["Genf", 46.2, 6.14, 2], ["Mailand", 45.46, 9.19, 1], ["Venedig", 45.44, 12.32, 1], ["Florenz", 43.77, 11.26, 2], ["Rom", 41.9, 12.5, 1], ["Neapel", 40.85, 14.27, 1], ["Paris", 48.86, 2.35, 1], ["Lyon", 45.76, 4.84, 1], ["Marseille", 43.3, 5.37, 1], ["Bordeaux", 44.84, -0.58, 1], ["Nantes", 47.22, -1.55, 2], ["Straßburg", 48.57, 7.75, 2], ["Barcelona", 41.39, 2.17, 1], ["Madrid", 40.42, -3.7, 1], ["Valencia", 39.47, -0.38, 2], ["Sevilla", 37.39, -5.98, 1], ["Bilbao", 43.26, -2.93, 2], ["Lissabon", 38.72, -9.14, 1], ["Porto", 41.15, -8.61, 1], ["Amsterdam", 52.37, 4.9, 1], ["Brüssel", 50.85, 4.35, 1], ["London", 51.51, -0.13, 1], ["Edinburgh", 55.95, -3.19, 1], ["Manchester", 53.48, -2.24, 2], ["Dublin", 53.35, -6.26, 1], ["Reykjavík", 64.15, -21.94, 1], ["Zagreb", 45.81, 15.98, 1], ["Split", 43.51, 16.44, 2], ["Ljubljana", 46.06, 14.51, 2]];
let MAP = { k: 0, x: 0, y: 0, key: "", moved: false };

function mapProj(la0, lo0) {
  const R = 6371, r = Math.PI / 180, s0 = Math.sin(la0 * r), c0 = Math.cos(la0 * r);
  return (la, lo) => { const s = Math.sin(la * r), c = Math.cos(la * r), d = (lo - lo0) * r, k = Math.sqrt(2 / Math.max(1e-6, 1 + s0 * s + c0 * c * Math.cos(d))); return [R * k * c * Math.sin(d), -R * k * (c0 * s - s0 * c * Math.cos(d))]; };
}
function geoRing(s) { // Gegenstück zu tools/make-geo.mjs
  const out = []; let i = 0, x = 0, y = 0;
  const n = () => { let r = 0, b = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << b; b += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { x += n(); y += n(); out.push([y / 100, x / 100]); }
  return out;
}
// Punkte der Reise: Start und jede Übernachtung (Tage auf See ohne eigenen Punkt)
function mapStops() {
  const t = T(), L = [{ i: -1, day: 0, la: +t.startLat, lo: +t.startLon, n: SHORT.muc, al: 0 }];
  DAYS.forEach((D, i) => { const P = planDay(i), s = P.spot; if (!s || D.seaMid) return; L.push({ i, day: i, la: s.lat, lo: s.lon, n: shortName(i), al: s.al != null ? s.al : ROUTE_C.stopAlong[D.to], ferry: !!D.ferry }); });
  const e = L[L.length - 1]; e.home = true; if (hav([e.la, e.lo], [L[0].la, L[0].lo]) < 20) { L[0].round = true; e.n = SHORT.muc; }
  return L;
}
function mapInit() { // Grundkarte einmal je Reise berechnen
  const P = ROUTE_C.pts, key = P.length + "|" + Math.round(ROUTE_C.total) + "|" + P[0].la + "|" + P[P.length - 1].la; if (MAP.key === key) return;
  let a = 90, b = -90, c = 180, d = -180; P.forEach(p => { a = Math.min(a, p.la); b = Math.max(b, p.la); c = Math.min(c, p.lo); d = Math.max(d, p.lo); });
  const pr = mapProj((a + b) / 2, (c + d) / 2), on = new Set(SPOTS.map(s => s.c).filter(Boolean)), f = v => v.toFixed(1);
  const land = Object.keys(GEO).map(k => `<path class="${on.has(k) ? "on" : ""}" d="${GEO[k].map(s => "M" + geoRing(s).map(p => pr(p[0], p[1]).map(f).join(" ")).join("L") + "Z").join("")}"/>`).join("");
  const circ = []; for (let lo = -25; lo <= 48; lo++) circ.push(pr(66.563, lo).map(f).join(" "));
  const line = []; let l = null; P.forEach((p, i) => { const q = pr(p.la, p.lo); if (!l || i === P.length - 1 || !!P[i].sea !== l.sea || Math.hypot(q[0] - l.x, q[1] - l.y) > 3) { l = { x: q[0], y: q[1], al: p.al, sea: !!p.sea }; line.push(l); } });
  MAP = { k: 0, x: 0, y: 0, key, moved: false, pr, line, base: `${land}<path class="circ" d="M${circ.join("L")}"/>` };
}
function mapFit(pts, max) {
  const w = MAP.w - 52, h = MAP.h - MAP.pad, X = pts.map(p => p[0]), Y = pts.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  MAP.k = Math.min(max || 1.2, (w - 90) / Math.max(1, x1 - x0), (h - 70) / Math.max(1, y1 - y0)); MAP.x = w / 2 - MAP.k * (x0 + x1) / 2; MAP.y = h / 2 + 6 - MAP.k * (y0 + y1) / 2;
}
const mapAll = () => { MAP.moved = false; mapFit(MAP.line.map(p => [p.x, p.y])); mapDraw(); };
function mapLeg(i) { const a = i > 0 ? legFrom(i) : 0, P = planDay(i), b = P.spot ? P.spot.al : a, L = MAP.line.filter(p => p.al >= Math.min(a, b) - 1 && p.al <= Math.max(a, b) + 1).map(p => [p.x, p.y]); if (P.spot) L.push(MAP.pr(P.spot.lat, P.spot.lon)); if (L.length) { MAP.moved = true; mapFit(L); mapDraw(); } }
function mapZoom(f, cx, cy) { const k = Math.min(6, Math.max(0.08, MAP.k * f)); f = k / MAP.k; if (cx == null) { // Knöpfe zoomen auf das gewählte Ziel, wenn es zu sehen ist
    const s = MAP.S.find(q => q.i === curDayIdx()), on = s && s.x > 0 && s.y > 0 && s.x < MAP.w && s.y < MAP.h - MAP.pad; cx = on ? s.x : MAP.w / 2; cy = on ? s.y : (MAP.h - MAP.pad) / 2;
  }  MAP.x = cx - (cx - MAP.x) * f; MAP.y = cy - (cy - MAP.y) * f; MAP.k = k; MAP.moved = true; mapDraw(); }

// Linienstück zwischen zwei Routen-km, leicht nach rechts versetzt: Hin- und Rückweg liegen dann nebeneinander
function mapPath(a, b, sea) {
  const L = MAP.line, S = []; let d = "";
  const at = (p, q, al) => { const t = (al - p.al) / Math.max(1e-9, q.al - p.al); return [p.x + t * (q.x - p.x), p.y + t * (q.y - p.y)]; };
  let cur = null; const put = (p, q) => { if (!cur || Math.hypot(cur[cur.length - 1][0] - p[0], cur[cur.length - 1][1] - p[1]) > .01) { cur = [p]; S.push(cur); } cur.push(q); };
  for (let i = 1; i < L.length; i++) { const p = L[i - 1], q = L[i]; if (q.sea !== sea || q.al <= a || p.al >= b) continue; put(p.al < a ? at(p, q, a) : [p.x, p.y], q.al > b ? at(p, q, b) : [q.x, q.y]); }
  for (const s of S) {
    const P = []; s.forEach((p, i) => { const x = p[0] * MAP.k + MAP.x, y = p[1] * MAP.k + MAP.y, l = P[P.length - 1]; if (!l || i === s.length - 1 || Math.hypot(x - l[0], y - l[1]) > 4) P.push([x, y]); });
    P.forEach((p, i) => { const u = P[Math.max(0, i - 1)], v = P[Math.min(P.length - 1, i + 1)], n = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; d += `${i ? "L" : "M"}${(p[0] - (v[1] - u[1]) / n * 2.2).toFixed(1)} ${(p[1] + (v[0] - u[0]) / n * 2.2).toFixed(1)}`; });
  }
  return d;
}
function mapDraw() {
  const g = $("#mapG"); if (!g) return;
  g.setAttribute("transform", `translate(${MAP.x} ${MAP.y}) scale(${MAP.k})`);
  const sel = curDayIdx(), S = mapStops(), t = todayIso(), run = dayIndex(t), pos = run >= 0 ? posNow(run) : null, doneTo = run >= 0 ? (pos ? pos.al : legFrom(run)) : t > DAYS[lastI()].d ? ROUTE_C.total : 0;
  const scr = (la, lo) => { const q = MAP.pr(la, lo); return [q[0] * MAP.k + MAP.x, q[1] * MAP.k + MAP.y]; }, inV = (x, y, m) => x > -m && y > -m && x < MAP.w + m && y < MAP.h + m;
  const boxes = [[MAP.w - 58, 0, MAP.w, 270], [0, MAP.h - MAP.pad, MAP.w, MAP.h]], hit = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]), W = (s, f) => s.length * f * .57 + 4;
  const a = sel > 0 ? legFrom(sel) : 0, z = planDay(sel).spot ? planDay(sel).spot.al : a, tot = ROUTE_C.total + 1;
  const ln = (c, x, y) => { const p = mapPath(x, y, false), q = mapPath(x, y, true); return (p ? `<path class="${c}" d="${p}"/>` : "") + (q ? `<path class="${c} sea" d="${q}"/>` : ""); };
  let h = ln("rt bg", 0, tot) + ln("rt", 0, tot) + (doneTo ? ln("rt done", 0, doneTo) : "") + ln("rt sel", Math.min(a, z), Math.max(a, z)), txt = "";
  S.forEach(s => { [s.x, s.y] = scr(s.la, s.lo); });
  MAP.S = S;
  const vis = S.filter(s => !s.round), rank = s => s.i === sel ? 0 : s.home || s.i < 0 ? 1 : s.ferry ? 3 : 2;
  vis.forEach(s => { if (inV(s.x, s.y, 0)) boxes.push([s.x - 9, s.y - 9, s.x + 9, s.y + 9]); });
  vis.forEach(s => { // Platz abseits der Strecke: kurze Verbindung
    if (s.al == null) return; const p = pointAt(ROUTE_C, s.al), q = scr(p[0], p[1]); if (Math.hypot(q[0] - s.x, q[1] - s.y) > 11) h += `<path class="cn ${s.i === sel ? "sel" : ""}" d="M${q[0].toFixed(1)} ${q[1].toFixed(1)}L${s.x.toFixed(1)} ${s.y.toFixed(1)}"/>`;
  });
  vis.slice().sort((p, q) => rank(q) - rank(p)).forEach(s => {
    if (!inV(s.x, s.y, 20)) return; const on = s.i === sel, dn = run >= 0 ? s.i < run : t > DAYS[lastI()].d;
    h += `<g class="st ${on ? "sel" : dn ? "done" : ""}" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})">${on ? '<circle class="halo" r="15"/>' : ""}<circle r="${on ? 10.5 : 8}"/>${s.home || s.i < 0 ? '<path d="M-4 .5L0-3.5 4 .5M-2.8-.5V3.5H2.8V-.5" class="hm"/>' : `<text y="3.4">${s.i + 1}</text>`}</g>`;
  });
  vis.slice().sort((p, q) => rank(p) - rank(q)).forEach(s => {
    if (!inV(s.x, s.y, 0)) return; const w = W(s.n, 12.5), o = s.i === sel ? 17 : 13;
    const c = [[o, -8, "start", o, 4.5], [-o - w, -8, "end", -o, 4.5], [-w / 2, -o - 16, "middle", 0, -o - 4], [-w / 2, o, "middle", 0, o + 12]].find(c => { const b = [s.x + c[0], s.y + c[1], s.x + c[0] + w, s.y + c[1] + 16]; return b[0] > 2 && b[2] < MAP.w - 2 && !hit(b); });
    if (!c) return; boxes.push([s.x + c[0], s.y + c[1], s.x + c[0] + w, s.y + c[1] + 16]); txt += `<text class="ls ${s.i === sel ? "sel" : ""}" x="${(s.x + c[3]).toFixed(1)}" y="${(s.y + c[4]).toFixed(1)}" text-anchor="${c[2]}">${esc(s.n)}</text>`;
  });
  MAP_LAND.forEach(([k, n, la, lo]) => { const [x, y] = scr(la, lo), w = n.length * 9.2; if (!inV(x, y, -10) || (!k && MAP.k < .25)) return; const b = [x - w / 2, y - 8, x + w / 2, y + 8]; if (hit(b)) return; boxes.push(b); txt = `<text class="lc" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${n.toUpperCase()}</text>` + txt; });
  MAP_CITY.forEach(([n, la, lo, r]) => {
    if (r > 1 && MAP.k < (r === 2 ? .3 : .6)) return; const [x, y] = scr(la, lo); if (!inV(x, y, -4) || vis.some(s => Math.hypot(s.x - x, s.y - y) < 13 || (s.n === n && Math.hypot(s.x - x, s.y - y) < 60))) return;
    const w = W(n, 10.5), b = [[x + 5, y - 7, x + 5 + w, y + 7, "start", x + 6], [x - 5 - w, y - 7, x - 5, y + 7, "end", x - 6]].find(b => !hit(b) && b[0] > 0 && b[2] < MAP.w); if (!b) return; boxes.push(b);
    txt = `<circle class="ct" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2"/><text class="lt" x="${b[5].toFixed(1)}" y="${(y + 3.6).toFixed(1)}" text-anchor="${b[4]}">${n}</text>` + txt;
  });
  { const [x, y] = scr(66.563, MAP.circLo || 15); if (inV(x, y, -6)) { const b = [x - 28, y - 15, x + 28, y - 2]; if (!hit(b)) txt += `<text class="lp" x="${x.toFixed(1)}" y="${(y - 5).toFixed(1)}">Polarkreis</text>`; } }
  if (pos) { let q; if (pos.lat != null) q = scr(pos.lat, pos.lon); else { const p = pointAt(ROUTE_C, pos.al); q = scr(p[0], p[1]); } txt += `<g transform="translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})" class="me"><circle r="13"/><circle r="6"/></g>`; }
  $("#mapO").innerHTML = h + txt;
}
function mapCard() {
  const i = curDayIdx(), D = DAYS[i], P = planDay(i), s = P.spot, from = i > 0 ? shortName(i - 1) : SHORT.muc, sea = D.sea && D.lim == null;
  $("#mapC").innerHTML = `<button class="mb" id="mpP" aria-label="Tag zurück" ${i ? "" : "disabled"}>‹</button><button class="mt" id="mpO"><span class="st">Tag ${i + 1} · ${fmtDate(D.d)}${D.d === todayIso() ? " · heute" : ""}</span><b>${D.seaMid ? "" : flag(landOf(s))}${esc(from)} → ${esc(shortName(i))}</b><span class="st">${[sea ? "Fähre" : `${km(P.km)} · ${hrs(P.km / ST.settings.speed)}`, dayTimes(i)].filter(Boolean).join(" · ")}</span></button><button class="mb" id="mpN" aria-label="Tag weiter" ${i < lastI() ? "" : "disabled"}>›</button>`;
  $("#mpP").onclick = () => mapSel(i - 1); $("#mpN").onclick = () => mapSel(i + 1); $("#mpO").onclick = () => render("today");
}
function mapSel(k) {
  if (k < 0 || k > lastI()) return; ST.dayOv = k === dayIndex(todayIso()) ? null : DAYS[k].d; save(); renderHead(); mapCard();
  if (MAP.moved) mapLeg(k); else mapDraw();
}
function renderMap() {
  mapInit(); const v = $("#v-map");
  if (!$("#mapS")) {
    v.innerHTML = `<div class="map" id="mapB"><svg id="mapS" role="img" aria-label="Schematische Karte der Reise"><g id="mapG"></g><g id="mapO"></g></svg><div class="mapbt"><button id="mpA" aria-label="Ganze Reise zeigen">${icon("all")}</button><button id="mpL" aria-label="Diese Etappe zeigen">${icon("leg")}</button><button id="mpG" aria-label="Standort bestimmen">${icon("gps")}</button><button id="mpI" aria-label="Vergrößern">+</button><button id="mpU" aria-label="Verkleinern">−</button></div><div class="mapc" id="mapC"></div></div>`;
    $("#mpA").onclick = mapAll; $("#mpL").onclick = () => mapLeg(curDayIdx()); $("#mpG").onclick = locate; $("#mpI").onclick = () => mapZoom(1.6); $("#mpU").onclick = () => mapZoom(1 / 1.6);
    mapTouch($("#mapS"));
  }
  const g = $("#mapG"); if (g.dataset.key !== MAP.key) { g.innerHTML = MAP.base; g.dataset.key = MAP.key; }
  const box = $("#mapB"), top = box.getBoundingClientRect().top + scrollY; box.style.height = Math.max(340, innerHeight - top - $("#tabs").offsetHeight) + "px";
  const over = document.documentElement.scrollHeight - innerHeight; if (over > 0 && over < 40) box.style.marginBottom = -over + "px";
  mapCard();
  const w = box.clientWidth, h = box.clientHeight, neu = !MAP.k || w !== MAP.w || h !== MAP.h; MAP.w = w; MAP.h = h; MAP.pad = $("#mapC").offsetHeight + 16;
  if (neu && !MAP.moved || !MAP.k) mapAll(); else mapDraw();
}
// Schieben, mit zwei Fingern oder Mausrad zoomen, Punkt antippen
function mapTouch(el) {
  const F = new Map(); let start = null, raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; mapDraw(); }); }, xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  el.onpointerdown = e => { el.setPointerCapture(e.pointerId); F.set(e.pointerId, xy(e)); start = F.size === 1 ? { p: xy(e), drag: false } : { drag: true }; };
  el.onpointermove = e => {
    if (!F.has(e.pointerId)) return; const old = [...F.values()].map(p => p.slice()), n = xy(e), o = F.get(e.pointerId);
    if (F.size === 1) { if (start && !start.drag) { if (Math.hypot(n[0] - start.p[0], n[1] - start.p[1]) < 7) return; start.drag = true; } MAP.x += n[0] - o[0]; MAP.y += n[1] - o[1]; F.set(e.pointerId, n); MAP.moved = true; draw(); return; }
    F.set(e.pointerId, n); const N = [...F.values()], d = P => Math.max(20, Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1])), m = P => [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], a = m(old), b = m(N), k = Math.min(6, Math.max(.08, MAP.k * d(N) / d(old))), f = k / MAP.k;
    MAP.x = b[0] - (a[0] - MAP.x) * f; MAP.y = b[1] - (a[1] - MAP.y) * f; MAP.k = k; MAP.moved = true; draw();
  };
  const up = e => {
    if (!F.delete(e.pointerId)) return; if (F.size || !start) return; const s = start; start = null; if (s.drag || e.type !== "pointerup") return;
    const L = MAP.S.map(q => ({ d: Math.hypot(q.x - s.p[0], q.y - s.p[1]), k: q.day })).filter(q => q.d < 26).sort((p, q) => p.d - q.d); if (!L.length) return;
    const near = L.filter(q => q.d < L[0].d + 9), c = near.findIndex(q => q.k === curDayIdx()); mapSel(near[(c + 1) % near.length].k); // liegen mehrere übereinander: der Reihe nach
  };
  el.onpointerup = up; el.onpointercancel = up;
  el.onwheel = e => { e.preventDefault(); const p = xy(e); mapZoom(Math.exp(-e.deltaY * .0016), p[0], p[1]); };
}
