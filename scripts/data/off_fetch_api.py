import json, os, sys, time, urllib.request, urllib.error
OUT = sys.argv[1]
UA = 'MizrahiPinto/2.0 (food import; generic client)'
FIELDS = 'code,product_name,product_name_he,product_name_en,generic_name_he,brands,quantity,product_quantity,serving_quantity,serving_size,image_front_small_url,image_front_url,nutriments,nutrition_data_per,categories_tags,allergens_tags,countries_tags,last_modified_t'
BASE = 'https://il.openfoodfacts.org/api/v2/search?countries_tags_en=israel&page_size=100&sort_by=code&fields=' + FIELDS + '&page='
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=90) as r:
        body = r.read()
    return json.loads(body)
page, pages, fails = 1, None, 0
while True:
    path = f'{OUT}/page-{page:03d}.json'
    if os.path.exists(path):
        d = json.load(open(path))
        pages = pages or max(1, (d.get('count', 0) + 99) // 100)
        page += 1
        if pages and page > pages: break
        continue
    try:
        d = get(BASE + str(page))
        json.dump(d, open(path, 'w'), ensure_ascii=False)
        pages = max(1, (d.get('count', 0) + 99) // 100)
        print(f'page {page}/{pages}: {len(d.get("products", []))}', flush=True)
        fails = 0; page += 1
        if page > pages: break
        time.sleep(7)
    except Exception as e:
        fails += 1
        wait = min(120, 10 * fails)
        print(f'page {page} failed ({type(e).__name__}); retry in {wait}s', flush=True)
        if fails > 40: print('giving up'); break
        time.sleep(wait)
print('done', flush=True)
