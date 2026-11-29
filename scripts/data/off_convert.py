"""Open Food Facts (Israel) -> compact app dataset. Only products with label nutrition values (per 100 g/ml).
Values are taken as-is from the product record; missing/invalid values stay null (never invented)."""
import json, glob, re, sys, collections
RAW, OUT = sys.argv[1], sys.argv[2]
IMG = 'https://images.openfoodfacts.org/images/products/'
HE = re.compile(r'[֐-׿]')

def num(v):
    try:
        x = float(v)
        return x if x == x and x >= 0 else None
    except Exception:
        return None

CATS = [
    ('drinks', ['beverages', 'waters', 'juices', 'sodas', 'coffees', 'teas', 'plant-based-milks', 'alcoholic']),
    ('dairy', ['dairies', 'dairy', 'cheeses', 'yogurts', 'milks', 'cottage', 'desserts-lactes', 'creams', 'butters']),
    ('snacks', ['snacks', 'sweet-snacks', 'salty-snacks', 'chocolates', 'confectioneries', 'candies', 'biscuits', 'cakes', 'chips', 'crackers', 'ice-creams', 'cereal-bars', 'wafers', 'pastries', 'halva']),
    ('meat', ['meats', 'poultry', 'fishes', 'seafood', 'sausages', 'tunas', 'canned-fish']),
    ('eggs', ['eggs']),
    ('bread', ['breads', 'pitas', 'flatbreads', 'rusks', 'toasts']),
    ('carbs', ['cereals', 'pastas', 'rices', 'noodles', 'flours', 'breakfast-cereals', 'couscous', 'grains', 'legumes', 'pulses']),
    ('produce', ['fruits', 'vegetables', 'canned-vegetables', 'dried-fruits', 'salads', 'pickles']),
    ('fats', ['fats', 'oils', 'spreads', 'nuts', 'seeds', 'tahini', 'sesame-pastes', 'nut-butters', 'peanut-butters', 'mayonnaises']),
    ('protein', ['protein', 'meat-alternatives', 'tofu', 'hummus']),
    ('meals', ['meals', 'prepared', 'frozen-foods', 'soups', 'sauces', 'pizzas', 'sandwiches', 'condiments']),
]
NAME_CATS = [
    ('drinks', r'משקה|מיץ|קולה|סודה|נקטר|לימונדה|בירה|יין|מים |מים$|קפה|תה |אייס|drink|juice|cola|water|coffee|tea\b'),
    ('dairy', r'גבינ|יוגורט|קוטג|חלב|מעדן|שמנת|לבנה|בולגרית|צפתית|פודינג|יופלה|דנונה|פטה|פרמזן|מוצרלה|ריקוטה|cheese|yogurt|milk|feta|parmesan|mozzarella|labaneh'),
    ('snacks', r'שוקולד|חטיף|במבה|ביסלי|צ.יפס|עוגי|עוגה|וופל|ופל|סוכרי|ממתק|קרקר|פרצל|גלידה|ארטיק|חלבה|מסטיק|קרמבו|גומי|סוכר|ריבה|דבש|chocolate|snack|chips|cookie|wafer|candy|gumm|krembo|sugar|jam|honey|biscuit|bar\b|crisps|popcorn'),
    ('bread', r'לחם|לחמני|לחמית|פיתה|פיתות|טורטיה|לאפה|בגט|חלה|פריכי|bread|pita|tortilla|wrap|lachmit|crispbread|toast'),
    ('carbs', r'פסטה|ספגטי|אטרי|אורז|קוסקוס|פתיתים|קורנפלקס|דגני|גרנולה|שיבולת|קמח|בורגול|קינואה|עדשים|pasta|rice|cereal|oat|granola|noodle|flour|couscous|lentil'),
    ('fats', r'טחינה|שמן|חמאת|ממרח בוטנים|אגוז|שקד|קשיו|בוטנים|גרעינים|oil|tahini|tehina|nut|almond|seeds|butter'),
    ('meat', r'טונה|עוף|הודו|בשר|נקניק|קבנוס|סלמון|דג |דגים|פסטרמה|שניצל|קבב|המבורגר|צ.וריסו|סרדינ|tuna|chicken|beef|salmon|sausage|kabab|kebab|bratwurst|burger|biltong|sardine|turkey|salami'),
    ('protein', r'חומוס|טופו|חלבון|קריאטין|protein|tofu|hummus|whey|creatine'),
    ('produce', r'ירקות|פירות|תפוח|בננה|עגבני|מלפפון|זית|חמוצ|תירס|אפונה|שעועית|אננס|פטריות|vegetable|fruit|olive|pineapple|corn|pickle|mushroom|tomato'),
    ('meals', r'רוטב|מרק|ממרח|קטשופ|חרדל|פיצה|בורקס|אמבה|חזרת|אלף האיים|מיונז|תבלין|sauce|soup|ketchup|amba|dressing|spice|seasoning|mustard'),
]
def serving_label(ss, sq, basis):
    # "1 bag (60 g)" -> "60 ג׳"; Hebrew labels are kept; unknown formats fall back to the numeric quantity
    ss = (ss or '').strip()
    if ss and HE.search(ss) and len(ss) <= 24:
        return ss
    if sq:
        v = int(sq) if float(sq).is_integer() else round(sq, 1)
        return f'{v} {"מ״ל" if basis == "ml" else "ג׳"}'
    return None

