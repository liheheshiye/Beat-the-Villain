/**
 * Invite scene: tap three times to light three incense sticks, then the deity appears.
 * Taps anywhere on the stage count, so it stays easy on small screens.
 * Props are original paper-effigy stickers, the same set as the rite steps.
 * Set USE_3D_DEITY to true to bring back the CC0 3D scan instead of the sticker (then also put
 * models/guanyin.glb, js/vendor/GLTFLoader.js, js/vendor/DRACOLoader.js and js/vendor/draco/*
 * back into the sw.js precache list).
 */
import { sfx } from '../audio.js';
import { rand, clamp, easeOutBack, buzz } from '../util.js';
import {
  drawAltar,
  drawDeityHalo,
  drawInviteDeity,
  drawInviteCenser,
  drawInviteStick
} from '../gfx/draw.js?v=68';

const USE_3D_DEITY = false;

export function createInviteScene(app) {
  let active = false;
  let time = 0;
  let lit = 0;
  let summonAt = -1;
  let summonT = 0;
  let summoned = false;
  let smoke = [];
  let deity3d = null;
  const sticks = [0, 1, 2].map(function () { return { lit: false, t: 0 }; });

  if (USE_3D_DEITY) {
    import('./deity3d.js').then(function (m) {
      deity3d = m.createDeity3d();
      if (active) {
        deity3d.setLit(lit / 3);
        deity3d.setSummoned(summoned);
        deity3d.setVisible(true);
      }
    }).catch(function () { deity3d = null; });
  }

  function layout(w, h) {
    const top = 118;                 // below the guide line
    const bottom = h - 96;           // above the start button
    const bw = Math.min(w * 0.44, 190, Math.max(60, (bottom - top) * 0.42));
    const groundY = clamp(h * 0.66, top + 250, Math.max(top + 150, bottom - 30));
    const stickTop = groundY - bw * 0.82;   // highest incense tip
    const haloR = clamp((stickTop - top) / 2.4, 28, Math.min(w * 0.2, 78));
    return { cx: w / 2, bw: bw, groundY: groundY, haloR: haloR, haloY: (top + stickTop) / 2 };
  }

  function enter() {
    active = true;
    time = 0;
    lit = 0;
    summonAt = -1;
    summonT = 0;
    summoned = false;
    smoke = [];
    sticks.forEach(function (s) { s.lit = false; s.t = 0; });
    app.ui.show('btn-invite-start', false);
    app.ui.setGuide('invite.guide1', { n: 0 });
    if (deity3d) {
      deity3d.setLit(0);
      deity3d.setSummoned(false);
      deity3d.setVisible(true);
    }
  }

  function exit() {
    active = false;
    if (deity3d) deity3d.setVisible(false);
  }

  function summon() {
    summoned = true;
    summonT = 0;
    sfx.gong();
    buzz([30, 40, 30]);
    app.ui.setGuide('invite.guide3');
    app.ui.show('btn-invite-start', true);
    if (deity3d) deity3d.setSummoned(true);
  }

  function pointerDown() {
    if (!active || summoned || lit >= 3) return;
    sticks[lit].lit = true;
    sticks[lit].t = 0;
    lit++;
    sfx.bell();
    buzz(15);
    if (lit < 3) {
      app.ui.setGuide('invite.guide1', { n: lit });
    } else {
      app.ui.setGuide('invite.guide2');
      summonAt = time + 0.9;
    }
  }

  function update(dt) {
    if (!active) return;
    time += dt;
    if (summonAt > 0 && time >= summonAt) { summonAt = -1; summon(); }
    if (summoned) summonT += dt;

    sticks.forEach(function (s) {
      if (!s.lit) return;
      s.t += dt;
      if (Math.random() < dt * 9) {
        smoke.push({ x: 0, y: 0, vx: rand(-8, 8), vy: -rand(28, 56), r: 3, life: 0, max: rand(1.6, 2.6), ph: rand(0, 6.28) });
      }
    });
    for (const p of smoke) {
      p.life += dt;
      p.x += (p.vx + Math.sin(p.life * 2.4 + p.ph) * 14) * dt;
      p.y += p.vy * dt;
      p.r += 9 * dt;
    }
    if (smoke.length && smoke[0].life > smoke[0].max) smoke = smoke.filter(function (p) { return p.life < p.max; });
    if (deity3d) {
      deity3d.setLit(lit / 3);
      deity3d.update(dt);
    }
  }

  function draw(ctx, w, h) {
    const L = layout(w, h);
    const size = Math.min(L.haloR * 5.2, w * 0.58, 300);
    if (deity3d) deity3d.place(L.cx, L.haloY, size);
    // Paper-cut halo behind the deity: dim while the incense is being lit, full once the deity arrives.
    drawDeityHalo(ctx, L.cx, L.haloY - size * 0.06, size * 0.5, summoned ? 1 : (lit / 3) * 0.45, time);
    if (summoned && !deity3d) {
      drawInviteDeity(ctx, L.cx, L.haloY + size * 0.4, size * 1.05, easeOutBack(clamp(summonT / 0.45, 0, 1)));
    }
    drawAltar(ctx, w, h, L.groundY);

    const censerW = L.bw * 0.8;
    const baseY = L.groundY + L.bw * 0.26;
    const rimY = drawInviteCenser(ctx, L.cx, baseY, censerW);

    // "tap the burner" hint: a ring that keeps spreading from the rim while sticks are still missing
    if (!summoned && lit < 3) {
      const k = (time * 0.9) % 1;
      ctx.strokeStyle = 'rgba(231,184,90,' + (0.8 * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(L.cx, rimY, censerW * (0.55 + k * 0.55), censerW * (0.18 + k * 0.2), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // sticks
    const stickLen = L.bw * 0.62;
    sticks.forEach(function (s, i) {
      const k = i - 1;
      const x0 = L.cx + k * censerW * 0.2;
      const x1 = x0 + k * 5;
      const y0 = rimY + 2;
      const y1 = y0 - stickLen * (1 - k * 0.08);
      drawInviteStick(ctx, x0, y0, x1, y1);

      if (s.lit) {
        const grow = clamp(s.t / 0.3, 0, 1);
        const flick = 0.85 + Math.sin(time * 17 + i * 2.1) * 0.15;
        const glow = ctx.createRadialGradient(x1, y1, 0, x1, y1, 26 * grow);
        glow.addColorStop(0, 'rgba(255,190,90,0.85)');
        glow.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x1, y1, 26 * grow, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd27a';
        ctx.beginPath();
        ctx.arc(x1, y1, 4.5 * flick, 0, Math.PI * 2);
        ctx.fill();

        // smoke
        ctx.fillStyle = '#d8cfc6';
        for (const p of smoke) {
          ctx.globalAlpha = 0.2 * (1 - p.life / p.max);
          ctx.beginPath();
          ctx.arc(x1 + p.x, y1 - 6 + p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    });
  }

  return {
    enter: enter,
    exit: exit,
    update: update,
    draw: draw,
    pointerDown: pointerDown
  };
}
