"""Build etappe: assembles src/ into ../index.html, ../manifest.webmanifest, ../sw.js and the icons.

    python3 src/build.py

Trip data:
- The demo trip (src/demo/data.js) is always built in and opens without a password.
- A private trip (src/data.js + src/guide.js, never committed) is embedded AES-GCM encrypted
  if a password file is available (ETAPPE_PASS_FILE, default ~/.etappe_pass).
- Without private data or password, an already encrypted trip from the existing ../index.html is kept as is.
  If there is none, the app opens straight into the demo.
"""
import base64
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
ITER = 150000


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


def script_safe(s):
    return s.replace("</script", "<\\/script")


def password():
    for p in (os.environ.get("ETAPPE_PASS_FILE"), os.path.expanduser("~/.etappe_pass"), "/home/claude/.etappe_pass"):
        if p and os.path.exists(p):
            return read(p).strip().encode()
    return None


def encrypt(pw, plain):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    salt, iv = os.urandom(16), os.urandom(12)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITER).derive(pw)
    ct = AESGCM(key).encrypt(iv, plain, None)
    b = lambda x: base64.b64encode(x).decode()
    return {"s": b(salt), "v": b(iv), "i": ITER, "c": b(ct)}


def existing_enc():
    try:
        m = re.search(r"const ENC = (\{.*?\}|null);\n", read("../index.html"))
        return m.group(1) if m else None
    except FileNotFoundError:
        return None


pw = password()
has_private = os.path.exists("data.js") and os.path.exists("guide.js")
if has_private and pw:
    plain = (read("data.js") + "\n" + read("guide.js")).encode()
    enc = json.dumps(encrypt(pw, plain))
    # encrypted source backup of the private trip (restore with restore.py)
    src = {"data": read("data.js"), "guide": read("guide.js"), "test": read("test.js") if os.path.exists("test.js") else ""}
    write("source.enc", json.dumps(encrypt(pw, json.dumps(src).encode())))
    mode = "private trip encrypted"
else:
    enc = existing_enc() or "null"
    mode = "kept existing encrypted trip" if enc != "null" else "demo only"

ui = read("ui.js")
assert ui.startswith("{\n")  # the app lives in one block; the map view and the meal plan belong inside it
ui = "{\n" + read("map.js") + read("food.js") + ui[2:]
code = script_safe(read("config.js") + "\n" + read("core.js") + "\n" + read("geo.js") + "\n" + ui)
demo = script_safe(read("demo/data.js"))
t = read("template.html")
for ph in ("/*ENC*/", "/*CORE*/\n/*UI*/", "/*DEMO*/"):
    assert ph in t, "placeholder missing in template: " + ph
t = t.replace("/*ENC*/", enc).replace("/*CORE*/\n/*UI*/", code).replace("/*DEMO*/", demo)
if os.environ.get("ETAPPE_BETA"):  # test build next to the live app, everything else stays untouched
    os.makedirs("../beta", exist_ok=True)
    for f in ("manifest.webmanifest", "icon-192.png"):
        t = t.replace('href="%s"' % f, 'href="../%s"' % f)
    write("../beta/index.html", t.replace("<title>etappe – Roadtrip</title>", "<title>etappe – Testversion</title>"))
    print("built beta/index.html –", mode)
    raise SystemExit
write("../index.html", t)

write("../manifest.webmanifest", json.dumps({
    "name": "etappe – Roadtrip-Planer", "short_name": "etappe", "start_url": "./", "scope": "./", "display": "standalone",
    "background_color": "#0f2436", "theme_color": "#0f2436", "lang": "de",
    "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
              {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]
}, ensure_ascii=False, indent=1))

write("../sw.js", '''const C="etappe-v14";const F=["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=="etappe-img").map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET")return;
if(u.hostname==="upload.wikimedia.org"){e.respondWith(caches.open("etappe-img").then(c=>c.match(e.request.url).then(r=>r||fetch(e.request).then(n=>{c.put(e.request.url,n.clone());return n}))));return}
if(u.origin!==location.origin)return;
e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match("index.html"))))});
''')

# Icons (only if missing; needs Pillow)
if not all(os.path.exists(f"../icon-{n}.png") for n in (192, 512)):
    from PIL import Image, ImageDraw
    for n in (192, 512):
        im = Image.new("RGB", (n, n), "#0f2436"); d = ImageDraw.Draw(im); s = n / 512
        d.polygon([(256 * s, 70 * s), (420 * s, 440 * s), (92 * s, 440 * s)], fill="#ffc61a")  # road
        d.polygon([(256 * s, 70 * s), (276 * s, 440 * s), (236 * s, 440 * s)], fill="#0f2436")
        for y in (180, 260, 340):
            d.rectangle([(250 * s, y * s), (262 * s, (y + 40) * s)], fill="#eef3f7")
        d.ellipse([(370 * s, 70 * s), (450 * s, 150 * s)], fill="#eef3f7")
        im.save(f"../icon-{n}.png")

print("built index.html –", mode)
