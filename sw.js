/* Offline service worker: precache every asset, serve cache-first.
   Bump VERSION whenever files change so phones pick up the new build. */
const VERSION = 'dxr-v24';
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
  './js/gfx/canvas.js',
  './js/gfx/fonts.js',
  './js/gfx/background.js',
  './js/gfx/draw.js',
  './js/scenes/intro3d.js',
  './js/scenes/voxel-world.js',
  './js/scenes/voxel-actors.js',
  './js/vendor/three.module.min.js',
  './js/vendor/GLTFLoader.js',
  './js/vendor/DRACOLoader.js',
  './js/vendor/BufferGeometryUtils.js',
  './js/vendor/draco/draco_wasm_wrapper.js',
  './js/vendor/draco/draco_decoder.js',
  './js/vendor/draco/draco_decoder.wasm',
  './js/scenes/invite.js',
  './js/scenes/deity3d.js',
  './js/scenes/slap.js',
  './js/scenes/blocks.js',
  './models/guanyin.glb',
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
      .then(function (cache) { return cache.addAll(ASSETS); })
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

  event.respondWith((async function () {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req, { ignoreSearch: true });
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
