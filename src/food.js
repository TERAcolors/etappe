// ===== Essensplan: Gerichte und was es an welchem Tag gibt =====
// Gespeichert als Einträge "dish:<id>" und "meal:<Datum>" in ST.sightNote (freie Notizen-Ablage, die auch ältere
// App-Stände unverändert abgleichen). Jedes Gericht und jeder Tag ist damit auf dem Server ein eigener Eintrag.
// Gericht: { id, n: Name, g: Gruppe, z: Zutaten (eine je Zeile), a: Zubereitung }; Tag: { dish: id } oder { t: "freier Text" }
const FOOD_GROUPS = ["Abendessen", "Schnell und mittags", "Frühstück", "Besonderes", "Ideen"];
let foodF = "all";
const isFoodKey = k => /^(dish|meal):/.test(k);
function foodInit() {
  if (!DEMO || ST.foodSeed || typeof MEALS === "undefined") return;
  MEALS.forEach(x => { ST.sightNote["dish:" + x.id] = Object.assign({}, x); }); ST.foodSeed = true; save();
}
function dishes() {
  foodInit();
  return Object.entries(ST.sightNote).filter(([k, v]) => k.startsWith("dish:") && v && v.n).map(([k, v]) => Object.assign({}, v, { id: k.slice(5) })).sort((a, b) => a.n.localeCompare(b.n, "de"));
}
const dishById = id => { const v = ST.sightNote["dish:" + id]; return v && v.n ? Object.assign({}, v, { id }) : null; };
const mealOf = d => { const m = ST.sightNote["meal:" + d]; if (!m) return null; if (m.dish) { const x = dishById(m.dish); return x ? { n: x.n, dish: x.id } : null; } return m.t ? { n: m.t } : null; };
const mealDays = id => DAYS.map((D, i) => ({ D, i })).filter(x => { const m = mealOf(x.D.d); return m && m.dish === id; });
function setMeal(d, m) { if (m) ST.sightNote["meal:" + d] = m; else delete ST.sightNote["meal:" + d]; save(); }
const foodStats = () => ({ n: DAYS.length, p: DAYS.filter(D => mealOf(D.d)).length, g: dishes().length });
const dishSub = x => { const L = mealDays(x.id); return [L.length ? "geplant: " + L.map(y => dShort(y.D.d)).join(", ") : "", (x.z || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 3).join(", ")].filter(Boolean).join(" · "); };

function todayMeal(i) {
  if (!dishes().length && !mealOf(DAYS[i].d)) return "";
  const m = mealOf(DAYS[i].d);
  return `<div class="sec">Heute kochen</div><div class="list">${row({ ic: "pot", icc: m ? "y" : "", t: m ? esc(m.n) : "Noch nichts geplant", s: m ? (m.dish ? "Zutaten und Zubereitung" : "Eigener Eintrag") : "Gericht aussuchen", attr: m && m.dish ? `data-dish="${esc(m.dish)}"` : `data-meal="${i}"` })}</div>`;
}

