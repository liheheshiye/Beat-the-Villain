/**
 * Procedural artwork shared by the scenes.
 * Everything is drawn with Canvas paths at runtime — there are no bitmap assets.
 */
import { SERIF } from './fonts.js';
import { lerp } from '../util.js';

export { SERIF };

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Draw img so it fills the w x h box (centre crop). */
export function drawCover(g, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/* ---------- slipper ---------- */

/** Flip-flop sole outline: toe at -L/2, heel at +L/2. */
export function solePath(ctx, L, W) {
  ctx.beginPath();
  ctx.moveTo(0, -L / 2);
  ctx.bezierCurveTo(W * 0.62, -L / 2, W * 0.55, -L * 0.1, W * 0.46, L * 0.15);
  ctx.bezierCurveTo(W * 0.42, L * 0.42, W * 0.3, L / 2, 0, L / 2);
  ctx.bezierCurveTo(-W * 0.3, L / 2, -W * 0.42, L * 0.42, -W * 0.46, L * 0.15);
  ctx.bezierCurveTo(-W * 0.55, -L * 0.1, -W * 0.62, -L / 2, 0, -L / 2);
  ctx.closePath();
}

/** lift: 0 = flat on the surface, 1 = raised (bigger, shadow further away).
 *  skin: '' default red, 'gold' incense streak unlock. */
export function drawSlipper(ctx, x, y, L, rot, lift, skin) {
  const W = L * 0.42;
  const s = 1 + lift * 0.12;
  const gold = skin === 'gold';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);

  ctx.save();
  ctx.translate(lift * L * 0.06, lift * L * 0.1);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.34 - lift * 0.16).toFixed(3) + ')';
  solePath(ctx, L * (1 + lift * 0.03), W * (1 + lift * 0.03));
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = gold ? '#6a4a12' : '#7f1f1b';
  solePath(ctx, L, W);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -L * 0.012);
  ctx.scale(0.9, 0.94);
  solePath(ctx, L, W);
  const g = ctx.createLinearGradient(-W / 2, -L / 2, W / 2, L / 2);
  if (gold) {
    g.addColorStop(0, '#ffe08a');
    g.addColorStop(1, '#d4a017');
  } else {
    g.addColorStop(0, '#f2604f');
    g.addColorStop(1, '#c9352c');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f6d9a8';
  ctx.lineWidth = L * 0.075;
  ctx.beginPath();
  ctx.moveTo(0, -L * 0.27);
  ctx.quadraticCurveTo(-W * 0.36, -L * 0.2, -W * 0.42, L * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -L * 0.27);
  ctx.quadraticCurveTo(W * 0.36, -L * 0.2, W * 0.42, L * 0.03);
  ctx.stroke();
  ctx.fillStyle = '#f6d9a8';
  ctx.beginPath();
  ctx.arc(0, -L * 0.27, L * 0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Ink stamp of the sole with tread gaps, used for footprints on the paper. */
export function makeStamp(L) {
  const W = L * 0.42;
  const pad = 12;
  const c = document.createElement('canvas');
  c.width = Math.ceil(W + pad * 2);
  c.height = Math.ceil(L + pad * 2);
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.fillStyle = 'rgba(96,18,20,0.92)';
  solePath(g, L, W);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = L * 0.035;
  g.lineCap = 'butt';
  for (let i = -4; i <= 5; i++) {
    const y = i * L * 0.1;
    g.beginPath();
    g.moveTo(-W, y - L * 0.05);
    g.lineTo(W, y + L * 0.05);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(96,18,20,0.92)';
  g.lineWidth = L * 0.02;
  solePath(g, L * 0.97, W * 0.97);
  g.stroke();
  return c;
}

/* ---------- default paper figure ---------- */

function paperRand(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t) {
  return t * t * (3 - 2 * t);
}

function noise2(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

function paintPaperPixels(iw, ih) {
  const canvas = document.createElement('canvas');
  canvas.width = iw;
  canvas.height = ih;
  const cg = canvas.getContext('2d');
  const img = cg.createImageData(iw, ih);
  const d = img.data;
  const edgeW = Math.max(10, Math.min(iw, ih) * 0.035);
  for (let py = 0; py < ih; py++) {
    for (let px = 0; px < iw; px++) {
      const nSlow = noise2(px / 22, py / 22);
      const nMid = noise2(px / 6.2, py / 6.2);
      const pulp = noise2(px / 2.4, py / 26);
      const grain = hash2(px, py);
      let r = 228 + nSlow * 16 - nMid * 20 + (grain - 0.5) * 18 + pulp * 10;
      let gv = 176 + nSlow * 14 - nMid * 16 + (grain - 0.5) * 12 + pulp * 6;
      let b = 38 + nSlow * 10 - nMid * 10 + (grain - 0.5) * 8;
      const edge = Math.min(px, py, iw - 1 - px, ih - 1 - py);
      if (edge < edgeW) {
        const k = (1 - edge / edgeW);
        const fray = hash2(px * 3, py * 3);
        r -= k * (22 + fray * 18);
        gv -= k * (18 + fray * 14);
        b -= k * 8;
      }
      const i = (py * iw + px) * 4;
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, gv));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = 255;
    }
  }
  cg.putImageData(img, 0, 0);
  return canvas;
}

/** Aged yellow joss paper: pulp grain, fibers, worn rim. */
export function drawYellowPaper(g, x, y, w, h, opts) {
  opts = opts || {};
  const iw = Math.max(1, Math.round(w));
  const ih = Math.max(1, Math.round(h));
  const sheet = paintPaperPixels(iw, ih);
  const rand = paperRand(0x51f15e);

  g.save();
  g.drawImage(sheet, x, y, w, h);

  g.lineCap = 'round';
  const fibers = Math.round(90 + Math.min(w, h) * 0.12);
  for (let i = 0; i < fibers; i++) {
    const px = x + rand() * w;
    const py = y + rand() * h;
    const len = 6 + rand() * Math.min(w, h) * 0.05;
    const ang = (rand() - 0.5) * 0.7 + (rand() > 0.5 ? 0 : Math.PI / 2);
    g.strokeStyle = rand() > 0.55 ? 'rgba(120, 72, 14, 0.16)' : 'rgba(255, 230, 140, 0.18)';
    g.lineWidth = 0.6 + rand() * 1.1;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
    g.stroke();
  }
  g.restore();
}

/**
 * Default villain paper: yellow joss sheet with an angry stick figure,
 * hands on hips — the generic 小人紙 used when the player skips a photo.
 */
export function drawPaperFigure(g, x, y, w, h, opts) {
  opts = opts || {};
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  if (opts.paper !== false) drawYellowPaper(g, x, y, w, h);

  const cx = x + w / 2;
  const cy = y + h * 0.50;
  const s = Math.min(w, h);
  const ink = '#2a1a0c';
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3.2, s * 0.028);

  const headR = s * 0.145;
  const headY = cy - s * 0.26;

  g.beginPath();
  g.arc(cx, headY, headR, 0, Math.PI * 2);
  g.stroke();

  // angry brows
  g.lineWidth = Math.max(2.6, s * 0.022);
  g.beginPath();
  g.moveTo(cx - headR * 0.62, headY - headR * 0.18);
  g.lineTo(cx - headR * 0.12, headY + headR * 0.10);
  g.moveTo(cx + headR * 0.62, headY - headR * 0.18);
  g.lineTo(cx + headR * 0.12, headY + headR * 0.10);
  g.stroke();

  // slit eyes
  g.lineWidth = Math.max(2.2, s * 0.018);
  g.beginPath();
  g.moveTo(cx - headR * 0.42, headY + headR * 0.08);
  g.lineTo(cx - headR * 0.16, headY + headR * 0.16);
  g.moveTo(cx + headR * 0.42, headY + headR * 0.08);
  g.lineTo(cx + headR * 0.16, headY + headR * 0.16);
  g.stroke();

  // frown: corners down, middle up
  g.beginPath();
  g.moveTo(cx - headR * 0.28, headY + headR * 0.42);
  g.quadraticCurveTo(cx, headY + headR * 0.22, cx + headR * 0.28, headY + headR * 0.42);
  g.stroke();

  g.lineWidth = Math.max(3.2, s * 0.028);
  const neckY = headY + headR;
  g.beginPath();
  g.moveTo(cx, neckY);
  g.lineTo(cx, neckY + s * 0.035);
  g.stroke();
  const shoulder = s * 0.17;
  const hip = s * 0.15;
  const waistY = cy + s * 0.10;

  // dress body
  g.beginPath();
  g.moveTo(cx - s * 0.055, neckY + s * 0.04);
  g.lineTo(cx + s * 0.055, neckY + s * 0.04);
  g.lineTo(cx + hip, waistY);
  g.lineTo(cx - hip, waistY);
  g.closePath();
  g.stroke();

  // V collar
  g.beginPath();
  g.moveTo(cx - s * 0.05, neckY + s * 0.042);
  g.lineTo(cx, neckY + s * 0.10);
  g.lineTo(cx + s * 0.05, neckY + s * 0.042);
  g.stroke();

  // arms akimbo
  const armY = neckY + s * 0.10;
  g.beginPath();
  g.moveTo(cx - s * 0.07, armY);
  g.lineTo(cx - shoulder - s * 0.04, armY + s * 0.07);
  g.lineTo(cx - hip + s * 0.01, waistY - s * 0.01);
  g.moveTo(cx + s * 0.07, armY);
  g.lineTo(cx + shoulder + s * 0.04, armY + s * 0.07);
  g.lineTo(cx + hip - s * 0.01, waistY - s * 0.01);
  g.stroke();

  // legs + feet
  const footY = cy + s * 0.34;
  g.beginPath();
  g.moveTo(cx - hip * 0.42, waistY);
  g.lineTo(cx - hip * 0.55, footY);
  g.lineTo(cx - hip * 0.55 - s * 0.07, footY);
  g.moveTo(cx + hip * 0.42, waistY);
  g.lineTo(cx + hip * 0.55, footY);
  g.lineTo(cx + hip * 0.55 + s * 0.07, footY);
  g.stroke();

  g.restore();
}

/* ---------- altar table ---------- */

/** Front view of the altar: top surface at topY, front panel below. plaque=false leaves the panel plain. */
export function drawAltar(ctx, w, h, topY, plaque) {
  const topH = Math.min(64, h * 0.09);
  const g = ctx.createLinearGradient(0, topY, 0, topY + topH);
  g.addColorStop(0, '#7a2622');
  g.addColorStop(1, '#4c1516');
  ctx.fillStyle = g;
  ctx.fillRect(0, topY, w, topH);

  ctx.fillStyle = 'rgba(255,220,150,0.25)';
  ctx.fillRect(0, topY, w, 2);
  ctx.fillStyle = '#e7b85a';
  ctx.fillRect(0, topY + topH - 4, w, 4);

  const g2 = ctx.createLinearGradient(0, topY + topH, 0, h);
  g2.addColorStop(0, '#3a1014');
  g2.addColorStop(1, '#160a10');
  ctx.fillStyle = g2;
  ctx.fillRect(0, topY + topH, w, h - topY - topH);

  const pw = Math.min(w * 0.8, 420);
  const px = (w - pw) / 2;
  const py = topY + topH + 18;
  const ph = Math.min(110, h - py - 20);
  if (ph > 30 && plaque !== false) {
    // altar cloth with a gilt plaque, so the panel reads as an altar and not as an empty box
    ctx.fillStyle = 'rgba(143,31,28,0.5)';
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(231,184,90,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(231,184,90,0.9)';
    ctx.font = '900 ' + Math.round(Math.min(ph * 0.46, 44)) + 'px ' + SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('有求必應', px + pw / 2, py + ph / 2 + 2);
  }
}

/* ---------- the deity on the altar ---------- */

/**
 * Seated Guanyin in white, drawn from shapes. Most stalls under the flyover keep Guanyin on the
 * altar (some keep Guan Di, the Monkey King or Wong Tai Sin instead), so she is the default here.
 * lit: 0 = waiting in the dark, 1 = present and glowing.
 */
export function drawDeity(ctx, cx, cy, r, lit) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = 0.45 + lit * 0.55;

  const glow = ctx.createRadialGradient(0, -r * 0.1, r * 0.2, 0, -r * 0.1, r * 1.5);
  glow.addColorStop(0, 'rgba(255,232,170,' + (0.18 + lit * 0.5).toFixed(3) + ')');
  glow.addColorStop(1, 'rgba(255,232,170,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -r * 0.1, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // halo behind the head
  ctx.strokeStyle = 'rgba(240,207,122,0.9)';
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.beginPath();
  ctx.arc(0, -r * 0.34, r * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  // lotus seat
  for (let i = -2; i <= 2; i++) {
    ctx.save();
    ctx.translate(i * r * 0.26, r * 0.62);
    ctx.rotate(i * 0.22);
    ctx.fillStyle = i % 2 ? '#e79aa8' : '#f2b8c6';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.17, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // white robe
  ctx.fillStyle = '#f7f2ea';
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.12);
  ctx.quadraticCurveTo(-r * 0.62, r * 0.2, -r * 0.72, r * 0.6);
  ctx.lineTo(r * 0.72, r * 0.6);
  ctx.quadraticCurveTo(r * 0.62, r * 0.2, r * 0.34, -r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,150,140,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.02);
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, r * 0.05);
  ctx.quadraticCurveTo(-r * 0.34, r * 0.35, -r * 0.3, r * 0.58);
  ctx.moveTo(r * 0.2, r * 0.05);
  ctx.quadraticCurveTo(r * 0.34, r * 0.35, r * 0.3, r * 0.58);
  ctx.stroke();

  // hood, head, hair, brow dot, eyes
  ctx.fillStyle = '#f7f2ea';
  ctx.beginPath();
  ctx.moveTo(-r * 0.36, -r * 0.02);
  ctx.quadraticCurveTo(-r * 0.4, -r * 0.72, 0, -r * 0.74);
  ctx.quadraticCurveTo(r * 0.4, -r * 0.72, r * 0.36, -r * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f0cfae';
  ctx.beginPath();
  ctx.arc(0, -r * 0.34, r * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2028';
  ctx.beginPath();
  ctx.arc(0, -r * 0.47, r * 0.15, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#c22d27';
  ctx.beginPath();
  ctx.arc(0, -r * 0.42, r * 0.022, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2028';
  ctx.beginPath();
  ctx.arc(-r * 0.07, -r * 0.35, r * 0.018, 0, Math.PI * 2);
  ctx.arc(r * 0.07, -r * 0.35, r * 0.018, 0, Math.PI * 2);
  ctx.fill();

  // hands holding the vase
  ctx.fillStyle = '#f0cfae';
  ctx.beginPath();
  ctx.arc(-r * 0.1, r * 0.2, r * 0.05, 0, Math.PI * 2);
  ctx.arc(r * 0.1, r * 0.2, r * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fb6d8';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.13, r * 0.075, r * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dfeaf2';
  ctx.fillRect(-r * 0.025, -r * 0.01, r * 0.05, r * 0.08);

  // name plaque under the lotus
  const pw = r * 0.66;
  const ph = r * 0.26;
  ctx.fillStyle = '#5e1413';
  roundRect(ctx, -pw / 2, r * 0.96, pw, ph, ph * 0.25);
  ctx.fill();
  ctx.strokeStyle = '#e7b85a';
  ctx.lineWidth = Math.max(1, r * 0.02);
  ctx.stroke();
  ctx.fillStyle = '#f0cf7a';
  ctx.font = '900 ' + Math.round(ph * 0.62) + 'px ' + SERIF;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('觀音', 0, r * 0.96 + ph / 2 + ph * 0.03);

  ctx.restore();
}

/* ---------- divination block (jiaobei) ---------- */

function crescentPath(ctx, L) {
  const r = L / 2;
  const o = -r * 0.28;
  ctx.beginPath();
  ctx.moveTo(-r, o);
  ctx.bezierCurveTo(-r * 0.95, o + r * 1.45, r * 0.95, o + r * 1.45, r, o);
  ctx.bezierCurveTo(r * 0.55, o + r * 0.62, -r * 0.55, o + r * 0.62, -r, o);
  ctx.closePath();
}

/**
 * One crescent block seen from above.
 * flip: rotation about its long axis; cos(flip) > 0 shows the flat (yang) face, < 0 the round (yin) face.
 * air: height above the table, used for the shadow only.
 */
export function drawBlock(ctx, x, y, L, rot, flip, air) {
  const up = Math.cos(flip);
  const sy = Math.max(0.12, Math.abs(up));
  const r = L / 2;
  const lift = air || 0;

  ctx.save();
  ctx.translate(x, y + L * 0.16);
  ctx.scale(1, 0.3);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.42 / (1 + lift / 140)).toFixed(3) + ')';
  ctx.beginPath();
  ctx.arc(0, 0, r * (1 - Math.min(0.4, lift / 700)), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y - lift);
  ctx.rotate(rot);
  ctx.scale(1, sy);
  crescentPath(ctx, L);
  if (up >= 0) {
    const g = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.8);
    g.addColorStop(0, '#f1dab2');
    g.addColorStop(1, '#d9b684');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(138,90,51,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, r * 0.34);
    ctx.quadraticCurveTo(0, r * 0.52, r * 0.6, r * 0.34);
    ctx.moveTo(-r * 0.45, r * 0.56);
    ctx.quadraticCurveTo(0, r * 0.72, r * 0.45, r * 0.56);
    ctx.stroke();
  } else {
    const g = ctx.createRadialGradient(-r * 0.15, r * 0.35, r * 0.05, 0, r * 0.3, r * 1.05);
    g.addColorStop(0, '#e05a45');
    g.addColorStop(0.55, '#b3362c');
    g.addColorStop(1, '#6d1a16');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#4a0f0d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, r * 0.22, r * 0.36, r * 0.08, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- post-slap rite props (illustrated game-sprite quality) ---------- */

/* ---------- post-slap rite props (original paper-effigy stickers) ---------- */

function loadSprite(file) {
  const img = new Image();
  img.decoding = 'async';
  img.src = new URL('../../assets/' + file + '?v=66', import.meta.url).href;
  return img;
}

function spriteReady(img) {
  return !!(img && img.complete && img.naturalWidth);
}

/** Draw a sprite centred on (x, y) at the given width; returns the drawn height. */
function drawSprite(ctx, img, x, y, w, rot) {
  const h = w * (img.naturalHeight / img.naturalWidth);
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
  return h;
}

// Original stickers generated for this project in a paper-effigy style; see docs/rite-burn-assets.md.
const spriteTiger = loadSprite('sprite-tiger.webp');
const spritePork = loadSprite('sprite-pork.webp');
const spriteBowl = loadSprite('sprite-bowl.webp');
const spriteMung = loadSprite('sprite-mung.webp');
const spriteSesame = loadSprite('sprite-sesame.webp');
const spriteBurner = loadSprite('sprite-burner.webp');
const spriteJoss = loadSprite('sprite-joss.webp');
const spriteYuanbao = loadSprite('sprite-yuanbao.webp');
const spriteHalo = loadSprite('sprite-halo.webp');
const spriteScrap = loadSprite('sprite-scrap.webp');
const spriteFlameA = loadSprite('sprite-flame-a.webp');
const spriteFlameB = loadSprite('sprite-flame-b.webp');
const spriteFlameC = loadSprite('sprite-flame-c.webp');
const spriteSmokeA = loadSprite('sprite-smoke-a.webp');
const spriteSmokeB = loadSprite('sprite-smoke-b.webp');

/** True once every rite sticker has decoded (the smoke test waits for this). */
export function riteSpritesReady() {
  return [
    spriteTiger, spritePork, spriteBowl, spriteMung, spriteSesame,
    spriteBurner, spriteJoss, spriteYuanbao, spriteHalo, spriteScrap,
    spriteFlameA, spriteFlameB, spriteFlameC, spriteSmokeA, spriteSmokeB
  ].every(spriteReady);
}

/** Open jaw as a fraction of the trimmed tiger sticker. */
const TIGER_MOUTH_FX = 0.465;
const TIGER_MOUTH_FY = 0.47;

/** Layout anchors for the white-tiger phase. Sprite is centered on (cx, cy). */
export function riteTigerLayout(cx, cy, u) {
  u = u || 1;
  const drawW = 300 * u;
  const aspect = spriteReady(spriteTiger)
    ? spriteTiger.naturalHeight / spriteTiger.naturalWidth
    : 653 / 720;
  const drawH = drawW * aspect;
  const drawX = cx - drawW / 2;
  const drawY = cy - drawH * 0.5;
  return {
    cx: cx,
    cy: cy,
    u: u,
    mouthX: drawX + drawW * TIGER_MOUTH_FX,
    mouthY: drawY + drawH * TIGER_MOUTH_FY,
    mouthRx: drawW * 0.085,
    mouthRy: drawH * 0.075,
    drawX: drawX,
    drawY: drawY,
    drawW: drawW,
    drawH: drawH,
    porkHomeX: cx + drawW * 0.34,
    porkHomeY: drawY + drawH * 0.84
  };
}

/**
 * Photoreal white tiger, centered. opts.attract = near-mouth highlight; sealGlow after seal.
 */
export function drawRitePaperTiger(ctx, cx, cy, u, opts) {
  opts = opts || {};
  const sealGlow = opts.sealGlow || 0;
  const attract = opts.attract || 0;
  const squash = opts.squash || 0;
  u = u || 1;
  const L = riteTigerLayout(cx, cy, u);
  ctx.save();

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, L.drawY + L.drawH * 0.96, L.drawW * 0.36, 9 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  if (spriteReady(spriteTiger)) {
    // A quick squash around the jaw when the pork lands.
    ctx.translate(L.mouthX, L.mouthY);
    ctx.scale(1 + squash * 0.045, 1 - squash * 0.055);
    ctx.translate(-L.mouthX, -L.mouthY);
    ctx.drawImage(spriteTiger, L.drawX, L.drawY, L.drawW, L.drawH);
  } else {
    // Sticker missing (never precached): a plain paper card so the step still reads.
    ctx.fillStyle = '#f2c230';
    roundRect(ctx, L.drawX + L.drawW * 0.12, L.drawY + L.drawH * 0.1, L.drawW * 0.76, L.drawH * 0.8, 22 * u);
    ctx.fill();
    ctx.fillStyle = '#3a1818';
    ctx.font = '900 ' + Math.round(70 * u) + 'px ' + SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('虎', cx, cy);
  }

  if (attract > 0.02) {
    ctx.globalAlpha = attract * 0.75;
    ctx.strokeStyle = '#ffd978';
    ctx.lineWidth = 3 * u;
    ctx.setLineDash([7 * u, 6 * u]);
    ctx.lineDashOffset = -attract * 20;
    ctx.beginPath();
    ctx.ellipse(L.mouthX, L.mouthY, L.mouthRx * (1.25 - attract * 0.15), L.mouthRy * (1.3 - attract * 0.1), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (sealGlow > 0.02) {
    ctx.globalAlpha = sealGlow * 0.6;
    const g = ctx.createRadialGradient(L.mouthX, L.mouthY, 4 * u, L.mouthX, L.mouthY, 52 * u);
    g.addColorStop(0, 'rgba(255,220,140,0.95)');
    g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(L.mouthX, L.mouthY, 48 * u, 34 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Layered raw pork belly for sealing the tiger's mouth. */
export function drawRiteFatPork(ctx, x, y, u, lift) {
  u = u || 1;
  lift = lift || 0;
  if (spriteReady(spritePork)) {
    const s = 1 + lift * 0.12;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,' + (0.3 - lift * 0.14).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y + 30 * u, 46 * u * s, 8 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSprite(ctx, spritePork, x, y, 112 * u * s, -0.06 + lift * 0.05);
    ctx.restore();
    return;
  }
  const s = 1 + lift * 0.1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.rotate(-0.08 + lift * 0.05);

  ctx.fillStyle = 'rgba(0,0,0,' + (0.28 - lift * 0.12).toFixed(2) + ')';
  roundRect(ctx, -42 * u, 2 * u, 84 * u, 28 * u, 10 * u);
  ctx.fill();

  ctx.beginPath();
  roundRect(ctx, -40 * u, -22 * u, 80 * u, 40 * u, 10 * u);
  const skin = ctx.createLinearGradient(0, -22 * u, 0, 18 * u);
  skin.addColorStop(0, '#fff8f2');
  skin.addColorStop(0.22, '#f0d8c8');
  skin.addColorStop(0.38, '#fff');
  skin.addColorStop(0.55, '#f2b0a8');
  skin.addColorStop(0.72, '#fff6f0');
  skin.addColorStop(1, '#a83838');
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.lineWidth = 3.2 * u;
  ctx.strokeStyle = '#3a1818';
  ctx.stroke();

  const bands = [
    { y: -14, h: 8, c0: '#fff', c1: '#f0e0d4' },
    { y: -5, h: 6, c0: '#f2a8a0', c1: '#d86860' },
    { y: 2, h: 7, c0: '#fff8f0', c1: '#ecd8c8' },
    { y: 10, h: 8, c0: '#c45048', c1: '#7a2424' }
  ];
  bands.forEach(function (b) {
    const g = ctx.createLinearGradient(-36 * u, 0, 36 * u, 0);
    g.addColorStop(0, b.c1);
    g.addColorStop(0.5, b.c0);
    g.addColorStop(1, b.c1);
    ctx.fillStyle = g;
    roundRect(ctx, -36 * u, b.y * u, 72 * u, b.h * u, 3 * u);
    ctx.fill();
  });

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, -28 * u, -18 * u, 36 * u, 6 * u, 3 * u);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,20,20,0.35)';
  ctx.lineWidth = 1.2 * u;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 9 * u, 10 * u);
    ctx.quadraticCurveTo(i * 9 * u + 2 * u, 14 * u, i * 10 * u, 17 * u);
    ctx.stroke();
  }
  ctx.restore();
}

/** Deep red lacquer bowl for scattering sesame and mung beans. */
export function drawRiteScatterBowl(ctx, cx, cy, u, scatterLevel) {
  u = u || 1;
  scatterLevel = scatterLevel || 0;
  if (spriteReady(spriteBowl)) {
    const w = 236 * u;
    const h = w * (spriteBowl.naturalHeight / spriteBowl.naturalWidth);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.47, w * 0.42, 10 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(spriteBowl, cx - w / 2, cy - h / 2, w, h);
    if (scatterLevel < 0.98) {
      // The heap thins out as the beans are thrown: a hollow opens from the middle.
      ctx.globalAlpha = (1 - scatterLevel) * 0.5;
      ctx.fillStyle = '#2a0c10';
      ctx.beginPath();
      ctx.ellipse(cx, cy - h * 0.08, w * (0.16 + (1 - scatterLevel) * 0.2), h * (0.1 + (1 - scatterLevel) * 0.13), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 58 * u, 118 * u, 22 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  const wall = ctx.createLinearGradient(-110 * u, 0, 110 * u, 0);
  wall.addColorStop(0, '#4a1214');
  wall.addColorStop(0.35, '#c43a32');
  wall.addColorStop(0.55, '#e85848');
  wall.addColorStop(0.75, '#a82828');
  wall.addColorStop(1, '#3a0e10');
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(-108 * u, 8 * u);
  ctx.quadraticCurveTo(-100 * u, 52 * u, 0, 56 * u);
  ctx.quadraticCurveTo(100 * u, 52 * u, 108 * u, 8 * u);
  ctx.quadraticCurveTo(90 * u, -8 * u, 0, -6 * u);
  ctx.quadraticCurveTo(-90 * u, -8 * u, -108 * u, 8 * u);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 3.5 * u;
  ctx.strokeStyle = '#e7b85a';
  ctx.stroke();

  ctx.fillStyle = '#2a0c10';
  ctx.beginPath();
  ctx.ellipse(0, 4 * u, 88 * u, 26 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,140,0.85)';
  ctx.lineWidth = 2.4 * u;
  ctx.beginPath();
  ctx.ellipse(0, -2 * u, 96 * u, 14 * u, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  const n = Math.floor(scatterLevel * 36);
  for (let i = 0; i < n; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const r = 8 * u + (i % 8) * 7 * u;
    drawRiteGrain(
      ctx,
      Math.cos(a) * r * 0.58,
      2 * u + Math.sin(a) * r * 0.2,
      (i * 0.9) % (Math.PI * 2),
      i % 3 ? 'mung' : 'sesame',
      u
    );
  }
  ctx.restore();
}

/** Glossy mung bean / tiny sesame seed. Sesame stays much smaller than mung. */
export function drawRiteGrain(ctx, x, y, rot, kind, u) {
  u = u || 1;
  const img = kind === 'mung' ? spriteMung : spriteSesame;
  if (spriteReady(img)) {
    drawSprite(ctx, img, x, y, (kind === 'mung' ? 17 : 8) * u, rot || 0);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  if (kind === 'mung') {
    const w = 5.2 * u;
    const h = 7.2 * u;
    const g = ctx.createRadialGradient(-w * 0.35, -h * 0.35, 0.5 * u, 0, 0, h);
    g.addColorStop(0, '#d8f070');
    g.addColorStop(0.35, '#8fc83a');
    g.addColorStop(0.75, '#4e8a18');
    g.addColorStop(1, '#2a5010');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,8,0.4)';
    ctx.lineWidth = 0.9 * u;
    ctx.stroke();
    ctx.fillStyle = '#f4f0d8';
    ctx.beginPath();
    ctx.ellipse(w * 0.32, -h * 0.12, 1.4 * u, 2.1 * u, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(-w * 0.26, -h * 0.3, 1.2 * u, 1.8 * u, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const w = 1.6 * u;
    const h = 2.4 * u;
    const g = ctx.createRadialGradient(-w * 0.3, -h * 0.3, 0.2 * u, 0, 0, h);
    g.addColorStop(0, '#fff8e8');
    g.addColorStop(0.55, '#e8d7a8');
    g.addColorStop(1, '#a89058');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Red noble-person paper with gold border; stampCount lights lines 0..2. */
export function drawRiteNoblePaper(ctx, cx, cy, u, stampCount, chopT, lines, title) {
  u = u || 1;
  chopT = chopT == null ? -1 : chopT;
  lines = lines || ['', '', ''];
  title = title || '貴人';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  roundRect(ctx, -78 * u, -118 * u, 156 * u, 228 * u, 8 * u);
  ctx.fill();
  const pg = ctx.createLinearGradient(0, -120 * u, 0, 120 * u);
  pg.addColorStop(0, '#d32f2f');
  pg.addColorStop(0.5, '#b71c1c');
  pg.addColorStop(1, '#8e1313');
  ctx.fillStyle = pg;
  roundRect(ctx, -72 * u, -112 * u, 144 * u, 216 * u, 6 * u);
  ctx.fill();
  ctx.strokeStyle = '#e7b85a';
  ctx.lineWidth = 3.5 * u;
  roundRect(ctx, -66 * u, -106 * u, 132 * u, 204 * u, 4 * u);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(231,184,90,0.45)';
  ctx.lineWidth = 1.5 * u;
  roundRect(ctx, -58 * u, -98 * u, 116 * u, 188 * u, 2 * u);
  ctx.stroke();
  // corner knots
  ctx.fillStyle = '#ffd978';
  for (const p of [[-58, -98], [58, -98], [-58, 90], [58, 90]]) {
    ctx.beginPath();
    ctx.arc(p[0] * u, p[1] * u, 5 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd978';
  ctx.font = '900 ' + Math.round(32 * u) + 'px ' + SERIF;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 0, -62 * u);
  ctx.font = '700 ' + Math.round(17 * u) + 'px ' + SERIF;
  lines.forEach(function (line, i) {
    const lit = stampCount > i;
    ctx.globalAlpha = lit ? 1 : 0.28;
    ctx.fillStyle = lit ? '#fff5dc' : '#f6ecdc';
    ctx.fillText(line, 0, -18 * u + i * 32 * u);
    if (lit) {
      ctx.strokeStyle = 'rgba(90,20,20,0.55)';
      ctx.lineWidth = 2 * u;
      const y = -18 * u + i * 32 * u;
      roundRect(ctx, -38 * u, y - 14 * u, 76 * u, 28 * u, 3 * u);
      ctx.stroke();
      ctx.fillStyle = 'rgba(180,30,30,0.35)';
      ctx.font = '900 ' + Math.round(22 * u) + 'px ' + SERIF;
      ctx.fillText('印', 28 * u, y + 2 * u);
      ctx.font = '700 ' + Math.round(17 * u) + 'px ' + SERIF;
    }
  });
  ctx.globalAlpha = 1;
  if (chopT >= 0 && chopT < 1) {
    const k = Math.min(1, chopT);
    const ease = 1 - Math.pow(1 - k, 3);
    const idx = Math.min(2, stampCount - 1);
    const yTarget = -18 * u + idx * 32 * u;
    const y = lerp(-110 * u, yTarget, ease);
    const press = k > 0.7 ? Math.sin(((k - 0.7) / 0.3) * Math.PI) * 0.12 : 0;
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(1.25 - ease * 0.22, 1.25 - ease * 0.22 - press);
    ctx.rotate(-0.12 + ease * 0.08);
    ctx.globalAlpha = 0.5 + ease * 0.5;
    ctx.fillStyle = 'rgba(160,25,25,0.85)';
    roundRect(ctx, -42 * u, -18 * u, 84 * u, 36 * u, 4 * u);
    ctx.fill();
    ctx.strokeStyle = '#ffd978';
    ctx.lineWidth = 2.5 * u;
    ctx.strokeRect(-38 * u, -14 * u, 76 * u, 28 * u);
    ctx.fillStyle = '#ffd978';
    ctx.font = '900 ' + Math.round(26 * u) + 'px ' + SERIF;
    ctx.fillText('貴', 0, 2 * u);
    ctx.restore();
  }
  ctx.restore();
}

/** Bronze burner + illustrated joss/yuanbao (no photo composite). */
export function riteJossLayout(cx, cy, u) {
  u = u || 1;
  const bw = 230 * u;
  const aspect = spriteReady(spriteBurner)
    ? spriteBurner.naturalHeight / spriteBurner.naturalWidth
    : 403 / 512;
  const bh = bw * aspect;
  const drawX = cx - bw / 2;
  const drawY = cy + 78 * u - bh;
  const rimY = drawY + bh * 0.137;
  return {
    cx: cx,
    cy: cy,
    u: u,
    bw: bw,
    bh: bh,
    w: bw,
    drawX: drawX,
    drawY: drawY,
    baseY: drawY + bh,
    rimY: rimY,
    mouthRx: bw * 0.29,
    mouthRy: bh * 0.094,
    flameX: cx,
    stackTop: rimY - 40 * u,
    flameY: rimY - 12 * u,
    footY: drawY + bh + 4 * u,
    handX: cx + 100 * u,
    handY: cy + 52 * u
  };
}

function drawRiteBurner(ctx, J, ash) {
  if (spriteReady(spriteBurner)) {
    ctx.drawImage(spriteBurner, J.drawX, J.drawY, J.bw, J.bh);
    if (ash > 0.04) {
      // glowing ash bed in the mouth
      const g = ctx.createRadialGradient(J.cx, J.rimY + 3 * J.u, 1, J.cx, J.rimY + 5 * J.u, J.mouthRx);
      g.addColorStop(0, 'rgba(255,180,80,' + (0.3 + ash * 0.5).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(120,40,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(J.cx, J.rimY + 2 * J.u, J.mouthRx * 0.86, J.mouthRy * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  drawRiteBronzeBurner(ctx, J.cx, J.baseY, J.bw, J.u, ash);
}

function drawRiteBronzeBurner(ctx, cx, baseY, bw, u, ash) {
  ash = Math.min(1, Math.max(0, ash || 0));
  const bh = bw * 0.46;
  const rimY = baseY - bh;
  const ry = bw * 0.13;

  ctx.fillStyle = '#5c3a1c';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * bw * 0.27, baseY + 2 * u, bw * 0.07, bw * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(cx - bw / 2, rimY);
  ctx.bezierCurveTo(cx - bw / 2, rimY + bh * 0.9, cx - bw * 0.36, baseY, cx - bw * 0.2, baseY);
  ctx.lineTo(cx + bw * 0.2, baseY);
  ctx.bezierCurveTo(cx + bw * 0.36, baseY, cx + bw / 2, rimY + bh * 0.9, cx + bw / 2, rimY);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - bw / 2, rimY, cx + bw / 2, rimY);
  g.addColorStop(0, '#7a4e24');
  g.addColorStop(0.45, '#dcae62');
  g.addColorStop(1, '#7a4e24');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#4a2c12';
  ctx.lineWidth = 2 * u;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(74,44,18,0.55)';
  ctx.lineWidth = 3 * u;
  ctx.beginPath();
  ctx.moveTo(cx - bw * 0.44, rimY + bh * 0.42);
  ctx.quadraticCurveTo(cx, rimY + bh * 0.62, cx + bw * 0.44, rimY + bh * 0.42);
  ctx.stroke();

  ctx.fillStyle = '#c9954a';
  ctx.beginPath();
  ctx.ellipse(cx, rimY, bw / 2, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a2c12';
  ctx.lineWidth = 2 * u;
  ctx.stroke();
  ctx.fillStyle = '#1e1a18';
  ctx.beginPath();
  ctx.ellipse(cx, rimY + 2 * u, bw * 0.4, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  if (ash > 0.04) {
    const g = ctx.createRadialGradient(cx, rimY + 10 * u, 1, cx, rimY + 12 * u, bw * 0.38);
    g.addColorStop(0, 'rgb(' + Math.round(80 + ash * 40) + ',' + Math.round(74 + ash * 38) + ',' + Math.round(68 + ash * 35) + ')');
    g.addColorStop(1, 'rgb(42,38,34)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      rimY + 8 * u + ash * 10 * u,
      bw * 0.32 + ash * 12 * u,
      ry * 0.55 + ash * 14 * u,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  return rimY;
}

/** Contents inside the burner — grows with fill 0..1. */
function drawRiteBowlContents(ctx, J, fill) {
  fill = Math.min(1, Math.max(0, fill || 0));
  if (fill < 0.02) return;
  const u = J.u;
  const items = [
    { kind: 'joss', dx: -0.16, dy: 0.0, rot: -0.22, need: 0.04, w: 66 },
    { kind: 'yuanbao', dx: 0.15, dy: 0.03, rot: 0.12, need: 0.16, w: 48 },
    { kind: 'joss', dx: 0.03, dy: -0.05, rot: 0.05, need: 0.32, w: 72 },
    { kind: 'yuanbao', dx: -0.27, dy: 0.07, rot: -0.1, need: 0.48, w: 44 },
    { kind: 'yuanbao', dx: 0.28, dy: 0.07, rot: 0.2, need: 0.64, w: 44 },
    { kind: 'joss', dx: -0.07, dy: -0.12, rot: -0.08, need: 0.8, w: 64 }
  ];
  items.forEach(function (it) {
    if (fill < it.need) return;
    const img = it.kind === 'joss' ? spriteJoss : spriteYuanbao;
    if (!spriteReady(img)) return;
    const t = Math.min(1, (fill - it.need) / 0.2);
    ctx.save();
    ctx.globalAlpha = 0.45 + t * 0.55;
    drawSprite(ctx, img, J.cx + it.dx * J.bw, J.rimY + it.dy * J.bh - (1 - t) * 16 * u, it.w * u * (0.7 + t * 0.3), it.rot);
    ctx.restore();
  });
}

/** Stack still in hand — shrinks as fill goes into the bowl. */
function drawRiteHandOffering(ctx, J, remain) {
  remain = Math.min(1, Math.max(0, remain || 0));
  if (remain < 0.06) return;
  const u = J.u;
  const items = [
    { kind: 'joss', x: 0, y: 0, rot: 0.06, w: 112 },
    { kind: 'yuanbao', x: -26, y: 24, rot: -0.1, w: 54 },
    { kind: 'yuanbao', x: 24, y: 28, rot: 0.14, w: 54 },
    { kind: 'joss', x: 6, y: -14, rot: -0.12, w: 100 }
  ];
  const show = Math.max(1, Math.ceil(remain * items.length));
  ctx.save();
  ctx.translate(J.handX, J.handY);
  ctx.scale(0.55 + remain * 0.45, 0.55 + remain * 0.45);
  items.forEach(function (it, i) {
    if (i >= show) return;
    const img = it.kind === 'joss' ? spriteJoss : spriteYuanbao;
    if (!spriteReady(img)) return;
    drawSprite(ctx, img, it.x * u, it.y * u, it.w * u, it.rot);
  });
  ctx.restore();
}

/** Classic boat-shaped 元宝. char 0..1 blacks it out. */
export function drawRiteIngot(ctx, x, y, u, char, rot) {
  u = u || 1;
  char = Math.min(1, Math.max(0, char || 0));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  if (char >= 0.96) {
    ctx.fillStyle = '#2a2420';
    ctx.beginPath();
    ctx.ellipse(0, 4 * u, 22 * u, 8 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const gold = Math.max(0.18, 1 - char * 0.92);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.22 * gold).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(0, 14 * u, 26 * u, 6 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(-30 * u, -20 * u, 28 * u, 16 * u);
  g.addColorStop(0, 'rgb(' + Math.round(170 * gold) + ',' + Math.round(110 * gold) + ',' + Math.round(28 * gold) + ')');
  g.addColorStop(0.4, 'rgb(' + Math.round(255 * gold) + ',' + Math.round(230 * gold) + ',' + Math.round(110 * gold) + ')');
  g.addColorStop(0.7, 'rgb(' + Math.round(255 * gold) + ',' + Math.round(245 * gold) + ',' + Math.round(180 * gold) + ')');
  g.addColorStop(1, 'rgb(' + Math.round(150 * gold) + ',' + Math.round(90 * gold) + ',' + Math.round(20 * gold) + ')');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-36 * u, 2 * u);
  ctx.quadraticCurveTo(-34 * u, -16 * u, -12 * u, -14 * u);
  ctx.quadraticCurveTo(-2 * u, -26 * u, 0, -28 * u);
  ctx.quadraticCurveTo(2 * u, -26 * u, 12 * u, -14 * u);
  ctx.quadraticCurveTo(34 * u, -16 * u, 36 * u, 2 * u);
  ctx.quadraticCurveTo(20 * u, 18 * u, 0, 16 * u);
  ctx.quadraticCurveTo(-20 * u, 18 * u, -36 * u, 2 * u);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2 * u;
  ctx.strokeStyle = char > 0.55 ? '#2a1810' : '#7a4a12';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,250,210,' + (0.65 * gold).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(-2 * u, -16 * u, 7 * u, 4.5 * u, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ---------- paper-effigy fire and smoke (flat colour + dark ink outline) ---------- */

const STICKER_INK = '#2b1512';
const STICKER_CREAM = '#f6ecd8';

/** Paint the current path as a paper sticker: cream border, dark ink outline, flat fill. */
function stickerPaint(ctx, fill, ink, border) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (border > 0) {
    ctx.strokeStyle = STICKER_CREAM;
    ctx.lineWidth = ink * 2 + border * 2;
    ctx.stroke();
  }
  ctx.strokeStyle = STICKER_INK;
  ctx.lineWidth = ink * 2;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** One flame tongue outline; wob bends the tip sideways. */
function flamePath(ctx, x, y, h, w, wob) {
  const tipX = x + wob;
  const tipY = y - h;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y);
  ctx.bezierCurveTo(x - w * 0.95, y - h * 0.3, x - w * 0.35 + wob * 0.5, y - h * 0.7, tipX, tipY);
  ctx.bezierCurveTo(x + w * 0.35 + wob * 0.5, y - h * 0.7, x + w * 0.95, y - h * 0.3, x + w * 0.5, y);
  ctx.closePath();
}

/** Vector fallback flame: three flat layers with ink outlines, no gradients. */
export function drawFlameTongue(ctx, x, y, h, w, phase, alpha) {
  alpha = alpha == null ? 1 : alpha;
  const wob = Math.sin(phase) * w * 0.22;
  const k = Math.max(1, w / 26);
  ctx.save();
  ctx.globalAlpha = alpha;
  flamePath(ctx, x, y, h, w, wob);
  stickerPaint(ctx, '#d93a1e', 2.2 * k, 3 * k);
  flamePath(ctx, x, y - h * 0.06, h * 0.68, w * 0.64, wob * 0.7);
  stickerPaint(ctx, '#f58a1f', 1.8 * k, 0);
  flamePath(ctx, x, y - h * 0.12, h * 0.4, w * 0.34, wob * 0.4);
  stickerPaint(ctx, '#ffd84a', 1.6 * k, 0);
  ctx.restore();
}

const flameSprites = [spriteFlameA, spriteFlameB, spriteFlameC];
const smokeSprites = [spriteSmokeA, spriteSmokeB];

/** Flame sticker anchored at its base: (x, y) is the bottom-centre. kind 0..2. */
export function drawFlameSticker(ctx, kind, x, y, w, rot, alpha, stretch) {
  const img = flameSprites[kind] || flameSprites[0];
  if (!spriteReady(img)) {
    drawFlameTongue(ctx, x, y, w * 1.3 * (stretch || 1), w * 0.6, (rot || 0) * 7, alpha);
    return;
  }
  const h = w * (img.naturalHeight / img.naturalWidth) * (stretch || 1);
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}

/** Vector fallback smoke: kind 0 is a wisp, kind 1 a cloud puff. */
function smokePath(ctx, x, y, w, kind) {
  const r = w * 0.5;
  ctx.beginPath();
  if (kind === 0) {
    ctx.moveTo(x - r * 0.2, y + r * 0.95);
    ctx.bezierCurveTo(x - r * 0.75, y + r * 0.3, x + r * 0.75, y - r * 0.2, x + r * 0.1, y - r * 0.95);
    ctx.bezierCurveTo(x + r * 0.4, y - r * 0.2, x - r * 0.3, y + r * 0.3, x + r * 0.22, y + r * 0.95);
    ctx.closePath();
  } else {
    ctx.arc(x - r * 0.42, y + r * 0.14, r * 0.48, 0, Math.PI * 2);
    ctx.arc(x + r * 0.04, y - r * 0.16, r * 0.6, 0, Math.PI * 2);
    ctx.arc(x + r * 0.5, y + r * 0.18, r * 0.42, 0, Math.PI * 2);
    ctx.closePath();
  }
}

/** Smoke sticker centred on (x, y). kind 0 is a tall wisp, kind 1 a cloud puff. */
export function drawSmokeSticker(ctx, kind, x, y, w, rot, alpha) {
  const img = smokeSprites[kind] || smokeSprites[0];
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (spriteReady(img)) {
    const h = w * (img.naturalHeight / img.naturalWidth);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    smokePath(ctx, 0, 0, w, kind);
    stickerPaint(ctx, kind === 0 ? '#ece7df' : '#ddd7cd', Math.max(1.4, w * 0.045), Math.max(2, w * 0.07));
  }
  ctx.restore();
}

/** Flat four-point spark with an ink outline. */
export function drawRiteSpark(ctx, x, y, size, alpha) {
  const s = size * 2.4;
  const q = s * 0.34;
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + q, y - q);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x + q, y + q);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - q, y + q);
  ctx.lineTo(x - s, y);
  ctx.lineTo(x - q, y - q);
  ctx.closePath();
  stickerPaint(ctx, '#ffb02e', Math.max(1, size * 0.5), 0);
  ctx.restore();
}

/** A few rising paper smoke stickers above the burner — never a grey fog over the offerings. */
export function drawRiteBurnPlume(ctx, cx, y, u, char, time) {
  if (char < 0.02) return;
  const n = 2 + Math.floor(char);
  for (let i = 0; i < n; i++) {
    const ph = (time * 0.26 + i / n) % 1;
    const rise = ph * 165 * u;
    const sway = Math.sin(time * 0.8 + i * 2.1) * (6 + ph * 18) * u;
    const w = (24 + ph * 30) * u * (0.85 + char * 0.3);
    const a = Math.sin(ph * Math.PI) * (0.24 + char * 0.22);
    drawSmokeSticker(ctx, i % 2, cx + sway, y - 46 * u - rise, w, sway * 0.006, a);
  }
}

export function drawRiteJossBurn(ctx, cx, cy, u, burn, time, labelIngot, scraps) {
  u = u || 1;
  burn = Math.min(1, Math.max(0, burn || 0));
  time = time || 0;
  scraps = scraps || [];
  const char = burn;
  const J = riteJossLayout(cx, cy, u);

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, J.footY, J.bw * 0.34, 7 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  drawRiteBurner(ctx, J, char);
  drawRiteBowlContents(ctx, J, char);
  drawRiteHandOffering(ctx, J, Math.max(0, 1 - char));

  scraps.forEach(function (s) {
    const t = Math.min(1, Math.max(0, s.life / s.max));
    if (t >= 1) return;
    const img = s.kind === 'yuanbao' ? spriteYuanbao : spriteJoss;
    const k = 1 - t * 0.55;                 // shrinks as it burns
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot || 0);
    ctx.globalAlpha = t > 0.8 ? (1 - t) / 0.2 : 1;
    if (spriteReady(img)) {
      drawSprite(ctx, img, 0, 0, (s.kind === 'yuanbao' ? 34 : 42) * u * k, 0);
    } else if (s.kind === 'yuanbao') {
      drawRiteIngot(ctx, 0, 0, u * 0.52, Math.min(1, t * 1.35), (s.rot || 0) * 0.3);
    } else {
      const scorch = Math.min(1, t * 1.35);
      const g = ctx.createLinearGradient(-10 * u, 0, 10 * u, 0);
      g.addColorStop(0, scorch > 0.5 ? '#6a5a48' : '#b8860b');
      g.addColorStop(0.5, scorch > 0.5 ? '#a89888' : '#ffe566');
      g.addColorStop(1, scorch > 0.5 ? '#5a5048' : '#c9a227');
      ctx.fillStyle = g;
      ctx.fillRect(-9 * u, -6 * u, 18 * u, 12 * u);
    }
    ctx.restore();
  });

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.restore();
}

/** Torn scrap of the villain paper (fed to the sealed tiger). */
export function drawRiteScrap(ctx, x, y, w, rot, alpha) {
  if (!spriteReady(spriteScrap)) return;
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  drawSprite(ctx, spriteScrap, x, y, w, rot || 0);
  ctx.restore();
}

/** Paper-cut halo behind the 3D Guanyin. lit 0..1 keeps it dim until the deity arrives. */
export function drawDeityHalo(ctx, cx, cy, r, lit, time) {
  if (!spriteReady(spriteHalo)) return;
  const d = r * 2;
  const h = d * (spriteHalo.naturalHeight / spriteHalo.naturalWidth);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = 0.3 + Math.min(1, Math.max(0, lit)) * 0.7;
  const breathe = 1 + Math.sin((time || 0) * 1.6) * 0.012;
  ctx.scale(breathe, breathe);
  ctx.rotate(Math.sin((time || 0) * 0.35) * 0.04);
  ctx.drawImage(spriteHalo, -d / 2, -h / 2, d, h);
  ctx.restore();
}

/* ---------- invite props (same sticker set) ---------- */

const spriteGuanyin = loadSprite('sprite-guanyin.webp');
const spriteCenser = loadSprite('sprite-censer.webp');
const spriteStick = loadSprite('sprite-stick.webp');

/** True once the invite stickers have decoded (the smoke test waits for this). */
export function inviteSpritesReady() {
  return [spriteGuanyin, spriteCenser, spriteStick].every(spriteReady);
}

/** Ash surface of the censer sticker as a fraction of its height. */
const CENSER_ASH_FY = 0.2;

/** Seated Guanyin sticker, growing from the lotus seat. appear 0..1. Returns false if not decoded. */
export function drawInviteDeity(ctx, cx, bottomY, h, appear) {
  if (!spriteReady(spriteGuanyin)) return false;
  const w = h * (spriteGuanyin.naturalWidth / spriteGuanyin.naturalHeight);
  const k = appear == null ? 1 : appear;
  ctx.save();
  ctx.translate(cx, bottomY);
  ctx.scale(k, k);
  ctx.drawImage(spriteGuanyin, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}

/** Incense burner. Returns the y of the ash surface where the sticks stand. */
export function drawInviteCenser(ctx, cx, baseY, bw) {
  if (spriteReady(spriteCenser)) {
    const h = bw * (spriteCenser.naturalHeight / spriteCenser.naturalWidth);
    const drawY = baseY - h;
    ctx.drawImage(spriteCenser, cx - bw / 2, drawY, bw, h);
    return drawY + h * CENSER_ASH_FY;
  }
  const bh = bw * 0.46;
  const rimY = baseY - bh;
  const ry = bw * 0.13;
  ctx.fillStyle = '#5c3a1c';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * bw * 0.27, baseY + 2, bw * 0.07, bw * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(cx - bw / 2, rimY);
  ctx.bezierCurveTo(cx - bw / 2, rimY + bh * 0.9, cx - bw * 0.36, baseY, cx - bw * 0.2, baseY);
  ctx.lineTo(cx + bw * 0.2, baseY);
  ctx.bezierCurveTo(cx + bw * 0.36, baseY, cx + bw / 2, rimY + bh * 0.9, cx + bw / 2, rimY);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
  g.addColorStop(0, '#7a4e24');
  g.addColorStop(0.45, '#dcae62');
  g.addColorStop(1, '#7a4e24');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#4a2c12';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#c9954a';
  ctx.beginPath();
  ctx.ellipse(cx, rimY, bw / 2, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d857c';
  ctx.beginPath();
  ctx.ellipse(cx, rimY + 1, bw * 0.42, ry * 0.74, 0, 0, Math.PI * 2);
  ctx.fill();
  return rimY;
}

/** One incense stick from (x0, y0) in the ash to (x1, y1) at the tip. */
export function drawInviteStick(ctx, x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (spriteReady(spriteStick)) {
    const img = spriteStick;
    // The sticker has a little holder at the bottom: only the top 86% is the stick.
    const srcH = img.naturalHeight * 0.86;
    const drawH = len * 1.04;
    const w = Math.max(9, drawH * (img.naturalWidth / srcH));
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(Math.atan2(x1 - x0, y0 - y1));
    ctx.drawImage(img, 0, 0, img.naturalWidth, srcH, -w / 2, -drawH, w, drawH);
    ctx.restore();
    return;
  }
  ctx.strokeStyle = '#6b2f22';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
