// ===== Demo-Reise: Hamburg → Fähre Kiel–Oslo → Trondheim =====
// Erfundene Beispielreise, damit man etappe ohne Passwort ausprobieren kann.
// Orte sind real, Plätze und Texte sind Beispiele und NICHT geprüft.
// Gleiches Format wie die echten (verschlüsselten) Reisedaten – gut als Vorlage für eigene Reisen.

const DAYS = [];

const TRIP = {
  startName: "Hamburg", startLat: 53.5511, startLon: 9.9937, start: "2027-02-12",
  endName: "Trondheim", endLat: 63.4305, endLon: 10.3951, endDate: "2027-02-16",
  ferry: {
    name: "Beispiel-Fähre Kiel–Oslo", depPort: "Kiel", arrPort: "Oslo",
    date: "2027-02-12", time: "14:00", checkin: "12:30–13:30 Uhr",
    arrDate: "2027-02-13", arrTime: "10:00", note: "Demo-Daten – Fahrplan frei erfunden."
  }
};

// Stützpunkte der Route: [lat, lon, Etappen-ID oder null, Ortsname für Zwischenpunkte]
// "muc" ist intern immer der Start, "home" immer das Ziel.
const ROUTE = [
  [53.5511, 9.9937, "muc"],
  [54.0710, 9.9840, null, "Neumünster"],
  [54.3260, 10.1390, "kiel"],
  [55.4000, 10.8500, null],
  [57.3000, 10.9000, null],
  [58.9000, 10.6000, null],
  [59.9040, 10.7370, "oslo"],
  [60.3300, 11.2600, null, "Eidsvoll"],
  [60.7950, 11.0700, "hamar"],
  [61.1150, 10.4660, null, "Lillehammer"],
  [61.5200, 10.1400, null, "Ringebu"],
  [61.7700, 9.5300, "otta"],
  [62.0700, 9.1300, null, "Dombås"],
  [62.2900, 9.6200, null, "Hjerkinn"],
  [62.5950, 9.6900, "oppdal"],
  [62.8300, 10.0000, null, "Berkåk"],
  [63.4305, 10.3951, "home"]
];
// Straßen-km je Etappe (bis zur genannten ID); Fährstrecken zählen 0
const LEGKM = { kiel: 95, oslo: 0, hamar: 125, otta: 200, oppdal: 150, home: 120 };
const LEGSEA = { oslo: true };

// Tagesvorlage: d = Datum, to = Übernachtung, work = Arbeitsstunden, sh = Dusche gewünscht
const BASE_DAYS = [
  { d: "2027-02-12", to: "kiel", km: 95, ferry: true, work: 0, sh: null, txt: "Kurze Anfahrt zum Fährhafen. Rechtzeitig zum Check-in da sein, Gas für die Überfahrt abdrehen." },
  { d: "2027-02-13", to: "hamar", sea: true, lim: 150, work: 0, sh: true, txt: "Nach der Ankunft in Oslo noch ein Stück am Mjøsa-See entlang nach Norden." },
  { d: "2027-02-14", to: "otta", km: 200, work: 0, sh: true, txt: "Durchs Gudbrandsdal – kurze Tageslichtzeit im Februar, früh losfahren." },
  { d: "2027-02-15", to: "oppdal", km: 150, work: 0, sh: true, txt: "Über das Dovrefjell. Wetterbericht und Straßenstatus vorher prüfen." },
  { d: "2027-02-16", to: "home", km: 120, work: 0, sh: false, txt: "Letzte Etappe nach Trondheim." }
];

const SHORT = { muc: "Hamburg", kiel: "Kiel", oslo: "Oslo", hamar: "Hamar", otta: "Otta", oppdal: "Oppdal", home: "Trondheim" };

