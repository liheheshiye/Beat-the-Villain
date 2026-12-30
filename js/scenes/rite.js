/**
 * Post-slap ritual: tiger → beans → noble → burn, then onward to the blocks.
 * Canvas-drawn folk props with short interactive animations per phase.
 */
import { t } from '../i18n.js';
import { sfx } from '../audio.js';
import { clamp, rand, buzz, easeOutCubic, easeOutBack, lerp } from '../util.js';
import {
  SERIF,
  riteTigerLayout,
  riteJossLayout,
  drawRitePaperTiger,
  drawRiteFatPork,
  drawRiteScatterBowl,
  drawRiteGrain,
  drawRiteNoblePaper,
  drawRiteJossBurn,
  drawRiteBurnPlume,
  drawFlameSticker,
  drawSmokeSticker,
  drawRiteSpark,
  drawRiteScrap
} from '../gfx/draw.js?v=72';

const PHASES = ['tiger', 'beans', 'noble', 'burn'];
const BEANS_NEEDED = 7;

export function createRiteScene(app) {
  let active = false;
  let time = 0;
  let phase = 0;
  let progress = 0;
  let done = false;
  let particles = [];
  let grains = [];
  let drag = null;
  let pork = { x: 0, y: 0, homeX: 0, homeY: 0, ready: false, lift: 0, snap: null, scale: 1, eaten: 0 };
  let sealed = false;
  let sealAnim = 0;
  let attract = 0;
  let bowlShake = 0;
  let stamps = 0;
  let chopAnim = -1;
  let beanTaps = 0;
  let flames = [];
  let embers = [];
  let smoke = [];
  let scraps = [];
  let advanceAt = -1;
  let feed = [];
  let chomp = -1;

  function phaseKey() {
    return PHASES[phase] || 'burn';
  }

  function setGuide() {
    app.ui.setGuide('rite.' + phaseKey() + 'Guide');
  }

  function layout(w, h) {
    const cx = w / 2;
    const cy = Math.min(h * 0.52, h - 180);
    const u = clamp(Math.min(w, h) / 420, 0.82, 1.35);
    return { cx: cx, cy: cy, u: u, w: w, h: h };
  }

  function tiger(L) {
    return riteTigerLayout(L.cx, L.cy, L.u);
  }

  function resetPork(L) {
    const T = tiger(L);
    pork.homeX = T.porkHomeX;
    pork.homeY = T.porkHomeY;
    pork.x = T.porkHomeX;
    pork.y = T.porkHomeY;
    pork.ready = true;
  }

  function nextPhase() {
    advanceAt = -1;
    if (phase >= PHASES.length - 1) {
      done = true;
      app.ui.setGuide('rite.done');
      app.ui.show('btn-rite-next', true);
      sfx.success();
      buzz([20, 30, 20]);
      return;
    }
    phase += 1;
    progress = 0;
    sealed = false;
    sealAnim = 0;
    stamps = 0;
    chopAnim = -1;
    beanTaps = 0;
    drag = null;
    particles = [];
    grains = [];
    flames = [];
    embers = [];
    smoke = [];
    scraps = [];
    feed = [];
    chomp = -1;
    pork.ready = false;
    pork.snap = null;
    pork.lift = 0;
    pork.scale = 1;
    pork.eaten = 0;
    attract = 0;
    bowlShake = 0;
    sfx.bell();
    setGuide();
    app.ui.show('btn-rite-next', false);
  }

  function enter() {
    active = true;
    time = 0;
    phase = 0;
    progress = 0;
    done = false;
    particles = [];
    grains = [];
    flames = [];
    embers = [];
    smoke = [];
    scraps = [];
    feed = [];
    chomp = -1;
    drag = null;
    sealed = false;
    sealAnim = 0;
    stamps = 0;
    chopAnim = -1;
    beanTaps = 0;
    advanceAt = -1;
    attract = 0;
    bowlShake = 0;
    pork.ready = false;
    pork.snap = null;
    pork.lift = 0;
    pork.scale = 1;
    pork.eaten = 0;
    app.ui.show('btn-rite-next', false);
    setGuide();
  }

  function exit() {
    active = false;
    drag = null;
  }

  function spawnGrains(x, y, n, L) {
    // Scatter outward — 大事化小：撒到四方，不是倒回碗里。
    const floorY = L.cy + 88 * L.u;
    for (let i = 0; i < n; i++) {
      const kind = Math.random() < 0.55 ? 'sesame' : 'mung';
      const ang = rand(-Math.PI * 0.85, Math.PI * 0.85) + (Math.random() < 0.5 ? 0 : Math.PI);
      const speed = rand(180, 420);
      grains.push({
        kind: kind,
        x: x + rand(-8, 8),
        y: y + rand(-6, 6),
        vx: Math.cos(ang) * speed + rand(-40, 40),
        vy: -rand(220, 480),
        rot: rand(0, Math.PI * 2),
        vr: rand(-16, 16),
        settled: false,
        floorY: floorY + rand(-6, 18) * L.u,
        bounce: 0.32 + Math.random() * 0.22
      });
    }
    bowlShake = 1;
  }

  function spawnOil(T) {
    for (let i = 0; i < 14; i++) {
      particles.push({
        kind: 'oil',
        x: T.mouthX + rand(-22, 22),
        y: T.mouthY + rand(-6, 10),
        vx: rand(-80, 80),
        vy: rand(-70, 60),
        life: 0,
        max: rand(0.4, 0.8),
        r: rand(2, 5),
        rot: rand(0, Math.PI * 2)
      });
    }
    for (let i = 0; i < 10; i++) {
      particles.push({
        kind: 'shine',
        x: T.mouthX + rand(-30, 30),
        y: T.mouthY + rand(-16, 16),
        vx: rand(-20, 20),
        vy: rand(-80, -20),
        life: 0,
        max: rand(0.35, 0.75),
        r: rand(2, 5)
      });
    }
  }

  function spawnBurnFx(x, y, strength, u) {
    u = u || 1;
    if (flames.length > 9) return;
    const n = 1 + Math.floor(strength * 2);
    for (let i = 0; i < n; i++) {
      const pick = Math.random();
      flames.push({
        kind: pick < 0.5 ? 0 : (pick < 0.8 ? 2 : 1),
        x: x + rand(-18, 18),
        y: y + rand(-2, 6),
        life: 0,
        max: rand(0.4, 0.8),
        w: rand(38, 58) * (0.75 + strength * 0.4) * u,
        rot: rand(-0.14, 0.14),
        vr: rand(-0.5, 0.5),
        phase: rand(0, Math.PI * 2),
        spin: rand(7, 12),
        vx: rand(-10, 10),
        vy: rand(-26, -8),
        u: u
      });
    }
    for (let i = 0; i < 4; i++) {
      embers.push({
        x: x + rand(-20, 20),
        y: y + rand(-4, 6),
        life: 0,
        max: rand(0.6, 1.2),
        size: rand(1.4, 2.6) * u,
        vx: rand(-55, 55),
        vy: rand(-150, -60)
      });
    }
    const smk = smoke.length > 8 ? 0 : 1 + Math.floor(strength * 2);
    for (let i = 0; i < smk; i++) {
      smoke.push({
        kind: Math.random() < 0.7 ? 0 : 1,
        x: x + rand(-16, 16),
        y: y - rand(24, 44),
        life: 0,
        max: rand(1.2, 2.1),
        size: rand(20, 32) * (0.8 + strength * 0.35) * u,
        rot: rand(-0.3, 0.3),
        vr: rand(-0.25, 0.25),
        vx: rand(-14, 14),
        vy: rand(-70, -36),
        u: u
      });
    }
  }

  function tossScrap(L) {
    const J = riteJossLayout(L.cx, L.cy - 6 * L.u, L.u);
    const fx = J.handX + rand(-12, 12) * L.u;
    const fy = J.handY + rand(-10, 8) * L.u;
    scraps.push({
      kind: Math.random() < 0.55 ? 'joss' : 'yuanbao',
      fx: fx,
      fy: fy,
      x: fx,
      y: fy,
      rot: rand(0, Math.PI * 2),
      vr: rand(-12, 12),
      life: 0,
      max: 0.78,
      tx: J.flameX + rand(-14, 14),
      ty: J.stackTop + rand(-2, 8)
    });
  }

  function pointerDown(x, y) {
    if (!active || done) return;
    const L = layout(app.view.w, app.view.h);
    const key = phaseKey();

    if (key === 'tiger') {
      if (sealed) return;
      if (!pork.ready) resetPork(L);
      if (pork.snap) return;
      if (Math.hypot(x - pork.x, y - pork.y) < 58 * L.u) {
        drag = { ox: x - pork.x, oy: y - pork.y };
        pork.lift = 1;
        sfx.whoosh();
      }
      return;
    }

    if (key === 'beans') {
      beanTaps += 1;
      // Scoop from the bowl and scatter outward.
      spawnGrains(L.cx + rand(-16, 16), L.cy - 6 * L.u, 26, L);
      progress = Math.min(1, beanTaps / BEANS_NEEDED);
      sfx.tap();
      buzz(10);
      if (beanTaps >= BEANS_NEEDED && advanceAt < 0) advanceAt = time + 0.85;
      return;
    }

    if (key === 'noble') {
      if (stamps >= 3) return;
      stamps += 1;
      progress = stamps / 3;
      chopAnim = 0;
      sfx.bell();
      buzz([12, 28, 18]);
      particles.push({
        kind: 'spark',
        x: L.cx,
        y: L.cy - 18 * L.u + (stamps - 1) * 32 * L.u,
        vx: rand(-50, 50),
        vy: rand(-100, -30),
        life: 0,
        max: 0.55,
        r: 3
      });
      if (stamps >= 3 && advanceAt < 0) advanceAt = time + 0.65;
      return;
    }

    if (key === 'burn') {
      const was = progress;
      progress = Math.min(1, progress + 0.1);
      const J = riteJossLayout(L.cx, L.cy - 6 * L.u, L.u);
      tossScrap(L);
      spawnBurnFx(J.flameX + rand(-18, 18), J.stackTop + rand(-4, 6), 0.45 + progress * 0.7, L.u);
      if (was < 0.35 && progress >= 0.35) sfx.crack();
      else if (progress < 1) sfx.whoosh();
      else sfx.gong();
      buzz(14);
      if (progress >= 1 && advanceAt < 0) advanceAt = time + 1.25;
    }
  }

  function pointerMove(x, y) {
    if (!active || !drag || phaseKey() !== 'tiger' || sealed || pork.snap) return;
    pork.x = x - drag.ox;
    pork.y = y - drag.oy;
    pork.lift = 1;
    const T = tiger(layout(app.view.w, app.view.h));
    const d = Math.hypot(pork.x - T.mouthX, pork.y - T.mouthY);
    // Soft magnet so the pork and mouth feel connected before the snap.
    if (d < T.mouthRx * 2.4) {
      const pull = 1 - d / (T.mouthRx * 2.4);
      pork.x = lerp(pork.x, T.mouthX, pull * 0.18);
      pork.y = lerp(pork.y, T.mouthY + 6 * T.u, pull * 0.18);
    }
  }

  function pointerUp() {
    if (!active || phaseKey() !== 'tiger' || !drag) {
      drag = null;
      if (!sealed && !pork.snap) pork.lift = 0;
      return;
    }
    const L = layout(app.view.w, app.view.h);
    const T = tiger(L);
    const hit =
      Math.hypot(pork.x - T.mouthX, pork.y - T.mouthY) < T.mouthRx + 36 * L.u;
    drag = null;
    if (hit) {
      pork.snap = {
        fx: pork.x, fy: pork.y,
        tx: T.mouthX, ty: T.mouthY + 8 * L.u,
        t: 0, hit: true
      };
      sfx.whoosh();
    } else {
      pork.snap = {
        fx: pork.x, fy: pork.y,
        tx: pork.homeX, ty: pork.homeY,
        t: 0, hit: false
      };
      pork.lift = 0;
      sfx.tap();
    }
  }

  function spawnShine(x, y) {
    // A few golden glints when a scrap is swallowed (no fire, no smoke).
    for (let i = 0; i < 8; i++) {
      particles.push({
        kind: 'shine',
        x: x + rand(-16, 16),
        y: y + rand(-10, 8),
        vx: rand(-60, 60),
        vy: rand(-110, -30),
        life: 0,
        max: rand(0.35, 0.7),
        r: rand(2.5, 5)
      });
    }
  }

  function finishSeal(T) {
    sealed = true;
    sealAnim = 0;
    progress = 1;
    pork.lift = 0;
    pork.snap = null;
    pork.eaten = 0;
    pork.x = T.mouthX;
    pork.y = T.mouthY + 4 * T.u;
    sfx.gong();
    buzz([20, 42, 28]);
    spawnOil(T);
    spawnFeed(T, layout(app.view.w, app.view.h));
    app.ui.setGuide('rite.tigerFeed');
    advanceAt = time + 2.5;
  }

  function spawnFeed(T, L) {
    // 打烂的小人纸送入虎口：以凶制凶。
    for (let i = 0; i < 6; i++) {
      const fx = L.cx + rand(-110, 110) * L.u;
      const fy = L.h - rand(120, 170) * L.u;
      feed.push({
        fx: fx, fy: fy, x: fx, y: fy,
        rot: rand(0, Math.PI * 2), vr: rand(-7, 7),
        life: -i * 0.17, max: 0.8,
        tx: T.mouthX + rand(-8, 8) * L.u,
        ty: T.mouthY + rand(-2, 6) * L.u
      });
    }
  }

  function updateGrains(dt, L) {
    const left = 12;
    const right = L.w - 12;
    for (const g of grains) {
      if (g.settled) continue;
      g.vy += 980 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.rot += g.vr * dt;
      if (g.y >= g.floorY) {
        g.y = g.floorY;
        if (Math.abs(g.vy) > 70) {
          g.vy = -g.vy * g.bounce;
          g.vx *= 0.62;
          g.vr *= 0.75;
        } else {
          g.vy = 0;
          g.vx *= 0.45;
          g.settled = true;
        }
      }
      if (g.x < left || g.x > right) {
        g.vx *= -0.4;
        g.x = clamp(g.x, left, right);
      }
    }
  }

  function update(dt) {
    if (!active) return;
    time += dt;

    const L0 = layout(app.view.w, app.view.h);
    if (phaseKey() === 'tiger' && !pork.ready) resetPork(L0);

    if (sealed && sealAnim < 1) sealAnim = Math.min(1, sealAnim + dt * 1.45);
    if (chomp >= 0) {
      chomp += dt * 3.2;
      if (chomp > 1) chomp = -1;
    }
    if (sealed) pork.eaten = Math.min(1, pork.eaten + dt * 1.7);
    if (chopAnim >= 0) {
      chopAnim += dt * 2.4;
      if (chopAnim > 1) chopAnim = -1;
    }
    if (bowlShake > 0) bowlShake = Math.max(0, bowlShake - dt * 3.2);

    if (phaseKey() === 'tiger' && !sealed && pork.ready && !pork.snap) {
      const T = tiger(L0);
      const d = Math.hypot(pork.x - T.mouthX, pork.y - T.mouthY);
      attract = clamp(1 - d / (T.mouthRx * 2.6), 0, 1);
    } else if (sealed) {
      attract = 0;
    }

    if (pork.snap) {
      pork.snap.t += dt;
      const k = easeOutCubic(clamp(pork.snap.t / 0.28, 0, 1));
      pork.x = lerp(pork.snap.fx, pork.snap.tx, k);
      pork.y = lerp(pork.snap.fy, pork.snap.ty, k);
      if (pork.snap.hit) pork.scale = lerp(1, 0.55, k);
      if (k >= 1) {
        if (pork.snap.hit) finishSeal(tiger(L0));
        else {
          pork.snap = null;
          pork.lift = 0;
          pork.scale = 1;
        }
      }
    }

    updateGrains(dt, L0);

    for (const p of particles) {
      p.life += dt;
      if (p.kind === 'oil') {
        p.vy += 340 * dt;
        p.vx *= 0.98;
      } else if (p.kind === 'shine') {
        p.vy += 120 * dt;
      } else {
        p.vy += 200 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (particles.length) particles = particles.filter(function (p) { return p.life < p.max; });

    for (const f of flames) {
      f.life += dt;
      f.phase += dt * (f.spin || 10);
      f.x += f.vx * dt + Math.sin(f.phase) * 8 * dt;
      f.y += f.vy * dt - 26 * dt;
      f.w += 16 * f.u * dt;
      f.rot += f.vr * dt;
    }
    if (flames.length) flames = flames.filter(function (f) { return f.life < f.max; });

    for (const e of embers) {
      e.life += dt;
      e.vy += 160 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    if (embers.length) embers = embers.filter(function (e) { return e.life < e.max; });

    for (const s of smoke) {
      s.life += dt;
      s.x += s.vx * dt + Math.sin(time * 1.4 + s.life * 3) * 12 * dt;
      s.y += s.vy * dt;
      s.size += 18 * s.u * dt;
      s.rot += s.vr * dt;
    }
    if (smoke.length) smoke = smoke.filter(function (s) { return s.life < s.max; });

    for (const s of scraps) {
      s.life += dt;
      const k = easeOutCubic(clamp(s.life / s.max, 0, 1));
      // Arc: rise then drop into the flame root.
      const midY = Math.min(s.fy, s.ty) - 90 * L0.u;
      const lift = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55;
      s.x = lerp(s.fx, s.tx, k);
      s.y = lerp(s.fy, s.ty, k) - lift * (s.fy - midY) * 0.55;
      s.rot += s.vr * dt;
      if (k > 0.7 && Math.random() < dt * 20) {
        spawnBurnFx(s.x, s.y, 0.55 + progress * 0.4, L0.u);
      }
    }
    if (scraps.length) scraps = scraps.filter(function (s) { return s.life < s.max; });

    if (phaseKey() === 'burn' && progress > 0.04) {
      const L = layout(app.view.w, app.view.h);
      const J = riteJossLayout(L.cx, L.cy - 6 * L.u, L.u);
      if (Math.random() < dt * (2.2 + progress * 4)) {
        spawnBurnFx(
          J.flameX + rand(-20, 20),
          J.stackTop + rand(-4, 6),
          0.35 + progress * 0.8,
          L.u
        );
      }
    }

    const Tf = tiger(L0);
    for (const f of feed) {
      f.life += dt;
      if (f.life < 0) continue;
      const k = easeOutCubic(clamp(f.life / f.max, 0, 1));
      const midY = Math.min(f.fy, f.ty) - 60 * L0.u;
      const lift = k < 0.5 ? k / 0.5 : 1 - (k - 0.5) / 0.5;
      f.x = lerp(f.fx, f.tx, k);
      f.y = lerp(f.fy, f.ty, k) - lift * (f.fy - midY) * 0.5;
      f.rot += f.vr * dt;
      if (k >= 1 && !f.burnt) {
        // Swallowed, not burned: 祭白虎这一步不烧东西，火与烟留给化宝。
        f.burnt = true;
        spawnShine(Tf.mouthX, Tf.mouthY);
        chomp = 0;
        buzz(8);
      }
    }
    if (feed.length) feed = feed.filter(function (f) { return f.life < f.max + 0.05; });

    if (advanceAt >= 0 && time >= advanceAt) nextPhase();
  }

  function drawFlames(ctx) {
    ctx.save();
    // smoke first, so the flames stay readable in front of it
    for (const s of smoke) {
      const t = clamp(s.life / s.max, 0, 1);
      const a = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      drawSmokeSticker(ctx, s.kind, s.x, s.y, s.size * (0.7 + t * 0.5), s.rot, a * 0.6);
    }
    for (const f of flames) {
      const t = clamp(f.life / f.max, 0, 1);
      const grow = t < 0.2 ? 0.55 + (t / 0.2) * 0.45 : 1;
      const a = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      const stretch = 1 + Math.sin(f.phase) * 0.12;
      drawFlameSticker(ctx, f.kind, f.x, f.y, f.w * grow, f.rot, a, stretch);
    }
    for (const e of embers) {
      const a = clamp(1 - e.life / e.max, 0, 1);
      drawRiteSpark(ctx, e.x, e.y, e.size, a);
    }
    ctx.restore();
  }

  function drawParticles(ctx) {
    for (const p of particles) {
      const a = clamp(1 - p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      if (p.kind === 'oil') {
        ctx.fillStyle = '#ffd978';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 1.4, p.r, p.rot || 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shine') {
        ctx.fillStyle = '#fff6d0';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffd978';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r || 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawProgressRing(ctx, L) {
    const r = 42 * L.u;
    const y = L.cy - 118 * L.u;
    ctx.strokeStyle = 'rgba(231,184,90,0.28)';
    ctx.lineWidth = 7 * L.u;
    ctx.beginPath();
    ctx.arc(L.cx, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e7b85a';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(L.cx, y, r, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function draw(ctx, w, h) {
    const L = layout(w, h);
    const key = phaseKey();
    const u = L.u;

    if (key === 'tiger') {
      if (!pork.ready) resetPork(L);
      const T = tiger(L);
      const mouthOpen = sealed ? lerp(1, 0.08, easeOutCubic(sealAnim)) : 1;
      const sealGlow = sealed ? easeOutBack(clamp(sealAnim, 0, 1)) : 0;
      drawRitePaperTiger(ctx, L.cx, L.cy, u, {
        mouthOpen: mouthOpen,
        sealGlow: sealGlow,
        squash: sealed ? Math.max(Math.sin(clamp(sealAnim, 0, 1) * Math.PI), chomp >= 0 ? Math.sin(chomp * Math.PI) * 0.9 : 0) : 0,
        attract: sealed ? 0 : attract
      });
      const eaten = pork.eaten || 0;
      if (!sealed || eaten < 0.98) {
        const lift = pork.lift || (drag ? 0.35 : 0);
        const sc = (pork.scale || 1) * (1 - eaten * 0.85) * (sealed ? lerp(1, 0.4, eaten) : 1);
        drawRiteFatPork(ctx, pork.x, pork.y + eaten * 6 * u, u * sc, lift);
      }
      if (sealed && sealAnim > 0.4) {
        ctx.fillStyle = 'rgba(231,184,90,0.95)';
        ctx.font = '700 ' + Math.round(18 * u) + 'px ' + SERIF;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t('rite.sealed'), L.cx, T.drawY + T.drawH + 8 * u);
      }
      for (const f of feed) {
        if (f.life < 0) continue;
        const k = clamp(f.life / f.max, 0, 1);
        drawRiteScrap(ctx, f.x, f.y, 46 * u * (1 - k * 0.55), f.rot, k > 0.85 ? (1 - k) / 0.15 : 1);
      }
    } else if (key === 'beans') {
      const shakeX = Math.sin(time * 40) * bowlShake * 4 * u;
      drawRiteScatterBowl(ctx, L.cx + shakeX, L.cy + 10 * u, u, 1 - progress);
      for (const g of grains) {
        drawRiteGrain(ctx, g.x + shakeX * (g.settled ? 1 : 0.2), g.y, g.rot, g.kind, u);
      }
      drawProgressRing(ctx, L);
    } else if (key === 'noble') {
      const chopT = chopAnim >= 0 ? chopAnim : -1;
      drawRiteNoblePaper(
        ctx,
        L.cx,
        L.cy,
        u,
        stamps,
        chopT,
        [t('rite.nobleL1'), t('rite.nobleL2'), t('rite.nobleL3')],
        t('rite.nobleTitle')
      );
    } else {
      drawRiteJossBurn(ctx, L.cx, L.cy - 6 * u, u, progress, time, t('rite.ingot'), scraps);
    }

    drawParticles(ctx);
    drawFlames(ctx);

    if (key === 'burn' && progress > 0.02) {
      const J = riteJossLayout(L.cx, L.cy - 6 * u, u);
      drawRiteBurnPlume(ctx, L.cx, J.stackTop - 12 * u, u, progress, time);
    }

    if (done) {
      ctx.fillStyle = 'rgba(255,217,120,0.95)';
      ctx.font = '900 ' + Math.round(Math.min(w * 0.08, 36)) + 'px ' + SERIF;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 12;
      ctx.fillText(t('rite.doneBanner'), L.cx, Math.max(120, L.cy - 270 * u));
      ctx.shadowBlur = 0;
    }
  }

  return {
    enter: enter,
    exit: exit,
    update: update,
    draw: draw,
    anchors: function () {
      const L = layout(app.view.w, app.view.h);
      const T = tiger(L);
      const J = riteJossLayout(L.cx, L.cy - 6 * L.u, L.u);
      return {
        phase: phaseKey(),
        cx: L.cx, cy: L.cy, u: L.u,
        mouthX: T.mouthX, mouthY: T.mouthY,
        porkX: T.porkHomeX, porkY: T.porkHomeY,
        burnerX: J.cx, burnerY: J.rimY
      };
    },
    pointerDown: pointerDown,
    pointerMove: pointerMove,
    pointerUp: pointerUp
  };
}