def category(tags, name=''):
    t = ' '.join(tags or [])
    for c, keys in CATS:
        if any(f'en:{k}' in t or f':{k}' in t for k in keys):
            return c
    n = (name or '').lower()
    for c, rx in NAME_CATS:
        if re.search(rx, n):
            return c
    return 'other'

ALLERG = {'milk': 'חלב', 'eggs': 'ביצים', 'peanuts': 'בוטנים', 'nuts': 'אגוזים', 'sesame-seeds': 'שומשום', 'soybeans': 'סויה', 'fish': 'דגים', 'gluten': 'גלוטן', 'crustaceans': 'סרטנים', 'molluscs': 'רכיכות', 'celery': 'סלרי', 'mustard': 'חרדל', 'sulphur-dioxide-and-sulphites': 'סולפיטים', 'lupin': 'תורמוס'}

def records():
    # 1) API pages (have product_name_he) 2) the official CSV export filtered to Israel
    api = {}
    for f in sorted(glob.glob(RAW + '/page-*.json')):
        for p in json.load(open(f)).get('products', []):
            api[str(p.get('code'))] = p
            yield p
    if len(sys.argv) > 3:
        for line in open(sys.argv[3]):
            c = json.loads(line)
            if c['code'] in api:
                continue
            yield {
                'code': c['code'], 'product_name': c['product_name'], 'generic_name_he': c['generic_name'] if HE.search(c['generic_name'] or '') else None,
                'brands': c['brands'], 'quantity': c['quantity'], 'serving_size': c['serving_size'], 'serving_quantity': c['serving_quantity'],
                'product_quantity': c['product_quantity'], 'image_front_small_url': c['image_small_url'], 'image_front_url': c['image_url'],
                'categories_tags': (c['categories_tags'] or '').split(','), 'allergens_tags': (c['allergens'] or '').split(','),
                'nutriments': {'energy-kcal_100g': c['energy-kcal_100g'], 'energy_100g': c['energy_100g'], 'proteins_100g': c['proteins_100g'],
                               'carbohydrates_100g': c['carbohydrates_100g'], 'fat_100g': c['fat_100g'], 'fiber_100g': c['fiber_100g']},
            }

