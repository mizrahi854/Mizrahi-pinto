"""Fill missing image / Hebrew name per product via the OFF product API (≤ 60 req/min, resumable)."""
import json, sys, time, urllib.request, re, os
DATA, CACHE = sys.argv[1], sys.argv[2]
HE = re.compile(r'[֐-׿]')
UA = 'MizrahiPinto/2.0 (food import; generic client)'
cache = {}
if os.path.exists(CACHE):
    for line in open(CACHE):
        try: d = json.loads(line); cache[d['code']] = d
        except Exception: pass
items = json.load(open(DATA))['items']
todo = [r[0] for r in items if (not r[8] or not HE.search(r[1])) and r[0] not in cache]
print('todo', len(todo), 'cached', len(cache), flush=True)
out = open(CACHE, 'a')
for i, code in enumerate(todo):
    url = f'https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=code,product_name_he,generic_name_he,image_front_small_url'
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.loads(r.read())
            p = d.get('product') or {}
            out.write(json.dumps({'code': code, 'he': p.get('product_name_he') or p.get('generic_name_he') or '', 'img': p.get('image_front_small_url') or ''}, ensure_ascii=False) + '\n'); out.flush()
            break
        except Exception as e:
            time.sleep(5 * (attempt + 1))
    if i % 200 == 0: print(i, flush=True)
    time.sleep(0.62)
print('done', flush=True)
