# Download the chosen Commons image per slug -> public/img/g/<slug>.webp (240px list thumb) + <slug>@2.webp (720px product page)
# and write src/data/genericImages.json: slug -> {credit, foods (starter ids), names (Tzameret base names)}
import json, io, sys, os, urllib.request
from PIL import Image
sys.path.insert(0, '/tmp/claude-0/img/scripts')
from concepts import C
cand = json.load(open('/tmp/claude-0/img/gen/candidates.json'))
choice = json.load(open('/tmp/claude-0/img/gen/choice.json'))   # slug -> candidate index
OUT = 'public/img/g'; os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'ImageLicenseLookup/1.0 (generic client)'}
man = {}
for slug, idx in choice.items():
    c = cand[slug][idx]
    src = c['thumb'].replace('/400px-', '/960px-') if '/400px-' in c['thumb'] else c['url']
    raw = None
    for u in (src, c['url']):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: raw = r.read(); break
        except Exception as e: print('retry', slug, e)
    if not raw: print('FAIL', slug); continue
    im = Image.open(io.BytesIO(raw)).convert('RGB')
    # centre-crop to 4:3 so every tile frames the food the same way
    w, h = im.size; tw, th = (w, int(w*3/4)) if w*3/4 <= h else (int(h*4/3), h)
    im = im.crop(((w-tw)//2, (h-th)//2, (w-tw)//2 + tw, (h-th)//2 + th))
    for name, px, q in ((f'{slug}.webp', 320, 74), (f'{slug}@2.webp', 720, 78)):
        t = im.copy(); t.thumbnail((px, px)); t.save(f'{OUT}/{name}', 'WEBP', quality=q, method=6)
    _, ids, names = C[slug]
    man[slug] = {'title': c['title'], 'author': c['artist'], 'license': c['license'], 'page': c['page'], 'foods': ids, 'names': names}
    print('ok', slug, flush=True)
json.dump(man, open('src/data/genericImages.json', 'w'), ensure_ascii=False, indent=1)
print('total', len(man))
