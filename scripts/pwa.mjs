// Post-processes the Expo web export into an installable iOS/Android PWA for GitHub Pages.
// - manifest + apple meta tags (Add to Home Screen → full screen, icon, name)
// - viewport-fit=cover so safe-area insets (Dynamic Island / home indicator) work
// - 404.html = index.html so deep links work on GitHub Pages; .nojekyll keeps the _expo folder
import { readFileSync, writeFileSync, copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

const DIST = 'dist';
const BASE = process.env.EXPO_BASE_URL ?? '/Mizrahi-pinto';
const icon = 'assets/icon.png';

const resize = (size, out) => {
  try {
    execFileSync('python3', ['-c', `from PIL import Image; Image.open('${icon}').convert('RGB').resize((${size},${size}), Image.LANCZOS).save('${DIST}/${out}')`]);
  } catch {
    copyFileSync(icon, `${DIST}/${out}`); // fallback: full-size icon
  }
};
resize(180, 'apple-touch-icon.png');
resize(192, 'icon-192.png');
resize(512, 'icon-512.png');

writeFileSync(`${DIST}/manifest.webmanifest`, JSON.stringify({
  name: 'MIZRAHI FITNESS',
  short_name: 'MIZRAHI',
  lang: 'he',
  dir: 'rtl',
  start_url: `${BASE}/`,
  scope: `${BASE}/`,
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#0B0705',
  theme_color: '#0B0705',
  icons: [
    { src: `${BASE}/icon-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `${BASE}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
}, null, 2));

let html = readFileSync(`${DIST}/index.html`, 'utf8');
html = html.replace(/<html[^>]*>/, '<html lang="he" dir="rtl">');
html = html.replace(/<meta name="viewport"[^>]*>/, '');
html = html.replace(/<title>[^<]*<\/title>/, '<title>MIZRAHI FITNESS</title>');
const head = `
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0B0705">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="MIZRAHI">
<link rel="apple-touch-icon" href="${BASE}/apple-touch-icon.png">
<link rel="manifest" href="${BASE}/manifest.webmanifest">
<style>html,body{background:#070403;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}</style>
`;
html = html.replace('</head>', `${head}</head>`);
// first paint (before the JS bundle runs): show the same splash artwork instead of a black screen
html = html.replace('</head>', `<style>html,body{background:#8A2B03}#root:empty{min-height:100vh;background:#8A2B03 url(${BASE}/splash.jpg) center/cover no-repeat}</style></head>`);
writeFileSync(`${DIST}/index.html`, html);
// ---- offline: service worker. Precache only the app shell (small, so updates install fast on phones);
// product images and the food dataset are cached on first use (thousands of files must never block an update).
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(DIST).map((f) => '/' + relative(DIST, f).split('\\').join('/')).filter((f) => !f.endsWith('.map') && f !== '/404.html' && f !== '/sw.js' && !f.startsWith('/img/') && !f.startsWith('/data/'));
const version = Date.now().toString(36);
writeFileSync(`${DIST}/sw.js`, `
const CACHE = 'mp-${version}';
const BASE = '${BASE}';
const PRECACHE = ${JSON.stringify(files)}.map((f) => BASE + f);
// a single failed file must not keep users on an old version: cache what we can, then activate
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'mp-img' && k !== 'mp-assets' && k.startsWith('mp-')).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Notifications: tapping one opens/focuses the app at the deep link. 'push' receives Web Push messages sent by the
// pinto-push server function (VAPID keys live only on the server), so reminders arrive even when the app is closed.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const path = (e.notification.data && e.notification.data.url) || '/';
  const target = BASE + (path.startsWith('/') ? path : '/' + path);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { if ('navigate' in c) c.navigate(target).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'MIZRAHI PINTO', { body: d.body || '', icon: BASE + '/icon-192.png', badge: BASE + '/icon-192.png', tag: d.tag || undefined, data: { url: d.url || '/' }, dir: 'rtl', lang: 'he' }));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).catch(() => caches.match(BASE + '/index.html')));
    return;
  }
  if (url.origin === location.origin && url.pathname.startsWith(BASE + '/data/')) {
    // food dataset: network first (always the newest), cached copy when offline
    e.respondWith(caches.open('mp-assets').then((c) => fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => c.match(req))));
    return;
  }
  if (url.origin === location.origin && url.pathname.startsWith(BASE + '/img/')) {
    // product images: show the cached copy instantly, refresh it in the background
    e.respondWith(caches.open('mp-assets').then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  // product images (Open Food Facts): cache on first view so they work offline later
  if (url.hostname === 'images.openfoodfacts.org') {
    e.respondWith(caches.open('mp-img').then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { c.put(req, res.clone()); return res; }).catch(() => hit))));
  }
});
`);
html = html.replace('</body>', `<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){var had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('${BASE}/sw.js',{scope:'${BASE}/'}).then(function(r){r.update()}).catch(function(){});navigator.serviceWorker.addEventListener('controllerchange',function(){if(had&&!window.__mpReloaded){window.__mpReloaded=1;location.reload()}})})}(function(){var cur=(document.querySelector('script[src*="/entry-"]')||{}).src||'';cur=cur.split('/').pop();var busy=0;function check(){if(busy||!cur||!navigator.onLine)return;busy=1;fetch('${BASE}/index.html?v='+Date.now(),{cache:'no-store'}).then(function(r){return r.text()}).then(function(t){var m=t.match(/entry-[a-f0-9]+\\.js/);busy=0;if(m&&m[0]!==cur&&!window.__mpReloaded){window.__mpReloaded=1;var go=function(){location.reload()};if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration){navigator.serviceWorker.getRegistration().then(function(g){return g&&g.update()}).then(go,go)}else go()}}).catch(function(){busy=0})}window.addEventListener('load',function(){setTimeout(check,1500)});document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')check()});setInterval(check,600000)})();</script></body>`);
writeFileSync(`${DIST}/index.html`, html);
writeFileSync(`${DIST}/404.html`, html);
writeFileSync(`${DIST}/.nojekyll`, '');
if (!existsSync(`${DIST}/index.html`)) throw new Error('export missing');
console.log('PWA ready in dist/');
