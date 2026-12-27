// Place search via Google Places API (New), for phones that belong to a shared trip.
// The Google key stays on the server (secret GOOGLE_PLACES_KEY). Results are passed through and never stored:
// Google's terms forbid keeping them, and in the EEA they must not be shown on a map.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, content-type, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const FIELDS = ["displayName", "formattedAddress", "location", "primaryTypeDisplayName", "businessStatus", "rating", "userRatingCount", "currentOpeningHours.openNow", "regularOpeningHours.weekdayDescriptions", "nationalPhoneNumber", "internationalPhoneNumber", "websiteUri", "googleMapsUri"];
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

// A device token is valid if the trip server accepts it; asking for changes after a huge version returns no trip data.
async function knownDevice(token: string, apikey: string) {
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/etappe_pull", {
    method: "POST", headers: { apikey, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: token, p_since: 9007199254740991 }),
  });
  await r.body?.cancel();
  return r.ok;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return send(405, { error: "method" });
  const key = Deno.env.get("GOOGLE_PLACES_KEY");
  if (!key) return send(503, { error: "not configured" });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return send(400, { error: "bad request" }); }
  const token = typeof b?.token === "string" ? b.token : "", q = typeof b?.q === "string" ? b.q.trim().slice(0, 120) : "";
  if (!token || token.length > 200 || !(await knownDevice(token, req.headers.get("apikey") ?? ""))) return send(401, { error: "unknown device" });
  if (q.length < 2) return send(400, { error: "query" });
  const body: Record<string, unknown> = { textQuery: q, languageCode: "de", pageSize: 12 };
  const lat = b.lat, lon = b.lon;
  if (typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    body.locationBias = { circle: { center: { latitude: lat, longitude: lon }, radius: 40000 } };
  }
  try {
    const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST", signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS.map((f) => "places." + f).join(",") },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok) {
      console.error("google", r.status, j?.error?.status, j?.error?.message); // no query, no position
      return send(r.status === 429 ? 429 : 502, { error: r.status === 429 ? "limit" : "google" });
    }
    return send(200, { places: j.places ?? [] });
  } catch (e) {
    console.error("google", (e as Error).name);
    return send(502, { error: "google" });
  }
});