function renderFood() {
  const S = foodStats(), A = dishes(), groups = [...new Set([...FOOD_GROUPS, ...A.map(x => x.g || "Ideen")])];
  let L = A; if (foodF === "open") L = L.filter(x => !mealDays(x.id).length); if (foodF === "plan") L = L.filter(x => mealDays(x.id).length);
  let h = `<button class="btn" id="fdBack" style="margin:4px 0 8px">‹ Mehr</button>
  <div class="card hero"><div class="k">Essensplan</div><h2>${S.p} von ${S.n} Tagen geplant</h2><div class="bar"><i style="width:${S.n ? Math.round(S.p / S.n * 100) : 0}%"></i></div></div>
  <button class="btn p" id="fdNew" style="width:100%;margin-bottom:4px">${icon("plus")} Eigenes Rezept oder Idee</button>
  <div class="sec">Was gibt es wann?</div><div class="list">${DAYS.map((D, i) => { const m = mealOf(D.d); return row({ ic: "pot", icc: m ? "y" : "", t: m ? esc(m.n) : `<span class="note">Noch offen</span>`, s: esc(`${fmtDate(D.d)}${D.d === todayIso() ? " · heute" : ""} · ${D.seaMid ? "auf See" : shortName(i)}`), attr: `data-meal="${i}"` }); }).join("")}</div>
  <div class="sec">Gerichte und Ideen</div><div class="fchips">${[["all", "Alle"], ["open", "Noch nicht geplant"], ["plan", "Geplant"]].map(([k, t]) => `<button data-ff="${k}" class="${foodF === k ? "on" : ""}">${t}</button>`).join("")}</div>`;
  groups.forEach(g => { const I = L.filter(x => (x.g || "Ideen") === g); if (I.length) h += `<div class="phase">${esc(g)}</div><div class="list">${I.map(x => row({ ic: "pot", icc: mealDays(x.id).length ? "y" : "", t: esc(x.n), s: esc(dishSub(x)), attr: `data-dish="${esc(x.id)}"` })).join("")}</div>`; });
  if (!L.length) h += `<p class="note">${A.length ? "Nichts in dieser Ansicht." : "Noch keine Gerichte. Legt oben euer erstes an."}</p>`;
  if (srvOn()) h += `<p class="note">Der Essensplan wird mit eurer gemeinsamen Reise abgeglichen.</p>`;
  $("#v-food").innerHTML = h;
  $("#fdBack").onclick = () => render("more");
  $("#fdNew").onclick = () => dishForm(null);
  $$("[data-ff]").forEach(b => b.onclick = () => { foodF = b.dataset.ff; renderFood(); });
}

