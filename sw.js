// 配置するたびに番号を上げる。上げないとタブレットは古いまま動く
const CACHE = 'kaikei-v1';

const ASSETS = [
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/print.css',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/backup.js',
  './js/cart.js',
  './js/dates.js',
  './js/db.js',
  './js/money.js',
  './js/reports.js',
  './js/ui/artists.js',
  './js/ui/backup.js',
  './js/ui/daily.js',
  './js/ui/dialog.js',
  './js/ui/dom.js',
  './js/ui/keypad.js',
  './js/ui/monthly.js',
  './js/ui/register.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // ブラウザの一時保存を避け、必ず新しいファイルをそろえる
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key.startsWith('kaikei-') && key !== CACHE).map((key) => caches.delete(key)),
      ),
    ),
  );
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  if (request.mode === 'navigate') {
    const index = await cache.match('./index.html');
    if (index) return index;
  }
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method === 'GET') event.respondWith(respond(event.request));
});
