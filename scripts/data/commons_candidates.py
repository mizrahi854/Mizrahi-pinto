import json, sys, time, urllib.request, urllib.parse, re
sys.path.insert(0, '/tmp/claude-0/img/scripts')
from concepts import C
UA = 'ImageLicenseLookup/1.0 (generic client)'
OK = re.compile(r'^(cc0|pd|public domain|cc[- ]by(-sa)?[- ]?(1|2|2\.5|3|4)\.0?)', re.I)
out = {}
for slug, (q, _, _) in C.items():
    params = {'action': 'query', 'format': 'json', 'generator': 'search', 'gsrnamespace': 6, 'gsrlimit': 12, 'gsrsearch': f'{q} filetype:bitmap',
              'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size|mime', 'iiurlwidth': 400}
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=40) as r:
                d = json.load(r); break
        except Exception:
            time.sleep(5 * (attempt + 1)); d = {}
    cands = []
    for p in sorted((d.get('query') or {}).get('pages', {}).values(), key=lambda x: x.get('index', 99)):
        ii = (p.get('imageinfo') or [{}])[0]
        md = ii.get('extmetadata') or {}
        lic = (md.get('LicenseShortName') or {}).get('value', '')
        if not OK.match(lic.strip()) or 'nc' in lic.lower() or 'nd' in lic.lower().replace('and', ''):
            continue
        if ii.get('mime') not in ('image/jpeg', 'image/png', 'image/webp') or ii.get('width', 0) < 500:
            continue
        artist = re.sub('<[^>]+>', '', (md.get('Artist') or {}).get('value', '')).strip()[:80]
        cands.append({'title': p['title'], 'thumb': ii.get('thumburl'), 'url': ii.get('url'), 'page': ii.get('descriptionurl'), 'license': lic, 'artist': artist or 'unknown'})
        if len(cands) >= 6: break
    out[slug] = cands
    print(slug, len(cands), flush=True)
    time.sleep(1.2)
json.dump(out, open('/tmp/claude-0/img/gen/candidates.json', 'w'), ensure_ascii=False, indent=1)
