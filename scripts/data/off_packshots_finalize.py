"""Accept only clean cut-outs (one solid object, compact shape) and write the app images:
public/img/p/<code>.webp (320px, lists) and <code>@2.webp (640px, product page). Rejected products get no photo
(the app shows its clean default tile) – never a raw photo with hands, tables or an open pack.
Usage: off_packshots_finalize.py <scores-glob> <cutout-dir> <reject-list.txt> [manual-accept-list.txt]"""
import glob, json, os, sys
from PIL import Image
sc = {}
for f in glob.glob(sys.argv[1]): sc.update(json.load(open(f)))
reject = set(open(sys.argv[3]).read().split()) if len(sys.argv) > 3 and os.path.exists(sys.argv[3]) else set()
# borderline cut-outs (round tubs, bottles score lower on compactness) that passed a manual visual review
accept = set(open(sys.argv[4]).read().split()) if len(sys.argv) > 4 and os.path.exists(sys.argv[4]) else set()
OUT = 'public/img/p'
for f in glob.glob(f'{OUT}/*.webp'): os.remove(f)
ok = 0
for code, v in sc.items():
    good = (code in accept or (v.get('main', 0) >= 0.985 and v.get('fill', 0) >= 0.78 and 0.15 <= v.get('cover', 0) <= 0.95)) and code not in reject
    if not good: continue
    im = Image.open(os.path.join(sys.argv[2], code + '.png')).convert('RGB')
    for name, px, q in ((f'{code}.webp', 320, 78), (f'{code}@2.webp', 640, 80)):
        t = im.copy(); t.thumbnail((px, px)); t.save(f'{OUT}/{name}', 'WEBP', quality=q, method=6)
    ok += 1
print('accepted', ok, 'of', len(sc))
