/**
 * Step 1 — pick or shoot a picture and crop it to a square.
 * The file is decoded and drawn locally; it is never uploaded or stored anywhere.
 */
import { PAPER_PX } from './config.js';
import { store } from './store.js';
import { t } from './i18n.js';
import { ui } from './ui.js';
import { clamp } from './util.js';
import { drawPaperFigure } from './gfx/draw.js?v=72';

/** Big uploads are squeezed down to this many pixels on the long side before anything is drawn on a canvas. */
const MAX_SOURCE = 1280;

export function initPhotoStage(app) {
  function $(sel) { return document.querySelector(sel); }
  const preview = $('#photo-preview');
  const frame = $('#photo-frame');
  const g = preview.getContext('2d');
  const empty = $('#photo-empty');
  const zoom = $('#photo-zoom');
  const next = $('#btn-photo-next');
  const inputs = [$('#file-pick'), $('#file-camera')];

  let mode = 'none';      // none | image | default
  let img = null;         // HTMLImageElement or downscaled canvas
  let scale = 1;
  let ox = 0;
  let oy = 0;
  const pointers = new Map();
  let pinch = null;

  function size() {
    return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
  }

  /** Keep the picture covering the square: no empty edges while panning or zooming. */
  function clampView() {
    const s = size();
    const base = Math.max(PAPER_PX / s.w, PAPER_PX / s.h);
    const mx = Math.max(0, (s.w * base * scale - PAPER_PX) / 2);
    const my = Math.max(0, (s.h * base * scale - PAPER_PX) / 2);
    ox = clamp(ox, -mx, mx);
    oy = clamp(oy, -my, my);
  }

  function render() {
    g.fillStyle = '#1b1218';
    g.fillRect(0, 0, PAPER_PX, PAPER_PX);
    if (mode === 'default') {
      if (frame) frame.classList.add('photo-frame--paper');
      drawPaperFigure(g, 0, 0, PAPER_PX, PAPER_PX);
      return;
    }
    if (frame) frame.classList.remove('photo-frame--paper');
    if (mode !== 'image' || !img) return;
    clampView();
    const s = size();
    const base = Math.max(PAPER_PX / s.w, PAPER_PX / s.h);
    const dw = s.w * base * scale;
    const dh = s.h * base * scale;
    g.drawImage(img, (PAPER_PX - dw) / 2 + ox, (PAPER_PX - dh) / 2 + oy, dw, dh);
  }

  function downscale(el) {
    const w = el.naturalWidth;
    const h = el.naturalHeight;
    const k = Math.min(1, MAX_SOURCE / Math.max(w, h));
    if (k >= 1) return el;        // already small enough: draw the element itself
    const c = document.createElement('canvas');
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    return c;
  }

  function loadFile(file) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) {
      ui.toast(t('photo.err'));
      return;
    }
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = function () {
      URL.revokeObjectURL(url);
      img = downscale(el);
      mode = 'image';
      scale = 1;
      ox = 0;
      oy = 0;
      zoom.value = '1';
      empty.hidden = true;
      zoom.hidden = false;
      next.disabled = false;
      render();
    };
    el.onerror = function () {
      URL.revokeObjectURL(url);
      ui.toast(t('photo.err'));
    };
    el.src = url;
  }

  function setScale(value) {
    scale = clamp(value, 1, 3);
    zoom.value = String(scale);
    render();
  }

  function pointerDistance() {
    const p = Array.from(pointers.values());
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  /* ---------- events ---------- */

  $('#btn-pick').addEventListener('click', function () { inputs[0].click(); });
  $('#btn-camera').addEventListener('click', function () { inputs[1].click(); });
  inputs.forEach(function (input) {
    input.addEventListener('change', function () {
      loadFile(input.files && input.files[0]);
      input.value = '';
    });
  });

  $('#btn-default').addEventListener('click', function () {
    mode = 'default';
    img = null;
    empty.hidden = true;
    zoom.hidden = true;
    next.disabled = false;
    render();
    ui.toast(t('photo.defaultChosen'));
  });

  zoom.addEventListener('input', function () { setScale(parseFloat(zoom.value)); });

  preview.addEventListener('pointerdown', function (e) {
    if (mode !== 'image') return;
    try { preview.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      pinch = { dist: pointerDistance(), scale: scale };
    }
  });

  preview.addEventListener('pointermove', function (e) {
    const p = pointers.get(e.pointerId);
    if (!p || mode !== 'image') return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 1) {
      const k = PAPER_PX / (preview.getBoundingClientRect().width || PAPER_PX);
      ox += dx * k;
      oy += dy * k;
      render();
    } else if (pointers.size === 2 && pinch && pinch.dist > 0) {
      setScale(pinch.scale * pointerDistance() / pinch.dist);
    }
  });

  function release(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
  }
  preview.addEventListener('pointerup', release);
  preview.addEventListener('pointercancel', release);

  preview.addEventListener('wheel', function (e) {
    if (mode !== 'image') return;
    e.preventDefault();
    setScale(scale * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });

  render();

  return {
    /** Called when leaving the step: copy the crop into the store (memory only). */
    commit() {
      if (mode === 'image') {
        const c = document.createElement('canvas');
        c.width = PAPER_PX;
        c.height = PAPER_PX;
        c.getContext('2d').drawImage(preview, 0, 0);
        store.photo = c;
      } else {
        store.photo = null;
      }
    },

    /** Size of the picture actually used for drawing (after the 1280px squeeze). Debug/test only. */
    sourceSize() {
      return mode === 'image' && img ? size() : null;
    },

    /** Forget the current picture so the next round starts clean. */
    reset() {
      mode = 'none';
      img = null;
      scale = 1;
      ox = 0;
      oy = 0;
      zoom.value = '1';
      zoom.hidden = true;
      empty.hidden = false;
      next.disabled = true;
      store.photo = null;
      if (frame) frame.classList.remove('photo-frame--paper');
      render();
    }
  };
}
