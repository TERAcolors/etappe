"""Create an etappe import link from a JSON list of places.

    python3 tools/import-link.py places.json [https://teracolors.github.io/etappe/]

Each place: {"id", "n" (name), "lat", "lon", optional "t" (stell|camp|frei|privat),
"win" (ja|teil|unklar|nein), "sh" (true/false), "note", "addr", "web", "c" (country code),
"svc": {"w","g","k": 1|0|null, "n": note}}.
Opening the link adds the places to "own places" in the app. The data sits after the # and is
never sent to a server – but anyone who has the link can read it, so share it like a private note.
"""
import base64, json, sys
places = json.load(open(sys.argv[1], encoding="utf-8"))
base = sys.argv[2] if len(sys.argv) > 2 else "https://teracolors.github.io/etappe/"
payload = base64.urlsafe_b64encode(json.dumps(places, ensure_ascii=False, separators=(",", ":")).encode()).decode().rstrip("=")
print(f"{base}#import={payload}")
