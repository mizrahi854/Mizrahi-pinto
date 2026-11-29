"""
Company packshots (used with the manufacturer's permission, for the demo).
Input, either or both:
  --dir  <folder>   image files named <barcode>.<jpg|png|webp>   (e.g. a folder the company sent)
  --json <file>     {"<barcode>": {"img": "<url>", "page": "<product page>"}}   (from scripts/data/crawl_imgs.py)
  --brand <name>    credit line, e.g. "טרה"
Output: public/img/b/<barcode>.webp (240px, lists) + <barcode>@2.webp (640px, product page) on a white
background, and src/data/brandImages.json (barcode -> brand, page). Existing files are skipped (no re-downloads).
Only barcodes that exist in public/data/off-il.json are imported, so an image can never land on the wrong product.
"""
import argparse, io, json, os, urllib.request, urllib.parse
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('--dir'); ap.add_argument('--json'); ap.add_argument('--brand', required=True); a = ap.parse_args()
OUT = 'public/img/b'; MAN = 'src/data/brandImages.json'; os.makedirs(OUT, exist_ok=True)
rows = json.load(open('public/data/off-il.json')); rows = rows['items'] if isinstance(rows, dict) else rows
codes = {r[0] for r in rows}
man = json.load(open(MAN)) if os.path.exists(MAN) else {}
src = {}
if a.dir:
    for f in os.listdir(a.dir):
        code, ext = os.path.splitext(f)
        if ext.lower() in ('.jpg', '.jpeg', '.png', '.webp'): src[code] = {'path': os.path.join(a.dir, f), 'page': ''}
if a.json:
    for code, v in json.load(open(a.json)).items(): src.setdefault(code, {'url': v['img'], 'page': v.get('page', '')})
ok = skip = miss = 0
for code, v in src.items():
    if code not in codes: miss += 1; continue
    if os.path.exists(f'{OUT}/{code}@2.webp'): skip += 1; man[code] = man.get(code) or {'brand': a.brand, 'page': v['page']}; continue
    try:
        raw = open(v['path'], 'rb').read() if 'path' in v else urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(v['url'], safe=':/%?=&'), headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        im = Image.open(io.BytesIO(raw)).convert('RGBA')
        bbox = im.getchannel('A').getbbox() or (0, 0, *im.size); im = im.crop(bbox)       # trim transparent margins
        bg = Image.new('RGBA', im.size, 'white'); bg.alpha_composite(im); im = bg.convert('RGB')
        for name, px in ((f'{code}.webp', 240), (f'{code}@2.webp', 640)):
            t = im.copy(); t.thumbnail((px, px)); t.save(f'{OUT}/{name}', 'WEBP', quality=80, method=6)
        man[code] = {'brand': a.brand, 'page': v['page']}; ok += 1
    except Exception as e:
        print('FAIL', code, e)
json.dump(dict(sorted(man.items())), open(MAN, 'w'), ensure_ascii=False, indent=1)
print(f'{a.brand}: imported {ok}, already had {skip}, not in database {miss}, total brand images {len(man)}')
