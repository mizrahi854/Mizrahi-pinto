# Download the chosen Commons image per slug -> public/img/g/<slug>.webp (240px list thumb) + <slug>@2.webp (720px product page)
# and write src/data/genericImages.json: slug -> {credit, foods (starter ids), names (Tzameret base names)}
import json, io, sys, os, time, urllib.request
from PIL import Image
from rembg import remove, new_session
SESS = new_session('isnet-general-use')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from image_concepts import C
cand = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/img/gen/candidates_merged.json'))
choice = json.load(open('/tmp/claude-0/img/gen/choice.json'))   # slug -> candidate index
OUT = 'public/img/g'; os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'ImageLicenseLookup/1.0 (generic client)'}
man = {}
for slug, idx in choice.items():
    c = cand[slug][idx]
    src = c['thumb'].replace('/400px-', '/500px-') if '/400px-' in c['thumb'] else c['url']
    _, ids, names = C[slug]
    if os.path.exists(f'{OUT}/{slug}@2.webp'):
        man[slug] = {'title': c['title'], 'author': c['artist'], 'license': c['license'], 'page': c['page'], 'foods': ids, 'names': names}; continue
    raw = None
    cache = f'/tmp/claude-0/img/cthumbs2/{slug}_{idx}.jpg'
    if os.path.exists(cache): raw = open(cache, 'rb').read()
    else: time.sleep(4)
    for u in ([] if raw else (src, c['url'])):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: raw = r.read(); break
        except Exception as e: print('retry', slug, e)
    if not raw: print('FAIL', slug); continue
    src_im = Image.open(io.BytesIO(raw)).convert('RGB')
    # cut the food out and centre it on pure white in a square, like a studio packshot
    cut = remove(src_im, session=SESS)
    bbox = cut.getchannel('A').point(lambda a: 255 if a > 128 else 0).getbbox() or (0, 0, *cut.size)
    cut = cut.crop(bbox); w, h = cut.size; side = int(max(w, h) * 1.18)
    sq = Image.new('RGBA', (side, side), (255, 255, 255, 255)); sq.alpha_composite(cut, ((side - w) // 2, (side - h) // 2))
    im = sq.convert('RGB')
    for name, px, q in ((f'{slug}.webp', 320, 78), (f'{slug}@2.webp', 640, 80)):
        t = im.copy(); t.thumbnail((px, px)); t.save(f'{OUT}/{name}', 'WEBP', quality=q, method=6)
    _, ids, names = C[slug]
    man[slug] = {'title': c['title'], 'author': c['artist'], 'license': c['license'], 'page': c['page'], 'foods': ids, 'names': names}
    print('ok', slug, flush=True)
json.dump(man, open('src/data/genericImages.json', 'w'), ensure_ascii=False, indent=1)
print('total', len(man))
