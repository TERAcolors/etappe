# Stellt data.js/guide.js aus source.enc wieder her: python3 restore.py <passwort>
import sys, json, base64
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
e=json.load(open('source.enc')); b=base64.b64decode
k=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=b(e['s']),iterations=e['i']).derive(sys.argv[1].encode())
d=json.loads(AESGCM(k).decrypt(b(e['v']),b(e['c']),None))
open('data.js','w').write(d['data']); open('guide.js','w').write(d['guide'])
if d.get('test'): open('test.js','w').write(d['test'])
open('/home/claude/.etappe_pass','w').write(sys.argv[1]); print('ok')