// Plätze: t = camp | stell | frei | port | svc | home; win = ja | teil | unklar | nein (Winterbetrieb)
// sh = Dusche (true/false/null = unbekannt); svc = Wasser (w), Grauwasser (g), Kassette/WC (k): 1 ja, 0 nein, null unbekannt
const SPOTS = [
  { id: "kiel", n: "Fährterminal Kiel (Norwegenkai)", t: "port", lat: 54.3260, lon: 10.1390, c: "DE", note: "Abfahrtshafen der Beispiel-Fähre." },
  { id: "oslo", n: "Fährterminal Oslo", t: "port", lat: 59.9040, lon: 10.7370, c: "NO", note: "Ankunftshafen der Beispiel-Fähre." },
  { id: "hamar", n: "Campingplatz am Mjøsa-See (Demo)", t: "camp", lat: 60.8000, lon: 11.0400, c: "NO", win: "ja", sh: true, booked: true, svc: { w: 1, g: 1, k: 1 }, note: "Beispielplatz mit Winterbetrieb, Strom und Sanitärgebäude.", lage: "Ruhig am Seeufer, wenige Minuten von der E6." },
  { id: "d_lille", n: "Stellplatz Lillehammer Zentrum (Demo)", t: "stell", lat: 61.1130, lon: 10.4700, c: "NO", win: "teil", sh: false, svc: { w: 0, g: 1, k: 1, n: "Wasser im Winter abgestellt." }, note: "Zentral, zu Fuß in die Altstadt." },
  { id: "d_eids", n: "Parkplatz Eidsvoll (Demo)", t: "frei", lat: 60.3300, lon: 11.2500, c: "NO", win: "unklar", sh: false, note: "Einfacher Parkplatz für eine Nacht, keine Versorgung." },
  { id: "otta", n: "Campingplatz Otta (Demo)", t: "camp", lat: 61.7700, lon: 9.5400, c: "NO", win: "ja", sh: true, svc: { w: 1, g: 1, k: 1 }, note: "Beispielplatz am Zusammenfluss von Lågen und Otta." },
  { id: "d_ringebu", n: "Stellplatz Ringebu (Demo)", t: "stell", lat: 61.5300, lon: 10.1600, c: "NO", win: "ja", sh: null, note: "Nahe der Stabkirche." },
  { id: "oppdal", n: "Campingplatz Oppdal (Demo)", t: "camp", lat: 62.5900, lon: 9.6800, c: "NO", win: "ja", sh: true, svc: { w: 1, g: 1, k: 1 }, note: "Beispielplatz im Skiort, beheizte Sanitärräume." },
  { id: "d_hjerk", n: "Rastplatz Hjerkinn (Demo)", t: "frei", lat: 62.2200, lon: 9.5500, c: "NO", win: "teil", sh: false, warn: "Bei Sturm auf dem Fjell nicht übernachten." },
  { id: "d_svc_hamar", n: "Entsorgungsstation Hamar (Demo)", t: "svc", lat: 60.7900, lon: 11.0800, c: "NO", svc: { w: 1, g: 1, k: 1 } },
  { id: "d_svc_dombas", n: "Tankstelle Dombås – Wasser und Entsorgung (Demo)", t: "svc", lat: 62.0700, lon: 9.1200, c: "NO", svc: { w: 1, g: 1, k: 0, n: "Beheizter Wasserhahn, auch im Winter." } },
  { id: "home", n: "Trondheim", t: "home", lat: 63.4305, lon: 10.3951, c: "NO" }
];

// Sehenswertes: det = Umweg in km, hrs = Zeitbedarf in Stunden
const SIGHTS = [
  { id: "a_lille", n: "Olympia-Skisprungschanze Lillehammer", lat: 61.1230, lon: 10.4770, det: 3, hrs: 1, cat: "Aussicht", txt: "Blick über Lillehammer und den Mjøsa-See. (Demo-Text)" },
  { id: "a_ringebu", n: "Stabkirche Ringebu", lat: 61.5160, lon: 10.1430, det: 2, hrs: 0.75, cat: "Kultur", info: "Im Winter innen oft geschlossen – Öffnungszeiten vorher prüfen.", txt: "Mittelalterliche Holzkirche über dem Gudbrandsdal. (Demo-Text)" },
  { id: "a_dovre", n: "Moschusochsen im Dovrefjell", lat: 62.2700, lon: 9.6100, det: 5, hrs: 4, cat: "Natur", info: "Nur mit geführter Tour – großen Abstand halten.", txt: "Geführte Wanderung zu den Moschusochsen im Nationalpark. (Demo-Text)" },
  { id: "a_nidaros", n: "Nidarosdom Trondheim", lat: 63.4269, lon: 10.3969, det: 1, hrs: 1.5, cat: "Kultur", txt: "Größte mittelalterliche Kathedrale Skandinaviens. (Demo-Text)" }
];

