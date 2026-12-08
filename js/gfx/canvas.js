/** Full-screen canvas with device-pixel-ratio handling. Coordinates stay in CSS pixels. */

export function setupCanvas(canvas, maxDpr) {
  const limit = maxDpr || 2;
  const ctx = canvas.getContext('2d');
  const view = { ctx: ctx, w: 0, h: 0, dpr: 1 };

  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, limit);
    view.w = window.innerWidth;
    view.h = window.innerHeight;
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  resize();
  return view;
}
