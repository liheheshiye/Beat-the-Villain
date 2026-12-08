/**
 * Procedural artwork shared by the scenes.
 * Everything is drawn with Canvas paths at runtime — there are no bitmap assets.
 */
import { SERIF } from './fonts.js';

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

/** lift: 0 = flat on the surface, 1 = raised (bigger, shadow further away). */
export function drawSlipper(ctx, x, y, L, rot, lift) {
  const W = L * 0.42;
  const s = 1 + lift * 0.12;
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

  ctx.fillStyle = '#7f1f1b';
  solePath(ctx, L, W);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -L * 0.012);
  ctx.scale(0.9, 0.94);
  solePath(ctx, L, W);
  const g = ctx.createLinearGradient(-W / 2, -L / 2, W / 2, L / 2);
  g.addColorStop(0, '#f2604f');
  g.addColorStop(1, '#c9352c');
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

/** The stand-in "villain" used when the player does not pick a picture. */
export function drawPaperFigure(g, x, y, w, h) {
  g.save();
  g.fillStyle = '#f3e7cf';
  g.fillRect(x, y, w, h);
  g.strokeStyle = '#c22d27';
  g.lineWidth = Math.max(2, w * 0.012);
  g.strokeRect(x + w * 0.05, y + h * 0.05, w * 0.9, h * 0.9);

  const cx = x + w / 2;
  const top = y + h * 0.16;
  const u = Math.min(w, h) / 100;
  g.strokeStyle = '#1b1218';
  g.fillStyle = '#1b1218';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 5 * u;

  g.beginPath();
  g.arc(cx, top + 10 * u, 11 * u, 0, Math.PI * 2);
  g.fill();

  g.beginPath();
  g.moveTo(cx - 13 * u, top + 26 * u);
  g.lineTo(cx + 13 * u, top + 26 * u);
  g.lineTo(cx + 9 * u, top + 58 * u);
  g.lineTo(cx - 9 * u, top + 58 * u);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(cx - 12 * u, top + 30 * u);
  g.lineTo(cx - 30 * u, top + 46 * u);
  g.moveTo(cx + 12 * u, top + 30 * u);
  g.lineTo(cx + 30 * u, top + 46 * u);
  g.moveTo(cx - 6 * u, top + 57 * u);
  g.lineTo(cx - 12 * u, top + 80 * u);
  g.moveTo(cx + 6 * u, top + 57 * u);
  g.lineTo(cx + 12 * u, top + 80 * u);
  g.stroke();

  g.strokeStyle = '#c22d27';
  g.lineWidth = 3 * u;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * 34 * u, top + 6 * u);
    g.bezierCurveTo(cx + s * 44 * u, top + 16 * u, cx + s * 26 * u, top + 24 * u, cx + s * 38 * u, top + 34 * u);
    g.stroke();
  }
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
