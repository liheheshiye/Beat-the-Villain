/**
 * Voxel street under the Canal Road flyover (original, built from boxes in code).
 *
 * Everything static is merged into two instanced meshes (lit boxes + glowing boxes), so the whole
 * street costs two draw calls. Signs are small canvas textures drawn with generic shop names.
 */
import * as THREE from '../vendor/three.module.min.js';

/** Shared layout constants (world units are blocks, +X runs along the street, +Z points to the right). */
export const STREET = {
  startX: 2,
  laneZ: 3.6,
  // Walkable: near pavement (stalls), road, and far pavement to the shop fronts (~z -6).
  minX: -20,
  maxX: 62,
  minZ: -5.5,
  maxZ: 6.25,
  stallX: 32,
  stallZ: 5.4,
  stoolZ: 4.15,
  arriveZ: 3.3
};

const SERIF = '"Songti SC","Noto Serif CJK SC","Source Han Serif SC","STSong","SimSun",serif';

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function instanced(list, material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    m.makeScale(b[3], b[4], b[5]);
    m.setPosition(b[0], b[1], b[2]);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHex(b[6]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** A sign board: dark panel, gold frame, serif lettering drawn at runtime. */
function makeSign(text, w, h, bg, fg) {
  const px = 96;
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * px);
  cv.height = Math.round(h * px);
  const g = cv.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = fg;
  g.lineWidth = Math.round(px * 0.07);
  g.strokeRect(g.lineWidth, g.lineWidth, cv.width - g.lineWidth * 2, cv.height - g.lineWidth * 2);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = Math.round(cv.height * 0.58);
  g.font = '900 ' + size + 'px ' + SERIF;
  while (g.measureText(text).width > cv.width * 0.82 && size > 12) {
    size -= 4;
    g.font = '900 ' + size + 'px ' + SERIF;
  }
  g.fillText(text, cv.width / 2, cv.height / 2 + size * 0.04);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

export function buildWorld() {
  const rnd = mulberry(20241208);
  const solid = [];
  const glow = [];
  const signs = [];
  const group = new THREE.Group();
  const S = function (cx, cy, cz, w, h, d, c) { solid.push([cx, cy, cz, w, h, d, c]); };
  const G = function (cx, cy, cz, w, h, d, c) { glow.push([cx, cy, cz, w, h, d, c]); };

  /* ---------- ground ---------- */
  S(25, -0.55, 0, 240, 1, 240, 0x24222c);              // base slab so there is never a void
  S(25, -0.25, -0.5, 120, 0.5, 5, 0x2c2b35);            // road, z -3..2
  S(25, -0.25, -4.5, 120, 0.5, 3, 0x4d4a58);           // far pavement, z -6..-3
  S(25, -0.25, 4.25, 120, 0.5, 4.5, 0x575462);         // near pavement, z 2..6.5
  S(25, 0.08, 2.05, 120, 0.2, 0.3, 0x807d8b);          // kerbs
  S(25, 0.08, -3.05, 120, 0.2, 0.3, 0x807d8b);
  S(25, 0.03, -2.0, 120, 0.06, 0.14, 0x6f6c78);        // tram rails
  S(25, 0.03, -0.8, 120, 0.06, 0.14, 0x6f6c78);
  for (let x = -22; x < 74; x += 4) S(x, 0.03, 0.9, 1.7, 0.05, 0.2, 0xcfc6a0);

  /* ---------- shops along the far side ---------- */
  const shopNames = ['茶餐廳', '藥行', '士多', '鐘錶', '涼茶', '麵家', '雜貨', '找換', '海味', '電器', '冰室', '文具'];
  const shopColors = [0x4b3b52, 0x3f4a5a, 0x5a4038, 0x3d5246, 0x56493a, 0x473c5c];
  const awnings = [[0xd6382f, 0xf1e3c6], [0x2f6fa8, 0xf1e3c6], [0x2f8a5b, 0xf1e3c6], [0xd6a23a, 0xf1e3c6]];
  for (let i = 0; i < 12; i++) {
    const x = -16 + i * 8;
    const H = 9 + Math.floor(rnd() * 6);
    const color = shopColors[i % shopColors.length];
    S(x, H / 2, -8.8, 7.6, H, 5.6, color);
    const aw = awnings[i % awnings.length];
    for (let k = 0; k < 4; k++) S(x - 2.85 + k * 1.9, 3.1, -5.5, 1.9, 0.22, 1.0, k % 2 ? aw[1] : aw[0]);
    G(x - 1.5, 1.6, -5.97, 2.6, 1.9, 0.08, 0xffd9a0);  // lit shop window
    S(x + 2.3, 1.25, -5.97, 1.3, 2.5, 0.08, 0x2a2028); // door
    for (let fy = 6.3; fy < H - 0.8; fy += 2.3) {
      for (let wx = -2.4; wx <= 2.4; wx += 2.4) {
        if (rnd() < 0.62) G(x + wx, fy, -5.97, 1.1, 1.2, 0.06, rnd() < 0.8 ? 0xffd58a : 0xbfd8ff);
      }
    }
    signs.push({ text: shopNames[i], x: x, y: 4.25, z: -5.9, w: 4.4, h: 0.95, face: 1, bg: '#3a1418', fg: '#f0cf7a' });
  }

  /* ---------- taller blocks behind the shops and across the road ---------- */
  for (let x = -22; x < 76; x += 9) {
    const H = 14 + Math.floor(rnd() * 13);
    const z = -17 - rnd() * 5;
    S(x, H / 2, z, 8, H, 7, 0x2e2a3a);
    for (let fy = 3; fy < H - 1; fy += 2.6) {
      for (let wx = -2.6; wx <= 2.6; wx += 2.6) {
        if (rnd() < 0.5) G(x + wx, fy, z + 3.52, 1.2, 1.3, 0.06, rnd() < 0.75 ? 0xffcf80 : 0xa8c4ff);
      }
    }
  }
  for (let x = -26; x < 80; x += 8) {
    const H = 10 + Math.floor(rnd() * 16);
    const z = 40 + rnd() * 8;
    S(x, H / 2, z, 7, H, 7, 0x2b2838);
    for (let fy = 3; fy < H - 1; fy += 2.6) {
      for (let wx = -2.2; wx <= 2.2; wx += 2.2) {
        if (rnd() < 0.5) G(x + wx, fy, z - 3.52, 1.1, 1.3, 0.06, rnd() < 0.75 ? 0xffcf80 : 0xa8c4ff);
      }
    }
  }
  // both ends of the street, so turning around never shows an empty horizon
  S(78, 11, -2, 8, 22, 30, 0x2c2939);
  S(-30, 10, -1, 8, 20, 28, 0x2c2939);
  for (let fy = 3; fy < 20; fy += 2.7) {
    for (let wz = -13; wz <= 9; wz += 3.1) {
      if (rnd() < 0.5) G(73.95, fy, wz, 0.06, 1.3, 1.2, rnd() < 0.75 ? 0xffcf80 : 0xa8c4ff);
      if (rnd() < 0.5) G(-25.95, fy, wz, 0.06, 1.3, 1.2, rnd() < 0.75 ? 0xffcf80 : 0xa8c4ff);
    }
  }

  /* ---------- the flyover ---------- */
  S(25, 9.6, -1.7, 130, 1.2, 22.6, 0x67647a);           // deck, z -13..9.6
  S(25, 10.5, 9.4, 130, 0.9, 0.4, 0x85828f);            // parapets
  S(25, 10.5, -12.8, 130, 0.9, 0.4, 0x85828f);
  for (let x = -30; x < 80; x += 8) S(x, 8.85, -1.7, 1.3, 0.5, 22.6, 0x59566a);   // cross beams
  for (let x = -12; x <= 60; x += 16) {
    S(x, 4.5, -5.9, 2.3, 9, 2.3, 0x7d7a88);              // pillars on the far pavement
    S(x, 4.5, 8.6, 2.0, 9, 1.8, 0x7d7a88);               // pillars outside the near railing
  }
  for (let x = -26; x < 78; x += 8) {
    G(x + 2, 8.72, -4.0, 2.8, 0.12, 0.36, 0xffe7b4);     // tube lights under the deck
    G(x + 2, 8.72, 3.4, 2.8, 0.12, 0.36, 0xffe7b4);
    // red lanterns strung along the deck edge
    S(x + 6, 8.2, 1.3, 0.16, 0.7, 0.16, 0x3a2a22);
    G(x + 6, 7.45, 1.3, 0.85, 0.95, 0.85, 0xe2392e);
    G(x + 6, 6.85, 1.3, 0.14, 0.32, 0.14, 0xe7b85a);
  }

  /* ---------- near-side wall and railing ---------- */
  S(25, 0.55, 6.75, 120, 1.1, 0.4, 0x6b6876);
  for (let x = -30; x < 80; x += 2.5) S(x, 1.55, 6.75, 0.16, 1.0, 0.16, 0x8c8996);
  S(25, 2.1, 6.75, 120, 0.14, 0.16, 0x8c8996);

  /* ---------- the stalls under the flyover ---------- */
  const stallDefs = [
    { x: 8, name: '香燭', kind: 'incense' },
    { x: 16, name: '算命', kind: 'fortune' },
    { x: 24, name: '修鞋', kind: 'shoes' },
    { x: STREET.stallX, name: '打小人', kind: 'villain' }
  ];
  stallDefs.forEach(function (st) {
    const cx = st.x;
    S(cx, 1.75, 6.35, 4.7, 3.1, 0.2, 0x6b1f1c);           // back panel
    [-2.25, 2.25].forEach(function (dx) {
      S(cx + dx, 1.75, 5.0, 0.18, 3.5, 0.18, 0x4a2c1a);  // posts
      S(cx + dx, 1.75, 6.25, 0.18, 3.5, 0.18, 0x4a2c1a);
    });
    S(cx, 1.0, 5.35, 4.5, 0.16, 1.1, 0xb8322b);          // table top
    S(cx, 0.5, 4.86, 4.5, 1.0, 0.12, 0x9c2a25);          // table skirt
    for (let k = 0; k < 6; k++) {
      const col = k % 2 ? 0xf1e3c6 : 0xd6382f;
      S(cx - 2.1 + k * 0.84, 3.5, 5.35, 0.84, 0.2, 2.1, col);   // striped awning
      S(cx - 2.1 + k * 0.84, 3.28, 4.36, 0.84, 0.3, 0.1, col);  // valance
    }
    // burner with three sticks, two candles: every stall keeps the incense atmosphere
    S(cx - 0.55, 1.26, 5.3, 0.7, 0.36, 0.7, 0xb07a3a);
    [-0.14, 0, 0.14].forEach(function (dx) {
      S(cx - 0.55 + dx, 1.66, 5.3, 0.05, 0.46, 0.05, 0x8a5a2a);
      G(cx - 0.55 + dx, 1.92, 5.3, 0.08, 0.08, 0.08, 0xffb347);
    });
    [-1.75, 1.75].forEach(function (dx) {
      S(cx + dx, 1.33, 5.3, 0.16, 0.5, 0.16, 0xd6382f);
      G(cx + dx, 1.66, 5.3, 0.11, 0.16, 0.11, 0xffd27a);
    });
    if (st.kind === 'incense') {
      for (let k = 0; k < 5; k++) S(cx + 0.5 + k * 0.16, 1.25, 5.3, 0.1, 0.36, 0.1, k % 2 ? 0xe7b85a : 0xd6382f);
      S(cx + 1.1, 1.2, 5.0, 0.9, 0.24, 0.5, 0xf1e3c6);
    } else if (st.kind === 'fortune') {
      S(cx + 0.6, 1.2, 5.3, 0.8, 0.22, 0.6, 0x2f6fa8);
      S(cx + 1.2, 1.3, 5.1, 0.3, 0.44, 0.3, 0xe7b85a);
    } else if (st.kind === 'shoes') {
      S(cx + 0.5, 1.2, 5.3, 0.7, 0.24, 0.4, 0x3a2a22);
      S(cx + 1.2, 1.2, 5.1, 0.5, 0.24, 0.3, 0x8a5a2a);
    } else {
      S(cx + 0.75, 1.16, 5.3, 0.95, 0.16, 0.72, 0xf3e7cf);    // paper stack
      S(cx + 0.75, 1.26, 5.3, 0.5, 0.04, 0.4, 0xc22d27);
      S(cx + 1.55, 1.15, 5.15, 0.34, 0.12, 0.8, 0xd6382f);    // the slipper
      S(cx - 0.05, 1.2, 5.1, 0.5, 0.24, 0.5, 0xf08a24);       // oranges
      S(cx, 0.45, STREET.stoolZ, 0.7, 0.9, 0.7, 0xa8261f);    // stool in front of the altar
    }
    signs.push({ text: st.name, x: cx, y: 4.25, z: 4.3, w: 3.6, h: 1.05, face: -1, bg: '#3a1418', fg: '#f0cf7a' });
  });

  group.add(instanced(solid, new THREE.MeshLambertMaterial({ color: 0xffffff })));
  group.add(instanced(glow, new THREE.MeshBasicMaterial({ color: 0xffffff })));
  signs.forEach(function (s) {
    const mesh = makeSign(s.text, s.w, s.h, s.bg, s.fg);
    mesh.position.set(s.x, s.y, s.z);
    if (s.face < 0) mesh.rotation.y = Math.PI;
    group.add(mesh);
  });

  return { group: group, altar: { x: STREET.stallX, y: 1.35, z: 5.3 } };
}
