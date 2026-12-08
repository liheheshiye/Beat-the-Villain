/** Ambient backdrop drawn under every scene: night gradient, lantern glow, drifting embers. */
import { rand } from '../util.js';

function spawnEmber(initial) {
  return {
    x: Math.random(),
    y: initial ? Math.random() : 1.08,
    r: 1 + Math.random() * 2.2,
    vy: 0.02 + Math.random() * 0.05,
    vx: rand(-0.01, 0.01),
    a: 0.15 + Math.random() * 0.45,
    ph: Math.random() * Math.PI * 2
  };
}

export function createBackground() {
  const embers = [];
  for (let i = 0; i < 26; i++) embers.push(spawnEmber(true));
  let t = 0;

  function lantern(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,170,90,0.34)');
    g.addColorStop(0.4, 'rgba(214,56,47,0.16)');
    g.addColorStop(1, 'rgba(214,56,47,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  return {
    update(dt) {
      t += dt;
      for (const e of embers) {
        e.y -= e.vy * dt;
        e.x += (e.vx + Math.sin(t * 0.6 + e.ph) * 0.008) * dt;
        if (e.y < -0.05) Object.assign(e, spawnEmber(false));
      }
    },

    draw(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1c1020');
      g.addColorStop(0.55, '#22111c');
      g.addColorStop(1, '#120a12');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      lantern(ctx, w * 0.1 + Math.sin(t * 0.7) * 4, h * 0.08, 170);
      lantern(ctx, w * 0.9 + Math.sin(t * 0.6 + 1) * 4, h * 0.08, 170);

      const floor = ctx.createRadialGradient(w / 2, h * 1.02, 10, w / 2, h * 1.02, h * 0.6);
      floor.addColorStop(0, 'rgba(214,56,47,0.28)');
      floor.addColorStop(1, 'rgba(214,56,47,0)');
      ctx.fillStyle = floor;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#f2c46a';
      for (const e of embers) {
        ctx.globalAlpha = e.a * (0.6 + 0.4 * Math.sin(t * 2 + e.ph));
        ctx.beginPath();
        ctx.arc(e.x * w, e.y * h, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.8);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
    }
  };
}
