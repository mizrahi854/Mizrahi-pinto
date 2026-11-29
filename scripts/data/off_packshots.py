"""Clean packshots from Open Food Facts front photos (CC BY-SA – modification allowed with attribution):
download the 400px front image once, cut the product out (rembg / isnet), centre it on pure white with even
padding, and score the cut so bad results (open packs, hands, several objects, failed masks) can be rejected."""
import io, json, os, sys, re, urllib.request, numpy as np
from PIL import Image, ImageFilter
from concurrent.futures import ThreadPoolExecutor
BASE = 'https://images.openfoodfacts.org/images/products/'
items = json.load(open('/tmp/claude-0/co/shown_codes.json'))
lo, hi = int(sys.argv[1]), int(sys.argv[2])
items = items[lo:hi]
RAW, OUT = '/tmp/claude-0/pk/raw', '/tmp/claude-0/pk/out'
def dl(it):
    code, rel = it; fn = f'{RAW}/{code}.jpg'
    if os.path.exists(fn): return
    url = BASE + re.sub(r'\.(100|200|400)\.jpg$', '.400.jpg', rel)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'MizrahiPinto/1.0 (image cache)'}), timeout=40) as r: open(fn, 'wb').write(r.read())
    except Exception as e: print('dl-fail', code, e, file=sys.stderr)
with ThreadPoolExecutor(6) as ex: list(ex.map(dl, items))
from rembg import remove, new_session
from scipy import ndimage
sess = new_session('isnet-general-use')
res = {}
for code, _ in items:
    fn = f'{RAW}/{code}.jpg'
    if not os.path.exists(fn) or os.path.exists(f'{OUT}/{code}.png'):
        continue
    try:
        im = Image.open(fn).convert('RGB')
        m = np.array(remove(im, session=sess, only_mask=True, post_process_mask=True)).astype(np.float32) / 255
        hard = m > 0.5
        cover = hard.mean()
        lab, n = ndimage.label(hard)
        sizes = ndimage.sum(hard, lab, range(1, n + 1)) if n else [0]
        main = max(sizes) / max(1, hard.sum())
        ys, xs = np.where(hard)
        if len(xs) == 0: res[code] = {'ok': False, 'why': 'empty'}; continue
        bbox = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        fill = hard[bbox[1]:bbox[3], bbox[0]:bbox[2]].mean()        # solidity: packs are compact shapes
        edge = np.concatenate([hard[0], hard[-1], hard[:, 0], hard[:, -1]]).mean()  # touching the frame = cropped / failed
        rgba = im.copy(); rgba.putalpha(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)))
        cut = rgba.crop(bbox)
        w, h = cut.size; side = int(max(w, h) * 1.16)
        sq = Image.new('RGBA', (side, side), (255, 255, 255, 255)); sq.alpha_composite(cut, ((side - w) // 2, (side - h) // 2))
        sq.convert('RGB').save(f'{OUT}/{code}.png')
        res[code] = {'cover': round(float(cover), 3), 'main': round(float(main), 3), 'fill': round(float(fill), 3), 'edge': round(float(edge), 3)}
    except Exception as e:
        res[code] = {'ok': False, 'why': str(e)[:60]}
json.dump(res, open(f'/tmp/claude-0/pk/score_{lo}.json', 'w'))
print('done', lo, hi, len(res))
