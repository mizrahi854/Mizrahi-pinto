import json, re, sys
src, out = sys.argv[1], sys.argv[2]
F = json.load(open(src + '/foods.json'))['result']['records']
U = {u['smlmida']: u['shmmida'].replace('  ', ' ').strip() for u in json.load(open(src + '/units.json'))['result']['records']}
W = json.load(open(src + '/weights.json'))['result']['records']
por = {}
for w in W:
    lab = U.get(w['mida'])
    if not lab or lab in ('גרמים', 'קילוגרם'):
        continue
    try:
        g = float(w['mishkal'])
    except Exception:
        continue
    if g <= 0 or g > 3000:
        continue
    por.setdefault(str(w['mmitzrach']), []).append((lab, round(g, 1)))

MEALS = r'חמין|קובה|ממולא|תבשיל|קציצ|מרק|פשטיד|שניצל|קוסקוס ביתי|מוג.רביה|שקשוקה|מפרום|גפילטע|קוגל|לזניה|מוסקה|סלט |פיצה|המבורגר|שווארמה|סושי|בורקס|ג.חנון|מלוואח|פלאפל|סביח|מג.דרה|אורז מבושל|פסטה מבושלת|ספגטי|צלי|עוף ממולא|כבד קצוץ|חומוס|טחינה'
DRINKS = r'^(משקה|מיץ|קפה|תה |תה,|בירה|יין|סודה|נקטר|לימונדה|קולה|שוקו|מים |משקה)|משקה'
SNACKS = r'עוג|עוגי|שוקולד|ופל|במבה|ביסלי|גלידה|חטיף|סוכרי|ממתק|קרקר|צ.יפס|פופקורן|חלבה|רוגלך|בייגל|מאפה|דונאט|סופגני|קרמבו|פודינג|מעדן'

def cat(code, name):
    d = str(code)[0]
    if re.search(DRINKS, name): return 'drinks'
    if re.search(SNACKS, name): return 'snacks'
    if re.search(MEALS, name): return 'meals'
    return {'1': 'dairy', '2': 'meat', '3': 'eggs', '4': 'protein', '5': 'carbs', '6': 'produce', '7': 'produce', '8': 'fats', '9': 'snacks'}.get(d, 'custom')

def n(v):
    if v is None or v == '': return None
    try:
        x = float(v)
    except Exception:
        return None
    return round(x, 1) if x >= 0 else None

items, skipped = [], 0
for f in F:
    name = (f['shmmitzrach'] or '').strip().rstrip(',').strip()
    if not name or name.startswith('FFQ') or f['food_energy'] in (None, ''):
        skipped += 1
        continue
    name = re.sub(r'\s+', ' ', name).replace(' ,', ',')
    ps = []
    seen = set()
    for lab, g in sorted(por.get(str(f['Code']), []), key=lambda x: x[1]):
        if lab in seen: continue
        seen.add(lab); ps.append([lab, g])
    kc = n(f['food_energy'])
    items.append([f['Code'], name, (f.get('english_name') or '').strip(), cat(f['smlmitzrach'], name),
                  round(kc) if kc is not None else None, n(f['protein']), n(f['carbohydrates']), n(f['total_fat']), n(f['total_dietary_fiber']), ps[:6]])
json.dump({'source': 'מאגר צמרת – משרד הבריאות, data.gov.il (רישיון פתוח, ציון המקור)', 'updated': '2023-03-21', 'items': items},
          open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
import collections
print(len(items), 'skipped', skipped, collections.Counter(i[3] for i in items))
