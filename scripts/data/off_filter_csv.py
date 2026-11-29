import csv, sys, json
csv.field_size_limit(10**9)
r = csv.reader(sys.stdin, delimiter='\t', quoting=csv.QUOTE_NONE)
head = next(r)
ix = {k: i for i, k in enumerate(head)}
want = ['code', 'product_name', 'generic_name', 'quantity', 'brands', 'categories_tags', 'countries_tags', 'allergens', 'serving_size', 'serving_quantity', 'product_quantity', 'image_small_url', 'image_url', 'energy-kcal_100g', 'energy_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'proteins_100g', 'last_modified_t']
ci = ix['countries_tags']
n = kept = 0
with open(sys.argv[1], 'w') as out:
    for row in r:
        n += 1
        if len(row) <= ci or 'en:israel' not in row[ci]:
            continue
        out.write(json.dumps({k: (row[ix[k]] if ix[k] < len(row) else '') for k in want}, ensure_ascii=False) + '\n')
        kept += 1
print('rows', n, 'israel', kept, flush=True)
