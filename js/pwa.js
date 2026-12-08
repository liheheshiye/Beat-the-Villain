/** Service worker registration (offline support + installability). */

function register() {
  navigator.serviceWorker.register('./sw.js').catch(function (err) {
    console.warn('[pwa] service worker registration failed:', err && err.message);
  });
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}