seen, rows = {}, []
stats = collections.Counter()
if True:
    for p in records():
        stats['raw'] += 1
        code = re.sub(r'\D', '', str(p.get('code') or ''))
        if len(code) < 6 or code in seen:
            stats['dup_or_bad_code'] += 1; continue
        names = [p.get('product_name_he'), p.get('generic_name_he'), p.get('product_name'), p.get('product_name_en')]
        names = [n.strip() for n in names if isinstance(n, str) and n.strip()]
        he = next((n for n in names if HE.search(n)), None)
        name = he or (names[0] if names else None)
        if not name:
            stats['no_name'] += 1; continue
        en = next((n for n in names if not HE.search(n) and n != name), None)
        m = p.get('nutriments') or {}
        kcal = num(m.get('energy-kcal_100g'))
        if kcal is None and num(m.get('energy_100g')) is not None and (m.get('energy_unit') in (None, 'kJ', 'kj')):
            kcal = round(num(m.get('energy_100g')) / 4.184)
        prot, carb, fat, fib = (num(m.get(k)) for k in ('proteins_100g', 'carbohydrates_100g', 'fat_100g', 'fiber_100g'))
        # sanity limits per 100 g – an impossible value is dropped (kept unknown), never "fixed"
        if kcal is not None and kcal > 920: kcal = None
        if kcal is not None: kcal = int(round(kcal))
        prot, carb, fat, fib = [v if v is not None and v <= 100 else None for v in (prot, carb, fat, fib)]
        if all(v is not None for v in (prot, carb, fat)) and prot + carb + fat > 105:
            prot = carb = fat = None
        prot, carb, fat, fib = [round(v, 1) if v is not None else None for v in (prot, carb, fat, fib)]
        if kcal is None and prot is None and carb is None and fat is None:
            stats['no_nutrition'] += 1; continue
        q = (p.get('quantity') or '').lower()
        basis = 'ml' if re.search(r'\d\s*(ml|מ"ל|מ״ל|ליטר|l)\b', q) and not re.search(r'\d\s*(g|gr|ג)\b', q) else 'g'
        sq, pq = num(p.get('serving_quantity')), num(p.get('product_quantity'))
        img = p.get('image_front_small_url') or p.get('image_front_url') or ''
        img = img[len(IMG):] if img.startswith(IMG) else ''
        brand = (p.get('brands') or '').split(',')[0].strip() or None
        allergens = sorted({ALLERG[t.split(':', 1)[1]] for t in (p.get('allergens_tags') or []) if ':' in t and t.split(':', 1)[1] in ALLERG})
        # near-duplicate: same name + brand + kcal → keep the one with a photo
        key = (re.sub(r'\W+', '', name.lower()), (brand or '').lower(), kcal)
        if key in seen:
            prev = seen[key]
            if not prev[8] and img:
                prev[8] = img
            stats['near_dup'] += 1
            continue
        row = [code, name, en, brand, category(p.get('categories_tags'), name), basis,
               [kcal, prot, carb, fat, fib],
               [round(sq, 1) if sq and 0 < sq < 2000 else None, serving_label(p.get('serving_size'), sq, basis), round(pq, 1) if pq and 0 < pq < 10000 else None],
               img, allergens]
        seen[code] = True; seen[key] = row
        rows.append(row)
        stats['kept'] += 1
        if img: stats['with_image'] += 1
# merge the per-product enrichment (Hebrew name / front image from the product API)
if len(sys.argv) > 4:
    enr = {}
    for line in open(sys.argv[4]):
        try:
            d = json.loads(line); enr[d['code']] = d
        except Exception:
            pass
    for r in rows:
        e = enr.get(r[0])
        if not e:
            continue
        he = (e.get('he') or '').strip()
        if he and HE.search(he) and not HE.search(r[1]):
            r[2] = r[2] or r[1]
            r[1] = he
            stats['he_from_api'] += 1
        img = e.get('img') or ''
        if img.startswith(IMG) and not r[8]:
            r[8] = img[len(IMG):]
            stats['img_from_api'] += 1
    stats['with_image'] = sum(1 for r in rows if r[8])
# local optimised WebP thumbnail present? (built by scripts/data/off_thumbs.py)
if len(sys.argv) > 5:
    import os
    for r in rows:
        r.append(1 if r[8] and os.path.exists(os.path.join(sys.argv[5], r[0] + '.webp')) else 0)
    stats['with_thumb'] = sum(1 for r in rows if r[-1])
json.dump({'v': 1, 'source': 'Open Food Facts (ODbL 1.0; images CC BY-SA 3.0)', 'img': IMG, 'items': rows}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(dict(stats), collections.Counter(r[4] for r in rows).most_common())
