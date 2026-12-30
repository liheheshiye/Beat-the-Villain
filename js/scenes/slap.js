/**
 * Slap scene: the villain paper lies on a board; every tap swings a slipper onto it.
 *
 * How the damage works
 *  - The paper is an offscreen 720px texture (picture + title + optional name).
 *  - Each hit stamps a footprint and cracks INTO that texture, so the damage is permanent.
 *  - The sheet is also a jittered N x N mesh of quads. A hit adds "damage" to nearby quads.
 *  - On hits 5 / 10 / 15 a few of the most damaged quads tear off and fall (stages 1-3).
 *  - On hit 20 every remaining quad flies apart (stage 4: the paper is gone).
 */
import { HITS_TO_SHATTER, STAGE_HITS, PAPER_PX } from '../config.js';
import { store } from '../store.js';
import { t } from '../i18n.js';
import { sfx } from '../audio.js';
import { rand, clamp, lerp, easeInQuad, easeOutCubic, easeOutBack, buzz, buzzSlapImpact } from '../util.js';
import { roundRect, drawCover, drawSlipper, makeStamp, drawPaperFigure, drawYellowPaper, SERIF } from '../gfx/draw.js?v=72';
import { slipperSkin } from '../incense.js';

const N = 9;                          // mesh is N x N torn quads
const SLIPPER_RATIO = 0.42;           // slipper length relative to the paper side
const SWING_DOWN = 0.085;             // seconds from tap to impact
const SWING_UP = 0.2;                 // seconds to lift the slipper again
const STAGE_DETACH = [0, 4, 10, 18];  // quads torn off at stages 1 / 2 / 3 (stage 4 = all)

