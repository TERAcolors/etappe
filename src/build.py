import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
import json
t=open('template.html').read()
import base64, os as _os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
pw=open(_os.path.expanduser('/home/claude/.etappe_pass')).read().strip().encode()
salt=_os.urandom(16); iv=_os.urandom(12); it=150000
key=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=salt,iterations=it).derive(pw)
plain=(open('data.js').read()+'\n'+open('guide.js').read()).encode()
ct=AESGCM(key).encrypt(iv,plain,None)
enc=json.dumps({'s':base64.b64encode(salt).decode(),'v':base64.b64encode(iv).decode(),'i':it,'c':base64.b64encode(ct).decode()})
code=(open('core.js').read()+'\n'+open('ui.js').read()).replace('</script','<\\/script')
t=t.replace('/*ENC*/',enc).replace('/*CORE*/\n/*UI*/',code)
open('../index.html','w').write(t)
open('../manifest.webmanifest','w').write(json.dumps({
 "name":"etappe – Roadtrip-Planer","short_name":"etappe","start_url":"./","scope":"./","display":"standalone",
 "background_color":"#0f2436","theme_color":"#0f2436","lang":"de",
 "icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]},ensure_ascii=False,indent=1))
open('../sw.js','w').write('''const C="etappe-v4";const F=["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=="etappe-img").map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET")return;
if(u.hostname==="upload.wikimedia.org"){e.respondWith(caches.open("etappe-img").then(c=>c.match(e.request.url).then(r=>r||fetch(e.request).then(n=>{c.put(e.request.url,n.clone());return n}))));return}
if(u.origin!==location.origin)return;
e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match("index.html"))))});
''')
# Icons
from PIL import Image, ImageDraw
for n in (192,512):
    im=Image.new('RGB',(n,n),'#0f2436'); d=ImageDraw.Draw(im); s=n/512
    d.polygon([(256*s,70*s),(420*s,440*s),(92*s,440*s)],fill='#ffc61a')   # Straße als Dreieck
    d.polygon([(256*s,70*s),(276*s,440*s),(236*s,440*s)],fill='#0f2436')
    for y in (180,260,340): d.rectangle([(250*s,y*s),(262*s,(y+40)*s)],fill='#eef3f7')
    d.ellipse([(370*s,70*s),(450*s,150*s)],fill='#eef3f7')
    im.save(f'../icon-{n}.png')
print('ok')

# verschlüsselte Quell-Sicherung von data.js/guide.js (für spätere Sitzungen)
_src=json.dumps({'data':open('data.js').read(),'guide':open('guide.js').read(),'test':open('test.js').read() if _os.path.exists('test.js') else ''}).encode()
_salt=_os.urandom(16); _iv=_os.urandom(12)
_k=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=_salt,iterations=it).derive(pw)
open('source.enc','w').write(json.dumps({'s':base64.b64encode(_salt).decode(),'v':base64.b64encode(_iv).decode(),'i':it,'c':base64.b64encode(AESGCM(_k).encrypt(_iv,_src,None)).decode()}))
