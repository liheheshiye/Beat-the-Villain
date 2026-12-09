/**
 * Invite scene: tap three times to light three incense sticks, then the deity's seal appears.
 * Taps anywhere on the stage count, so it stays easy on small screens.
 * Guanyin prefers a lightweight CC0 3D scan; falls back to the 2D draw if WebGL/model fails.
 */
import { sfx } from '../audio.js';
import { rand, clamp, easeOutBack, buzz } from '../util.js';
import { drawAltar, drawDeity, SERIF } from '../gfx/draw.js';
import { createDeity3d } from './deity3d.js';

export function createInviteScene(app) {
  let active = false;
  let time = 0;
  let lit = 0;
  let summonAt = -1;
  let summonT = 0;
  let summoned = false;
  let smoke = [];
  const sticks = [0, 1, 2].map(function () { return { lit: false, t: 0 }; });
  const deity3d = createDeity3d();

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
    deity3d.setLit(0);
    deity3d.setSummoned(false);
    deity3d.setVisible(true);
  }

  function exit() {
    active = false;
    deity3d.setVisible(false);
  }

  function summon() {
    summoned = true;
    summonT = 0;
    sfx.gong();
    buzz([30, 40, 30]);
    app.ui.setGuide('invite.guide3');
    app.ui.show('btn-invite-start', true);
    deity3d.setSummoned(true);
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
    deity3d.setLit(lit / 3);
    deity3d.update(dt);
  }

  function drawBurner(ctx, cx, baseY, bw) {
    const bh = bw * 0.46;
    const rimY = baseY - bh;
    const ry = bw * 0.13;

    // legs
    ctx.fillStyle = '#5c3a1c';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * bw * 0.27, baseY + 2, bw * 0.07, bw * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // bowl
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

    // band
    ctx.strokeStyle = 'rgba(74,44,18,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.44, rimY + bh * 0.42);
    ctx.quadraticCurveTo(cx, rimY + bh * 0.62, cx + bw * 0.44, rimY + bh * 0.42);
    ctx.stroke();

    // rim + ash
    ctx.fillStyle = '#c9954a';
    ctx.beginPath();
    ctx.ellipse(cx, rimY, bw / 2, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a2c12';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#8d857c';
    ctx.beginPath();
    ctx.ellipse(cx, rimY + 1, bw * 0.42, ry * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    return rimY;
  }

  function drawHalo(ctx, L) {
    const use3d = deity3d.available();
    const appear = summoned ? easeOutBack(clamp(summonT / 0.45, 0, 1)) : 0;
    const pulse = summoned ? 1 + Math.sin(time * 2.2) * 0.03 : 1;
    const r = L.haloR;

    if (!summoned) {
      if (!use3d) drawDeity(ctx, L.cx, L.haloY, r, lit / 3 * 0.35);
      return;
    }

    ctx.save();
    ctx.translate(L.cx, L.haloY);
    ctx.scale(appear * pulse, appear * pulse);

    // rays once the deity has arrived (2D ornament around the 3D statue)
    ctx.save();
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = 'rgba(231,184,90,0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(0, -r * 1.46);
      ctx.stroke();
    }
    ctx.restore();

    if (!use3d) drawDeity(ctx, 0, 0, r, 1);

    ctx.restore();
  }

  function draw(ctx, w, h) {
    const L = layout(w, h);
    deity3d.place(L.cx, L.haloY, Math.min(w * 0.78, h * 0.46, 380));
    drawAltar(ctx, w, h, L.groundY);

    const baseY = L.groundY + L.bw * 0.26;
    const rimY = drawBurner(ctx, L.cx, baseY, L.bw);

    // "tap the burner" hint: a ring that keeps spreading from the rim while sticks are still missing
    if (!summoned && lit < 3) {
      const k = (time * 0.9) % 1;
      ctx.strokeStyle = 'rgba(231,184,90,' + (0.8 * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(L.cx, rimY, L.bw * (0.55 + k * 0.55), L.bw * (0.18 + k * 0.2), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // sticks
    const stickLen = L.bw * 0.62;
    sticks.forEach(function (s, i) {
      const k = i - 1;
      const x0 = L.cx + k * L.bw * 0.16;
      const x1 = x0 + k * 5;
      const y0 = rimY - 2;
      const y1 = y0 - stickLen * (1 - k * 0.08);
      ctx.strokeStyle = '#6b2f22';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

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
      } else {
        ctx.fillStyle = '#3a2318';
        ctx.beginPath();
        ctx.arc(x1, y1, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    drawHalo(ctx, L);
  }

  return { enter: enter, exit: exit, update: update, draw: draw, pointerDown: pointerDown };
}