export function createSlapScene(app) {
  let active = false;
  let time = 0;
  let paper = null;
  let mesh = [];
  let loose = [];
  let dust = [];
  let pops = [];
  let banner = null;
  let hits = 0;
  let done = false;
  let doneAt = 0;
  let shownDone = false;
  let swing = null;
  let shake = 0;
  let flash = 0;
  let wobble = 0;
  let rect = { x: 0, y: 0, size: 1, s: 1 };
  const slip = { x: 0, y: 0, rot: 0.5, lift: 1 };
  const stamp = makeStamp(PAPER_PX * SLIPPER_RATIO);

  /* ---------- paper texture ---------- */

  function fitFont(g, text, maxW, size, weight) {
    let px = size;
    g.font = weight + ' ' + px + 'px ' + SERIF;
    while (g.measureText(text).width > maxW && px > 18) {
      px -= 2;
      g.font = weight + ' ' + px + 'px ' + SERIF;
    }
  }

  function composePaper() {
    const P = PAPER_PX;
    paper = document.createElement('canvas');
    paper.width = P;
    paper.height = P;
    const g = paper.getContext('2d');

    if (store.photo) {
      g.fillStyle = '#f3e7cf';
      g.fillRect(0, 0, P, P);
    } else {
      drawYellowPaper(g, 0, 0, P, P, { torn: false });
    }

    const m = 18;
    const top = 92;
    const ph = 512;
    g.save();
    roundRect(g, m, top, P - m * 2, ph, 10);
    g.clip();
    if (store.photo) drawCover(g, store.photo, m, top, P - m * 2, ph);
    else drawPaperFigure(g, m, top, P - m * 2, ph, { paper: false });
    g.restore();
    if (store.photo) {
      g.strokeStyle = '#c22d27';
      g.lineWidth = 4;
      roundRect(g, m, top, P - m * 2, ph, 10);
      g.stroke();
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#c22d27';
    fitFont(g, t('paper.title'), P - 120, 62, '900');
    g.fillText(t('paper.title'), P / 2, 50);

    g.fillStyle = store.name ? '#1b1218' : 'rgba(27,18,24,0.45)';
    fitFont(g, store.name || t('paper.noname'), P - 80, 56, '700');
    g.fillText(store.name || t('paper.noname'), P / 2, 664);

    if (store.photo) {
      for (let i = 0; i < 240; i++) {
        g.fillStyle = 'rgba(120,90,60,' + (Math.random() * 0.07).toFixed(3) + ')';
        g.fillRect(Math.random() * P, Math.random() * P, 2 + Math.random() * 10, 1);
      }
      g.strokeStyle = 'rgba(140,40,30,0.5)';
      g.lineWidth = 6;
      g.strokeRect(3, 3, P - 6, P - 6);
    }
  }

  /* ---------- mesh ---------- */

  function makeQuad(p) {
    const cx = (p[0].x + p[1].x + p[2].x + p[3].x) / 4;
    const cy = (p[0].y + p[1].y + p[2].y + p[3].y) / 4;
    return {
      pts: p, cx: cx, cy: cy,
      attached: true,
      damage: 0,
      x: cx, y: cy, vx: 0, vy: 0, rot: 0, vrot: 0, spin: 0, vspin: 0, alpha: 1, life: 0,
      path: function (ctx, ox, oy) {
        const dx = ox || 0;
        const dy = oy || 0;
        ctx.moveTo(p[0].x - dx, p[0].y - dy);
        ctx.lineTo(p[1].x - dx, p[1].y - dy);
        ctx.lineTo(p[2].x - dx, p[2].y - dy);
        ctx.lineTo(p[3].x - dx, p[3].y - dy);
        ctx.closePath();
      }
    };
  }

  function buildMesh() {
    const cell = PAPER_PX / N;
    const j = cell * 0.3;
    const pts = [];
    for (let row = 0; row <= N; row++) {
      for (let col = 0; col <= N; col++) {
        let x = col * cell;
        let y = row * cell;
        if (col > 0 && col < N) x += rand(-j, j);
        if (row > 0 && row < N) y += rand(-j, j);
        pts.push({ x: x, y: y });
      }
    }
    mesh = [];
    for (let row = 0; row < N; row++) {
      for (let col = 0; col < N; col++) {
        const a = pts[row * (N + 1) + col];
        const b = pts[row * (N + 1) + col + 1];
        const c = pts[(row + 1) * (N + 1) + col + 1];
        const d = pts[(row + 1) * (N + 1) + col];
        mesh.push(makeQuad([a, b, c, d]));
      }
    }
  }

  function release(q, px, py, power) {
    q.attached = false;
    const a = Math.atan2(q.cy - py, q.cx - px) + rand(-0.4, 0.4);
    const sp = rand(120, 420) * power;
    q.x = q.cx;
    q.y = q.cy;
    q.vx = Math.cos(a) * sp;
    q.vy = Math.sin(a) * sp - rand(80, 380) * power;
    q.rot = 0;
    q.vrot = rand(-6, 6);
    q.spin = 0;
    q.vspin = rand(-9, 9);
    q.alpha = 1;
    q.life = 0;
    loose.push(q);
  }

  function detachTop(k, px, py) {
    const dist = function (q) { return Math.hypot(q.cx - px, q.cy - py); };
    const list = mesh.filter(function (q) { return q.attached; });
    list.sort(function (a, b) { return (b.damage - a.damage) || (dist(a) - dist(b)); });
    list.slice(0, k).forEach(function (q) { release(q, px, py, 1); });
  }

  function detachAll(px, py) {
    mesh.forEach(function (q) { if (q.attached) release(q, px, py, 2.2); });
  }

  /* ---------- damage ---------- */

  /**
   * Cracks get deeper as the hit count rises: more of them, longer, wider and darker,
   * each with a soft crease shadow underneath so they read as folds rather than pen lines.
   */
  function drawCracks(g, x, y, depth, stage) {
    const count = 2 + Math.floor(depth * HITS_TO_SHATTER / 4) + (stage ? 3 : 0);
    const len = 90 + depth * 170 + (stage ? 50 : 0);
    const width = 1.4 + depth * 2.4;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < count; i++) {
      let a = rand(0, Math.PI * 2);
      let cx = x;
      let cy = y;
      const l = len * rand(0.5, 1.2);
      const steps = 4 + Math.floor(Math.random() * 4);
      g.beginPath();
      g.moveTo(cx, cy);
      for (let s = 0; s < steps; s++) {
        a += rand(-0.45, 0.45);
        cx += Math.cos(a) * l / steps;
        cy += Math.sin(a) * l / steps;
        g.lineTo(cx, cy);
        if (Math.random() < 0.3 + depth * 0.25) {
          const ba = a + (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.2);
          const bl = l * 0.25;
          g.lineTo(cx + Math.cos(ba) * bl, cy + Math.sin(ba) * bl);
          g.moveTo(cx, cy);
        }
      }
      // soft crease shadow, then the sharp crack on top
      g.strokeStyle = 'rgba(40,20,20,' + (0.1 + depth * 0.14).toFixed(3) + ')';
      g.lineWidth = width * 3.2 + 3;
      g.stroke();
      g.strokeStyle = 'rgba(24,12,14,' + rand(0.55, 0.75).toFixed(2) + ')';
      g.lineWidth = width * rand(0.7, 1.2);
      g.stroke();
    }
    g.restore();
  }

  function burst(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(60, 320);
      dust.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(40, 160),
        life: 0, max: rand(0.35, 0.8), size: rand(2, 5),
        color: i % 3 === 0 ? '#e7b85a' : '#f3e7cf'
      });
    }
  }

  /** sx, sy: impact point in CSS pixels; rot: slipper angle. */
  function impact(sx, sy, rot) {
    hits++;
    store.hits = hits;
    const stage = STAGE_HITS.indexOf(hits) + 1;   // 0 = ordinary hit, 1..4 = stage hit
    const px = (sx - rect.x) / rect.s;
    const py = (sy - rect.y) / rect.s;

    const g = paper.getContext('2d');
    g.save();
    g.translate(px, py);
    g.rotate(rot);
    // Footprints are layered onto the sheet and get a little heavier with every hit.
    g.globalAlpha = Math.min(0.78, 0.52 + hits * 0.012);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(stamp, -stamp.width / 2, -stamp.height / 2);
    g.restore();
    drawCracks(g, px, py, hits / HITS_TO_SHATTER, stage);

    const reach = (PAPER_PX / N) * 1.7;
    for (const q of mesh) {
      if (!q.attached) continue;
      const d = Math.hypot(q.cx - px, q.cy - py);
      if (d < reach) q.damage += 1 - d / reach;
    }

    if (stage === 4) detachAll(px, py);
    else if (stage > 0) detachTop(STAGE_DETACH[stage], px, py);

    sfx.slap(1);
    if (stage === 1) sfx.crack();
    else if (stage === 2 || stage === 3) sfx.tear();
    else if (stage === 4) sfx.shatter();

    // Extra punch on crack / tear / shatter (base slap pulse is scheduled on tap).
    if (stage === 4) buzz([36, 22, 52, 18, 40]);
    else if (stage > 0) buzz(52);
    shake = stage === 4 ? 1 : stage ? 0.8 : 0.45;
    flash = stage === 4 ? 0.9 : 0.45;
    wobble = 1;
    burst(sx, sy, stage ? 26 : 12);
    pops.push({ x: sx, y: sy, n: hits, t: 0, rot: rand(-0.25, 0.25) });
    if (stage) banner = { key: 'slap.stage' + stage, t: 0 };

    // Cycle classic slap chants as subtitles (folk lines, not stage banners).
    const chantEl = document.getElementById('chant');
    if (chantEl) {
      if (stage === 4) {
        chantEl.textContent = t('slap.chantDone');
      } else if (!stage) {
        chantEl.textContent = t('slap.chant' + ((hits - 1) % 10 + 1));
      }
      if (stage === 4 || !stage) {
        chantEl.hidden = false;
        chantEl.classList.remove('pulse');
        void chantEl.offsetWidth;
        chantEl.classList.add('pulse');
      }
    }

    app.ui.refreshHit(true);
    if (stage === 4) {
      done = true;
      doneAt = time;
      app.ui.setGuide('slap.guideDone');
    }
  }

  /* ---------- scene interface ---------- */

  function layout(w, h) {
    const top = 118;
    const bottom = h - 140;
    const size = Math.max(120, Math.min(w * 0.86, bottom - top, 520));
    rect = { size: size, x: (w - size) / 2, y: top + (bottom - top - size) / 2, s: size / PAPER_PX };
  }

  function enter() {
    active = true;
    time = 0;
    hits = 0;
    done = false;
    shownDone = false;
    swing = null;
    shake = 0;
    flash = 0;
    wobble = 0;
    loose = [];
    dust = [];
    pops = [];
    banner = null;
    store.hits = 0;
    composePaper();
    buildMesh();
    layout(app.view.w, app.view.h);
    slip.x = rect.x + rect.size * 0.74;
    slip.y = rect.y + rect.size * 0.16;
    slip.rot = 0.55;
    slip.lift = 1;
    app.ui.refreshHit(false);
    app.ui.setGuide('slap.guide');
    app.ui.show('btn-to-rite', false);
    const chantEl = document.getElementById('chant');
    if (chantEl) {
      chantEl.hidden = true;
      chantEl.textContent = '';
    }
  }

  function exit() {
    active = false;
    const chantEl = document.getElementById('chant');
    if (chantEl) chantEl.hidden = true;
  }

  function pointerDown(x, y) {
    if (!active || done || swing) return;
    const L = rect.size * SLIPPER_RATIO;
    // Taps outside the sheet still land on it (nearest edge), so every tap counts.
    const px = clamp((x - rect.x) / rect.s, 60, PAPER_PX - 60);
    const py = clamp((y - rect.y) / rect.s, 60, PAPER_PX - 60);
    const tx = rect.x + px * rect.s;
    const ty = rect.y + py * rect.s;
    const rot = rand(-0.9, 0.9);
    swing = {
      t: 0, hit: false,
      fx: slip.x, fy: slip.y, fr: slip.rot,
      tx: tx, ty: ty, rot: rot,
      hx: tx + L * 0.22, hy: ty - L * 0.26, hr: rot - 0.45
    };
    // Schedule impact vibration from the tap (rAF impact alone is often blocked).
    buzzSlapImpact(SWING_DOWN * 1000, 30);
    sfx.whoosh();
  }

  function update(dt) {
    if (!active) return;
    time += dt;
    shake = Math.max(0, shake - dt * 3.4);
    flash = Math.max(0, flash - dt * 4.5);
    wobble = Math.max(0, wobble - dt * 5);

    if (swing) {
      swing.t += dt;
      if (swing.t < SWING_DOWN) {
        const k = easeInQuad(swing.t / SWING_DOWN);
        slip.x = lerp(swing.fx, swing.tx, k);
        slip.y = lerp(swing.fy, swing.ty, k);
        slip.rot = lerp(swing.fr, swing.rot, k);
        slip.lift = 1 - k;
      } else {
        if (!swing.hit) {
          swing.hit = true;
          impact(swing.tx, swing.ty, swing.rot);
        }
        const k = easeOutCubic(clamp((swing.t - SWING_DOWN) / SWING_UP, 0, 1));
        slip.x = lerp(swing.tx, swing.hx, k);
        slip.y = lerp(swing.ty, swing.hy, k);
        slip.rot = lerp(swing.rot, swing.hr, k);
        slip.lift = k;
        if (k >= 1) swing = null;
      }
    }

    for (const q of loose) {
      q.life += dt;
      q.vy += 1500 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vrot * dt;
      q.spin += q.vspin * dt;
      if (q.life > 1.3) q.alpha = Math.max(0, 1 - (q.life - 1.3) / 0.7);
    }
    if (loose.length && loose[0].life > 2.2) {
      loose = loose.filter(function (q) { return q.alpha > 0; });
    }

    for (const d of dust) {
      d.life += dt;
      d.vy += 600 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    if (dust.length) dust = dust.filter(function (d) { return d.life < d.max; });

    for (const p of pops) p.t += dt;
    if (pops.length) pops = pops.filter(function (p) { return p.t < 0.7; });

    if (banner) {
      banner.t += dt;
      if (banner.t > 1.1) banner = null;
    }

    if (done && !shownDone && time - doneAt > 0.9) {
      shownDone = true;
      app.ui.show('btn-to-rite', true);
    }
  }

  function drawBoard(ctx) {
    const pad = 20;
    const x = rect.x - pad;
    const y = rect.y - pad;
    const size = rect.size + pad * 2;
    for (let i = 6; i >= 1; i--) {
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      roundRect(ctx, x - i * 3, y - i * 3 + i * 3, size + i * 6, size + i * 6, 16 + i * 2);
      ctx.fill();
    }
    const g = ctx.createLinearGradient(0, y, 0, y + size);
    g.addColorStop(0, '#6a211f');
    g.addColorStop(1, '#3a1014');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, size, size, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(231,184,90,0.5)';
    ctx.lineWidth = 2;
    roundRect(ctx, x + 7, y + 7, size - 14, size - 14, 11);
    ctx.stroke();
  }

  function draw(ctx, w, h) {
    layout(w, h);
    const s = rect.s;
    const cx = rect.x + rect.size / 2;
    const cy = rect.y + rect.size / 2;

    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake * 18, (Math.random() - 0.5) * shake * 18);

    drawBoard(ctx);

    // paper space
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1 + wobble * 0.025, 1 + wobble * 0.025);
    ctx.translate(-cx, -cy);
    ctx.translate(rect.x, rect.y);
    ctx.scale(s, s);

    let attached = 0;
    ctx.beginPath();
    for (const q of mesh) {
      if (!q.attached) continue;
      attached++;
      q.path(ctx, 0, 0);
    }
    if (attached) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.clip();
      ctx.drawImage(paper, 0, 0);
      ctx.restore();
    }

    for (const q of loose) {
      ctx.save();
      ctx.globalAlpha = q.alpha;
      ctx.translate(q.x, q.y);
      ctx.rotate(q.rot);
      ctx.scale(Math.cos(q.spin), 1);
      ctx.beginPath();
      q.path(ctx, q.cx, q.cy);
      ctx.clip();
      ctx.drawImage(paper, -q.cx, -q.cy);
      ctx.restore();
    }
    ctx.restore();

    // dust
    for (const d of dust) {
      ctx.globalAlpha = 1 - d.life / d.max;
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
    }
    ctx.globalAlpha = 1;

    // hit pop-ups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const p of pops) {
      const k = p.t / 0.7;
      ctx.save();
      ctx.globalAlpha = clamp(1 - k, 0, 1);
      ctx.translate(p.x, p.y - 34 - k * 46);
      ctx.rotate(p.rot);
      ctx.font = '900 ' + Math.round(26 + (1 - k) * 8) + 'px ' + SERIF;
      const label = t('slap.hit') + ' ' + p.n;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(60,10,10,0.9)';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = '#ffd978';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    if (flash > 0.01) {
      ctx.fillStyle = 'rgba(255,240,220,' + (flash * 0.22).toFixed(3) + ')';
      ctx.fillRect(-30, -30, w + 60, h + 60);
    }

    drawSlipper(ctx, slip.x, slip.y, rect.size * SLIPPER_RATIO, slip.rot, slip.lift, slipperSkin());

    // stage banner (on top of everything)
    if (banner) {
      const grow = banner.t < 0.25 ? easeOutBack(banner.t / 0.25) : 1;
      const alpha = banner.t > 0.8 ? clamp(1 - (banner.t - 0.8) / 0.3, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(w / 2, cy);
      ctx.scale(grow, grow);
      ctx.rotate(-0.06);
      ctx.font = '900 ' + Math.round(Math.min(w * 0.16, 76, rect.size * 0.3)) + 'px ' + SERIF;
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#5e1413';
      const text = t(banner.key);
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = banner.key === 'slap.stage4' ? '#ffd978' : '#f6ecdc';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  return { enter: enter, exit: exit, update: update, draw: draw, pointerDown: pointerDown };
}