// Reiseführer je Eintrag in BASE_DAYS
const GUIDE = [
  { light: "Sonne ca. 7:50–17:10", sec: [{ h: "Der Tag", t: "Von Hamburg über die A7 nach Kiel. Am Fährterminal in die Spur für Wohnmobile einreihen; an Bord gibt es Kabinen für die Nacht." }] },
  { light: "Sonne ca. 8:30–16:40", sec: [{ h: "Der Tag", t: "Morgens Einfahrt in den Oslofjord. Nach der Ankunft über die E6 nach Norden bis an den Mjøsa, Norwegens größten See." }, { h: "Unterwegs", t: "In Oslo selbst ist das Parken mit Wohnmobil teuer – besser gleich weiterfahren." }] },
  { light: "Sonne ca. 8:45–16:20", sec: [{ h: "Der Tag", t: "Durch Lillehammer und das Gudbrandsdal mit seinen Höfen und Stabkirchen nach Otta." }] },
  { light: "Sonne ca. 8:55–16:05", sec: [{ h: "Der Tag", t: "Über das Dovrefjell – bei Sturm kann die E6 nur im Kolonnenverkehr befahrbar sein." }, { h: "Unterwegs", t: "In Hjerkinn starten geführte Touren zu den Moschusochsen." }] },
  { light: "Sonne ca. 9:00–16:00", sec: [{ h: "Der Tag", t: "Durchs Orkdal hinunter nach Trondheim. Ziel erreicht!" }] }
];

const COUNTRY = [
  { c: "Norwegen", items: [["Maut", "Mautstationen erfassen das Kennzeichen automatisch; Rechnung kommt per Post oder über ein Online-Konto."], ["Winterreifen", "Im Winter je nach Wetter Pflicht; Schneeketten mitführen."], ["Licht", "Abblendlicht auch tagsüber."], ["Promille", "0,2 ‰."]] },
  { c: "Deutschland", items: [["Winterreifen", "Bei winterlichen Straßenverhältnissen Pflicht."]] }
];
const COUNTRY_SRC = [];
const SVC_RULES = [
  { h: "Grauwasser", t: "Nur an Entsorgungsstationen ablassen, nie in die Natur. (Demo-Text – Regeln vor Ort prüfen.)" },
  { h: "Frost", t: "Bei Dauerfrost Frischwassertank nur wenig füllen und Ablasshähne vor der Nacht kontrollieren." }
];
const SVC_SRC = [];

const PACK_SEED = [
  ["Vor der Abfahrt erledigen", "Fähre buchen"],
  ["Vor der Abfahrt erledigen", "Maut-Konto anlegen"],
  ["Fahrzeug und Winter", "Schneeketten"],
  ["Fahrzeug und Winter", "Frostschutz für Scheibenwaschanlage"],
  ["Kleidung", "Thermounterwäsche"],
  ["Küche und Vorräte", "Thermoskanne"],
  ["Technik und Apps", "Offline-Karten laden"],
  ["Dokumente", "Fahrzeugschein und Grüne Versicherungskarte"]
];

// Gerichte für den Essensplan: g = Gruppe, z = Zutaten und a = Zubereitung (je eine Zeile pro Eintrag)
const MEALS = [
  { id: "onepot", n: "One-Pot-Pasta mit Tomate und Feta", g: "Abendessen", z: "250 g Pasta\n1 Dose Tomaten\n1 Zwiebel\n1 Feta", a: "Alles außer dem Feta in den Topf geben und knapp mit Wasser bedecken.\nUnter Rühren kochen, bis die Pasta gar ist.\nFeta darüberbröseln." },
  { id: "ruehrei", n: "Rührei mit Toast", g: "Schnell und mittags", z: "5 Eier\n4 Scheiben Toast\nButter", a: "Toast in der Pfanne rösten.\nEier verquirlen und in Butter stocken lassen." },
  { id: "pancakes", n: "Pancakes", g: "Frühstück", z: "200 g Mehl\n2 TL Backpulver\n250 ml Milch\n2 Eier", a: "Zutaten glatt rühren.\nKleine Fladen von beiden Seiten goldbraun backen." }
];
