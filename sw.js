/* Offline service worker: precache every asset, serve cache-first.
   Bump VERSION whenever files change so phones pick up the new build. */
const VERSION = 'dxr-v68';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/main.js',
  './js/config.js',
  './js/store.js',
  './js/i18n.js',
  './js/audio.js',
  './js/ui.js',
  './js/pi.js',
  './js/pwa.js',
  './js/photo.js',
  './js/util.js',
  './js/incense.js',
  './js/invite.js',
  './js/share-card.js',
  './js/plaza.js',
  './js/gfx/canvas.js',
  './js/gfx/fonts.js',
  './js/gfx/background.js',
  './js/gfx/draw.js',
  './js/scenes/intro3d.js',
  './js/scenes/voxel-world.js',
  './js/scenes/voxel-actors.js',
  './js/vendor/three.module.min.js',
  './js/vendor/BufferGeometryUtils.js',
  './js/scenes/invite.js',
  './js/scenes/slap.js',
  './js/scenes/rite.js',
  './js/scenes/blocks.js',
  './assets/sprite-tiger.webp',
  './assets/sprite-pork.webp',
  './assets/sprite-bowl.webp',
  './assets/sprite-mung.webp',
  './assets/sprite-sesame.webp',
  './assets/sprite-burner.webp',
  './assets/sprite-joss.webp',
  './assets/sprite-yuanbao.webp',
  './assets/sprite-halo.webp',
  './assets/sprite-guanyin.webp',
  './assets/sprite-censer.webp',
  './assets/sprite-stick.webp',
  './assets/sprite-scrap.webp',
  './assets/sprite-flame-a.webp',
  './assets/sprite-flame-b.webp',
  './assets/sprite-flame-c.webp',
  './assets/sprite-smoke-a.webp',
  './assets/sprite-smoke-b.webp',
  './i18n/en.json',
  './i18n/zh-Hans.json',
  './i18n/zh-Hant.json',
  './i18n/es.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION)
      .then(function (cache) {
        // Bypass HTTP cache so a VERSION bump always picks up freshly edited files.
        return Promise.all(ASSETS.map(function (url) {
          return fetch(url, { cache: 'reload' }).then(function (res) {
            if (!res || !res.ok) throw new Error('Failed to precache ' + url);
            return cache.put(url, res);
          });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') !== -1 || url.pathname.indexOf('/.netlify/') !== -1) return;

  event.respondWith((async function () {
    const cache = await caches.open(VERSION);
    const isCode = /\.(js|css)(\?|$)/.test(url.pathname + url.search);
    if (isCode) {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      } catch (err) {
        const cached = await cache.match(req) || await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        throw err;
      }
    }
    const cached = await cache.match(req) || await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