function dishSheet(id) {
  const x = dishById(id); if (!x) { toast("Dieses Gericht gibt es nicht mehr."); return; }
  const lines = s => String(s || "").split("\n").map(t => t.trim()).filter(Boolean), Z = lines(x.z), Q = lines(x.a), P = mealDays(id);
  openSheet(x.n, `<div class="card">${P.length ? `<div class="chips" style="margin-bottom:10px">${P.map(y => `<span class="chip c-fix">${esc(fmtDate(y.D.d))}</span>`).join("")}</div>` : ""}
   ${Z.length ? `<h4 style="margin:0 0 6px">Zutaten</h4><ul style="margin:0 0 14px;padding-left:20px">${Z.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
   ${Q.length ? `<h4 style="margin:0 0 6px">Zubereitung</h4><ol style="margin:0;padding-left:20px">${Q.map(t => `<li style="margin-bottom:6px">${esc(t)}</li>`).join("")}</ol>` : ""}
   ${!Z.length && !Q.length ? `<p class="note" style="margin:0">Noch ohne Rezept – über „Bearbeiten“ ergänzen.</p>` : ""}</div>
   <div class="card"><label class="k" for="fdDay" style="display:block;margin-bottom:4px">Für einen Tag einplanen</label><select id="fdDay"><option value="">Tag wählen …</option>${DAYS.map((D, i) => { const m = mealOf(D.d); return `<option value="${esc(D.d)}">${esc(fmtDate(D.d))} · ${esc(D.seaMid ? "auf See" : shortName(i))}${m ? ` (${esc(m.n)})` : ""}</option>`; }).join("")}</select>
   <div class="btns"><button class="btn w" id="fdEdit">${icon("edit")} Bearbeiten</button></div></div>`, () => {
    $("#fdDay").onchange = e => { const d = e.target.value; if (!d) return; setMeal(d, { dish: id }); closeSheet(); render(); toast(`${x.n}: ${fmtDate(d)}`); };
    $("#fdEdit").onclick = () => dishForm(id);
  });
}

function mealSheet(i) {
  const D = DAYS[i]; if (!D) return;
  const m = mealOf(D.d), A = dishes(), groups = [...new Set([...FOOD_GROUPS, ...A.map(x => x.g || "Ideen")])];
  openSheet(`Essen · ${fmtDate(D.d)}`, `<div class="card">${m ? `<p style="margin:0 0 10px"><b>${esc(m.n)}</b></p>` : ""}<label class="k" for="mlT" style="display:block;margin-bottom:4px">Etwas anderes eintragen</label><input type="text" id="mlT" maxlength="120" placeholder="z. B. Reste oder Essen auf der Fähre" value="${esc(m && !m.dish ? m.n : "")}">
   <div class="btns"><button class="btn p w" id="fSave">Speichern</button>${m ? `<button class="btn w" id="mlDel">Tag leeren</button>` : ""}</div>${m && m.dish ? `<div class="btns"><button class="btn w" data-dish="${esc(m.dish)}">Rezept ansehen</button></div>` : ""}</div>
   ${groups.map(g => { const I = A.filter(x => (x.g || "Ideen") === g); return I.length ? `<div class="phase">${esc(g)}</div><div class="list">${I.map(x => row({ ic: m && m.dish === x.id ? "check" : "pot", icc: m && m.dish === x.id ? "y" : "", t: esc(x.n), s: esc(dishSub(x)), attr: `data-setdish="${esc(x.id)}"` })).join("")}</div>` : ""; }).join("")}`, () => {
    const done = (v, t) => { setMeal(D.d, v); closeSheet(); render(); toast(t); };
    $("#fSave").onclick = () => { const t = $("#mlT").value.trim(); if (t) done({ t }, "Eingetragen."); else if (m && !m.dish) done(null, "Tag geleert."); else toast("Erst etwas eintragen oder unten ein Gericht antippen."); };
    const x = $("#mlDel"); if (x) x.onclick = () => done(null, "Tag geleert.");
    $$("[data-setdish]").forEach(b => b.onclick = () => { const y = dishById(b.dataset.setdish); if (y) done({ dish: y.id }, `${fmtDate(D.d)}: ${y.n}`); });
  });
}

function dishForm(id) {
  const x = (id && dishById(id)) || { n: "", g: "Ideen", z: "", a: "" }, groups = [...new Set([...FOOD_GROUPS, x.g || "Ideen"])];
  openSheet(id ? "Gericht bearbeiten" : "Eigenes Rezept oder Idee", `<div class="card"><label class="k" for="dfN">Name</label><input type="text" id="dfN" maxlength="120" value="${esc(x.n)}" placeholder="Der Name reicht für eine Idee">
   <label class="k" for="dfG" style="display:block;margin-top:10px">Gruppe</label><select id="dfG">${groups.map(g => `<option ${g === (x.g || "Ideen") ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>
   <label class="k" for="dfZ" style="display:block;margin-top:10px">Zutaten, eine je Zeile</label><textarea id="dfZ" rows="6">${esc(x.z || "")}</textarea>
   <label class="k" for="dfA" style="display:block;margin-top:10px">Zubereitung, ein Schritt je Zeile</label><textarea id="dfA" rows="6">${esc(x.a || "")}</textarea>
   <div class="btns"><button class="btn p w" id="fSave">Speichern</button>${id ? `<button class="btn w" id="dfDel">Löschen</button>` : ""}</div></div>`, () => {
    $("#fSave").onclick = () => {
      const n = $("#dfN").value.trim(); if (!n) { toast("Bitte einen Namen eintragen."); $("#dfN").focus(); return; }
      const k = id || "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      ST.sightNote["dish:" + k] = { id: k, n, g: $("#dfG").value, z: $("#dfZ").value.trim(), a: $("#dfA").value.trim() };
      save(); closeSheet(); render(); toast("Gespeichert.");
    };
    const b = $("#dfDel"); if (b) b.onclick = () => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Wirklich löschen?"; return; }
      Object.keys(ST.sightNote).forEach(k => { if (k.startsWith("meal:") && ST.sightNote[k] && ST.sightNote[k].dish === id) delete ST.sightNote[k]; });
      delete ST.sightNote["dish:" + id]; save(); closeSheet(); render(); toast("Gelöscht.");
    };
  });
}
