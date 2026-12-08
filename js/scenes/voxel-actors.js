/**
 * Moving voxel actors: the player's figure, pedestrians, a tram, cars on the flyover and incense smoke.
 * All of them are plain boxes; figures are a handful of meshes each so limbs can swing.
 */
import * as THREE from '../vendor/three.module.min.js';
import { STREET } from './voxel-world.js';

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const materials = {};

function mat(hex) {
  if (!materials[hex]) materials[hex] = new THREE.MeshLambertMaterial({ color: hex });
  return materials[hex];
}

function box(parent, hex, w, h, d, x, y, z) {
  const m = new THREE.Mesh(UNIT, mat(hex));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** A limb that swings around its top end. */
function limb(parent, hex, w, len, d, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  box(pivot, hex, w, len, d, 0, -len / 2, 0);
  parent.add(pivot);
  return pivot;
}

/** Blocky person facing +Z. scale lets the same figure be reused at different sizes. */
export function makeFigure(opts) {
  const o = opts || {};
  const group = new THREE.Group();
  const skin = o.skin || 0xe8b88f;
  const shirt = o.shirt || 0x1f8f86;
  const trousers = o.trousers || 0x2a2630;
  const hair = o.hair || 0x1c1418;
  box(group, shirt, 0.86, 0.9, 0.46, 0, 1.4, 0);
  box(group, skin, 0.62, 0.62, 0.62, 0, 2.16, 0);
  box(group, hair, 0.66, 0.18, 0.66, 0, 2.52, 0);
  // face: two eyes and a mouth on the front of the head (+Z)
  box(group, 0x1c1418, 0.11, 0.11, 0.05, 0.16, 2.2, 0.31);
  box(group, 0x1c1418, 0.11, 0.11, 0.05, -0.16, 2.2, 0.31);
  box(group, 0x8a3b34, 0.24, 0.07, 0.05, 0, 2.02, 0.31);
  const legL = limb(group, trousers, 0.34, 0.95, 0.34, 0.2, 0.95, 0);
  const legR = limb(group, trousers, 0.34, 0.95, 0.34, -0.2, 0.95, 0);
  const armL = limb(group, shirt, 0.26, 0.85, 0.26, 0.56, 1.8, 0);
  const armR = limb(group, shirt, 0.26, 0.85, 0.26, -0.56, 1.8, 0);
  if (o.scale) group.scale.setScalar(o.scale);
  return {
    group: group,
    /** phase in radians, k = 0 (standing) .. 1 (full stride) */
    pose: function (phase, k) {
      const s = Math.sin(phase);
      legL.rotation.x = s * 0.75 * k;
      legR.rotation.x = -s * 0.75 * k;
      armL.rotation.x = -s * 0.6 * k;
      armR.rotation.x = s * 0.6 * k;
    },
    /** seated: legs forward, body lowered onto the stool */
    sit: function (k) {
      legL.rotation.x = -1.45 * k;
      legR.rotation.x = -1.45 * k;
      armL.rotation.x = -0.5 * k;
      armR.rotation.x = -0.5 * k;
    }
  };
}

export function createActors() {
  const group = new THREE.Group();
  let seed = 987654321;
  const rnd = function () {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  /* ---------- the player ---------- */
  const avatar = makeFigure({ shirt: 0x1f8f86, trousers: 0x24222c, hair: 0x1c1418 });
  group.add(avatar.group);

  /* ---------- pedestrians ---------- */
  const shirts = [0xc0392b, 0xd9d2c4, 0x3a4a6a, 0xd9a441, 0x4a5a48, 0x7a4a6a, 0x2f6fa8];
  const hairs = [0x1c1418, 0x2c1f1a, 0x5a5a62, 0xb9b4ad];
  const walkers = [];
  for (let i = 0; i < 10; i++) {
    const fig = makeFigure({
      shirt: shirts[i % shirts.length],
      hair: hairs[i % hairs.length],
      scale: 0.92 + rnd() * 0.12
    });
    const dir = i % 2 ? 1 : -1;
    const w = {
      fig: fig,
      x: -24 + rnd() * 90,
      z: -4.1 - rnd() * 1.6,          // far pavement only: nobody walks through the camera
      dir: dir,
      speed: 1.1 + rnd() * 1.1,
      phase: rnd() * 6.28
    };
    fig.group.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    walkers.push(w);
    group.add(fig.group);
  }
  // the stall keepers stand behind their counters, facing the street
  [[8, 0x8a4a6a, 0x2c1f1a], [16, 0x3a4a6a, 0x5a5a62], [24, 0x4a5a48, 0x1c1418], [STREET.stallX, 0x8a2a2a, 0xb9b4ad]].forEach(function (p) {
    const fig = makeFigure({ shirt: p[1], hair: p[2], scale: 0.98 });
    fig.group.position.set(p[0] + 0.9, 0, 6.02);
    fig.group.rotation.y = Math.PI;
    group.add(fig.group);
  });

  // a few people standing at the stalls
  [[STREET.stallX - 3.1, 4.3, 0.5, 0xd9d2c4], [STREET.stallX + 3.2, 4.2, -0.5, 0x3a4a6a], [10.4, 4.2, 0.2, 0x7a4a6a], [18.2, 4.3, -0.3, 0x4a5a48]].forEach(function (p) {
    const fig = makeFigure({ shirt: p[3], scale: 0.95 });
    fig.group.position.set(p[0], 0, p[1]);
    fig.group.rotation.y = p[2];
    group.add(fig.group);
  });

  /* ---------- tram on the road ---------- */
  const tram = new THREE.Group();
  box(tram, 0x1f6b4a, 9, 2.0, 2.4, 0, 1.4, 0);
  box(tram, 0xf1e3c6, 9.04, 0.25, 2.44, 0, 2.5, 0);
  box(tram, 0x1f6b4a, 9, 1.9, 2.4, 0, 3.6, 0);
  box(tram, 0x2a2630, 9.1, 0.2, 2.5, 0, 4.65, 0);
  [1.85, 3.75].forEach(function (y) {
    box(tram, new THREE.Color(0xffe7b4).getHex(), 8.4, 0.7, 2.46, 0, y, 0);
  });
  [-3.2, 3.2].forEach(function (x) {
    box(tram, 0x1b1218, 1.1, 0.7, 2.5, x, 0.35, 0);
  });
  box(tram, 0xffe7b4, 0.08, 0.5, 1.4, 4.52, 2.6, 0);
  tram.position.set(-30, 0, -1.4);
  group.add(tram);
  let tramX = -30;

  /* ---------- cars up on the flyover ---------- */
  const carColors = [0xd6382f, 0xf1e3c6, 0x3a4a6a, 0xd9a441];
  const cars = [];
  for (let i = 0; i < 4; i++) {
    const car = new THREE.Group();
    box(car, carColors[i], 3.2, 0.8, 1.6, 0, 0.6, 0);
    box(car, 0x2a2630, 1.8, 0.6, 1.5, -0.2, 1.3, 0);
    const dir = i % 2 ? 1 : -1;
    car.position.set(-20 + i * 26, 10.2, dir > 0 ? 6.4 : 4.6);
    cars.push({ group: car, x: car.position.x, dir: dir, speed: 7 + i * 0.8 });
    group.add(car);
  }

  /* ---------- incense smoke: one instanced mesh of shrinking cubes ---------- */
  const SMOKE = 40;
  const smoke = new THREE.InstancedMesh(UNIT, new THREE.MeshBasicMaterial({ color: 0xd8cfc6, transparent: true, opacity: 0.38, depthWrite: false }), SMOKE);
  smoke.frustumCulled = false;
  group.add(smoke);
  const puffs = [];
  const emitters = [8, 16, 24, STREET.stallX].map(function (x) { return { x: x - 0.55, y: 1.95, z: 5.3, acc: 0 }; });
  const m4 = new THREE.Matrix4();
  let puffIndex = 0;

  return {
    group: group,
    avatar: avatar,

    /** Place the player's figure. dirX/dirZ is the facing direction. */
    setAvatar: function (x, z, dirX, dirZ, phase, walking, sitK) {
      avatar.group.position.set(x, -0.42 * (sitK || 0), z);
      avatar.group.rotation.y = Math.atan2(dirX, dirZ);
      if (sitK) avatar.sit(sitK);
      else avatar.pose(phase, walking ? 1 : 0);
    },

    update: function (dt, time) {
      for (const w of walkers) {
        w.x += w.dir * w.speed * dt;
        if (w.x > 70) w.x = -26;
        if (w.x < -26) w.x = 70;
        w.phase += dt * (4 + w.speed * 2.2);
        w.fig.group.position.set(w.x, 0, w.z);
        w.fig.pose(w.phase, 1);
      }

      tramX += 5.2 * dt;
      if (tramX > 82) tramX = -34;
      tram.position.x = tramX;

      for (const c of cars) {
        c.x += c.dir * c.speed * dt;
        if (c.x > 84) c.x = -34;
        if (c.x < -34) c.x = 84;
        c.group.position.x = c.x;
      }

      for (const e of emitters) {
        e.acc += dt * 3.2;
        while (e.acc >= 1) {
          e.acc -= 1;
          const p = puffs[puffIndex] || (puffs[puffIndex] = {});
          p.x = e.x + (rnd() - 0.5) * 0.2;
          p.y = e.y;
          p.z = e.z + (rnd() - 0.5) * 0.2;
          p.vx = (rnd() - 0.5) * 0.25;
          p.vy = 0.55 + rnd() * 0.35;
          p.life = 0;
          p.max = 1.5 + rnd() * 0.9;
          puffIndex = (puffIndex + 1) % SMOKE;
        }
      }
      for (let i = 0; i < SMOKE; i++) {
        const p = puffs[i];
        if (!p) { m4.makeScale(0, 0, 0); smoke.setMatrixAt(i, m4); continue; }
        p.life += dt;
        p.x += (p.vx + Math.sin(p.life * 2.2 + i) * 0.18) * dt;
        p.y += p.vy * dt;
        const k = p.life / p.max;
        const s = k >= 1 ? 0 : (0.1 + k * 0.34) * (1 - k * 0.35);
        m4.makeScale(s, s, s);
        m4.setPosition(p.x, p.y, p.z);
        smoke.setMatrixAt(i, m4);
      }
      smoke.instanceMatrix.needsUpdate = true;
    },

    reset: function () {
      tramX = -30;
      for (const p of puffs) p.life = p.max;
    }
  };
}
