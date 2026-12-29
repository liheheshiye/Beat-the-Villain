/**
 * Divination scene: cast two crescent blocks (jiaobei).
 *   one flat + one round face up = sacred answer  -> the ritual ends on the result screen
 *   both flat                      = laughing answer -> cast again
 *   both round                     = negative answer -> cast again
 * The ritual only ends on a sacred answer, so the odds of one are raised with each failed cast
 * (45% for casts 1-2, 65% for casts 3-4, guaranteed from cast 5).
 */
import { store } from '../store.js';
import { sfx } from '../audio.js';
import { rand, clamp, lerp, easeOutQuad, buzz } from '../util.js';
import { drawAltar, drawBlock } from '../gfx/draw.js?v=68';

const FLY = 1.7;       // seconds of the scripted throw
const CLACK_AT = [0.6, 0.8, 0.93];   // moments the blocks hit the table

export function createBlocksScene(app) {
  let active = false;
  let time = 0;
  let state = 'ready';   // ready | flying | settled | finished
  let outcome = null;    // sacred | laugh | anger
  let attempts = 0;
  let flyT = 0;
  let clacks = 0;
  let resultTimer = 0;
  let blocks = [];
  let flecks = [];

  function layout(w, h) {
    return {
      cx: w / 2,
      groundY: clamp(h * 0.66, 240, h - 190),
      handY: h - 190,                       // the blocks start in the player's hand, below the table
      L: Math.min(w * 0.36, 150),
      arcH: Math.min(h * 0.4, 320)
    };
  }

  function place(w, h) {
    const L = layout(w, h);
    blocks = [-1, 1].map(function (side) {
      return {
        side: side,
        x: L.cx + side * w * 0.09, y: L.handY, gy: L.handY, air: 0,
        rot: side * 0.35, flip: 0,
        sx: 0, sy: 0, ex: 0, ey: 0, r0: 0, r1: 0, f0: 0, f1: 0,
        segs: null,
        face: 'yang'
      };
    });
  }

  function enter() {
    active = true;
    time = 0;
    state = 'ready';
    outcome = null;
    attempts = 0;
    flecks = [];
    store.throws = 0;
    place(app.view.w, app.view.h);
    app.ui.show('btn-throw', true);
    app.ui.setGuide('blocks.guide');
  }

  function exit() { active = false; }

  function throwBlocks() {
    if (!active || state === 'flying' || state === 'finished') return;
    if (state === 'settled' && outcome === 'sacred') return;

    const w = app.view.w;
    const L = layout(w, app.view.h);
    attempts++;
    store.throws = attempts;

    const p = attempts <= 2 ? 0.45 : attempts <= 4 ? 0.65 : 1;
    const r = Math.random();
    outcome = r < p ? 'sacred' : (r < p + (1 - p) / 2 ? 'laugh' : 'anger');
    const faces = outcome === 'sacred'
      ? (Math.random() < 0.5 ? ['yang', 'yin'] : ['yin', 'yang'])
      : outcome === 'laugh' ? ['yang', 'yang'] : ['yin', 'yin'];

    blocks.forEach(function (b, i) {
      b.face = faces[i];
      b.sx = b.x;
      b.sy = b.y;
      b.r0 = b.rot;
      b.f0 = b.flip;
      b.ex = L.cx + b.side * rand(L.L * 0.62, Math.min(w * 0.3, L.L * 1.35));
      b.ey = L.groundY + rand(14, 40);
      b.r1 = rand(-0.5, 0.5);
      const turns = 2 + Math.floor(Math.random() * 2);
      b.f1 = Math.round(b.f0 / (Math.PI * 2)) * Math.PI * 2 + turns * Math.PI * 2 + (b.face === 'yin' ? Math.PI : 0);

      // Pick up from wherever they lie, throw in an arc onto the table, then two small bounces.
      const hx = L.cx + b.side * w * 0.09;
      const l1x = lerp(hx, b.ex, 0.7);
      const l1y = lerp(L.handY, b.ey, 0.7);
      const l2x = lerp(hx, b.ex, 0.88);
      const l2y = lerp(L.handY, b.ey, 0.88);
      b.segs = [
        { t0: 0, t1: 0.14, ax: b.sx, ay: b.sy, bx: hx, by: L.handY, h: 0 },
        { t0: 0.14, t1: CLACK_AT[0], ax: hx, ay: L.handY, bx: l1x, by: l1y, h: L.arcH },
        { t0: CLACK_AT[0], t1: CLACK_AT[1], ax: l1x, ay: l1y, bx: l2x, by: l2y, h: L.arcH * 0.34 },
        { t0: CLACK_AT[1], t1: CLACK_AT[2], ax: l2x, ay: l2y, bx: b.ex, by: b.ey, h: L.arcH * 0.13 }
      ];
    });

    state = 'flying';
    flyT = 0;
    clacks = 0;
    app.ui.show('btn-throw', false);
    app.ui.setGuide('blocks.flying');
    sfx.whoosh();
  }

  function settle() {
    state = 'settled';
    blocks.forEach(function (b) {
      b.x = b.ex;
      b.y = b.ey;
      b.gy = b.ey;
      b.air = 0;
      b.rot = b.r1;
      b.flip = b.f1;
    });
    if (outcome === 'sacred') {
      sfx.success();
      buzz([20, 40, 20]);
      app.ui.setGuide('blocks.sacred');
      resultTimer = 1.5;
      spawnFlecks();
    } else {
      sfx.deny();
      app.ui.setGuide(outcome === 'laugh' ? 'blocks.laugh' : 'blocks.anger');
      app.ui.show('btn-throw', true);
    }
  }

  function spawnFlecks() {
    const w = app.view.w;
    const L = layout(w, app.view.h);
    for (let i = 0; i < 46; i++) {
      flecks.push({
        x: w * rand(0.15, 0.85), y: L.groundY + rand(-10, 40),
        vx: rand(-50, 50), vy: -rand(160, 480),
        life: 0, max: rand(1.2, 2.4), size: rand(3, 7),
        rot: rand(0, 6.28), vr: rand(-8, 8)
      });
    }
  }

  function update(dt) {
    if (!active) return;
    time += dt;

    if (state === 'flying') {
      flyT += dt;
      const p = Math.min(1, flyT / FLY);
      blocks.forEach(function (b) {
        let seg = b.segs[b.segs.length - 1];
        for (const c of b.segs) {
          if (p <= c.t1) { seg = c; break; }
        }
        const k = clamp((p - seg.t0) / (seg.t1 - seg.t0), 0, 1);
        b.x = lerp(seg.ax, seg.bx, k);
        b.gy = lerp(seg.ay, seg.by, k);
        b.y = b.gy;
        b.air = seg.h * 4 * k * (1 - k);       // parabolic arc, not a vertical hop
        b.rot = lerp(b.r0, b.r1, p);
        b.flip = lerp(b.f0, b.f1, p);
      });
      while (clacks < CLACK_AT.length && p >= CLACK_AT[clacks]) {
        sfx.clack([0.9, 0.6, 0.5][clacks]);
        buzz(12);
        clacks++;
      }
      if (p >= 1) settle();
    } else if (state === 'settled' && outcome === 'sacred') {
      resultTimer -= dt;
      if (resultTimer <= 0) {
        state = 'finished';
        app.go('result', { keepScene: true });
      }
    }

    for (const f of flecks) {
      f.life += dt;
      f.vy += 420 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.vr * dt;
    }
    if (flecks.length && flecks[0].life > flecks[0].max) {
      flecks = flecks.filter(function (f) { return f.life < f.max; });
    }
  }

  function draw(ctx, w, h) {
    const L = layout(w, h);
    // On the result screen the action buttons sit lower, so raise the table a little.
    const lift = state === 'finished' ? -Math.min(72, h * 0.085) : 0;
    ctx.save();
    ctx.translate(0, lift);
    drawAltar(ctx, w, h + 120, L.groundY, false);

    const blessed = outcome === 'sacred' && (state === 'settled' || state === 'finished');
    if (blessed) {
      const g = ctx.createRadialGradient(L.cx, L.groundY + 26, 10, L.cx, L.groundY + 26, w * 0.6);
      g.addColorStop(0, 'rgba(231,184,90,' + (0.34 + Math.sin(time * 3) * 0.06).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(231,184,90,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // "tap to cast" chevrons, above the hand
    if (state === 'ready' || (state === 'settled' && outcome !== 'sacred')) {
      const y = L.handY - 70 - Math.abs(Math.sin(time * 3)) * 10;
      ctx.strokeStyle = 'rgba(231,184,90,0.8)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 2; i++) {
        ctx.globalAlpha = 1 - i * 0.45;
        ctx.beginPath();
        ctx.moveTo(L.cx - 16, y + i * 14 + 10);
        ctx.lineTo(L.cx, y + i * 14);
        ctx.lineTo(L.cx + 16, y + i * 14 + 10);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const order = blocks.slice().sort(function (a, b) { return a.gy - b.gy; });
    for (const b of order) drawBlock(ctx, b.x, b.y, L.L, b.rot, b.flip, b.air);

    ctx.fillStyle = '#ffd978';
    for (const f of flecks) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - f.life / f.max, 0, 1);
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillRect(-f.size / 2, -f.size * 0.3, f.size, f.size * 0.6);
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    enter: enter, exit: exit, update: update, draw: draw,
    pointerDown: throwBlocks,
    throwBlocks: throwBlocks
  };
}
