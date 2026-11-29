"""Download each Open Food Facts front photo once (400 px) and store an optimised WebP thumbnail.
Licence: CC BY-SA 3.0 (Open Food Facts contributors) – copies are allowed with attribution.
Skips files that already exist (no duplicate downloads); polite: 4 parallel requests to the static image server."""
import json, sys, os, io, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
DATA, OUT, MANIFEST = sys.argv[1], sys.argv[2], sys.argv[3]
UA = 'MizrahiPinto/2.0 (image import; generic client)'
d = json.load(open(DATA))
base = d['img']
os.makedirs(OUT, exist_ok=True)
man = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}

def work(row):
    code, img = row[0], row[8]
    if not img:
        return None
    path = os.path.join(OUT, f'{code}.webp')
    src = base + img.replace('.200.jpg', '.400.jpg')
    if os.path.exists(path) and man.get(code, {}).get('src') == src:
        return code, man[code]
    for attempt in range(3):
        try:
            req = urllib.request.Request(src, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                raw = r.read()
            im = Image.open(io.BytesIO(raw))
            im = ImageOps.exif_transpose(im).convert('RGB')
            im.thumbnail((240, 240), Image.LANCZOS)
            im.save(path, 'WEBP', quality=74, method=6)
            return code, {'src': src, 'page': f'https://world.openfoodfacts.org/product/{code}', 'credit': 'Open Food Facts contributors', 'license': 'CC BY-SA 3.0', 'w': im.width, 'h': im.height}
        except Exception:
            time.sleep(2 * (attempt + 1))
    return code, None

rows = d['items']
ok = fail = 0
with ThreadPoolExecutor(4) as ex:
    for i, res in enumerate(ex.map(work, rows)):
        if res is None:
            continue
        code, meta = res
        if meta: man[code] = meta; ok += 1
        else: fail += 1
        if i % 500 == 0:
            print(i, ok, fail, flush=True)
            json.dump(man, open(MANIFEST, 'w'))
json.dump(man, open(MANIFEST, 'w'))
print('done ok', ok, 'fail', fail, flush=True)
