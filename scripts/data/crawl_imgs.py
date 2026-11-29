# Generic crawler: BFS over a site's product section, collecting <img> URLs whose filename/alt carries an EAN-13 (729…)
import re, sys, json, time, urllib.request, urllib.parse, html
site, start, prefix, out = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36'}
seen, queue, found = set(), [start], {}
maxpages = int(sys.argv[5]) if len(sys.argv) > 5 else 400
while queue and len(seen) < maxpages:
    u = queue.pop(0)
    if u in seen: continue
    seen.add(u)
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40) as r: t = r.read().decode('utf-8', 'replace')
    except Exception as e:
        print('ERR', u[:90], e, file=sys.stderr); continue
    for m in re.finditer(r'<img[^>]+>', t):
        tag = m.group(0)
        src = re.search(r'(?:data-src|src)="([^"]+)"', tag)
        if not src: continue
        s = html.unescape(src.group(1)); alt = re.search(r'alt="([^"]*)"', tag)
        dec = urllib.parse.unquote(s)
        code = re.search(r'(?<!\d)(729\d{10})(?!\d)', dec)
        if code:
            found.setdefault(code.group(1), {'img': urllib.parse.urljoin(u, s), 'alt': html.unescape(alt.group(1)) if alt else '', 'page': u})
    for h in re.findall(r'href="([^"#]+)"', t):
        a = urllib.parse.urljoin(u, html.unescape(h)).split('?')[0]
        if a.startswith(site) and urllib.parse.unquote(a[len(site):]).startswith(prefix) and a not in seen:
            queue.append(a)
    time.sleep(0.4)
    print(len(seen), len(found), file=sys.stderr, flush=True)
json.dump(found, open(out, 'w'), ensure_ascii=False, indent=1)
print('pages', len(seen), 'products', len(found))
