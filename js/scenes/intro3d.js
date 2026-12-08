/**
 * 3D voxel opening: a third-person walk under the flyover to the villain-beating stall.
 *
 * Same scene interface as the other scenes (enter / exit / update / draw / pointer* / beginWalk / sit),
 * but it renders with WebGL on its own canvas (#stage3d) and hides the 2D stage while it is active.
 * Controls: tap = a few steps forward, drag = look around, button = walk to the stall automatically.
 */
import * as THREE from '../vendor/three.module.min.js';
import { buildWorld, STREET } from './voxel-world.js';
import { createActors } from './voxel-actors.js';
import { sfx } from '../audio.js';
import { t } from '../i18n.js';
import { clamp, lerp, easeInOutCubic, buzz } from '../util.js';

const WALK_SPEED = 4.4;
const AUTO_SPEED = 7.6;
const TAP_STEP = 3.6;
const CAM_DIST = 7.8;
const SKY = 0x33284a;
const SIDE = -0.4;            // default view: half-side, looking down the street toward the shops

function turnToward(a, b, maxStep) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) <= maxStep) return b;
  return a + Math.sign(d) * maxStep;
}

export function createIntroScene(app) {
  const stage3d = document.getElementById('stage3d');
  const stage2d = document.getElementById('stage');
  let renderer = null;
  let scene = null;
  let camera = null;
  let world = null;
  let actors = null;
  let available = true;
  let active = false;
  let mode = 'idle';            // idle | walking | arrived | sitting
  let time = 0;
  let yaw = 0;
  let pitch = 0.2;
  let pos = { x: STREET.startX, z: STREET.laneZ };
  let target = null;
  let auto = false;
  let phase = 0;
  let stepIndex = 0;
  let sitT = 0;
  let sitK = 0;
  let done = false;
  let lastW = 0;
  let lastH = 0;
  let lastDpr = 0;
  let dprCap = 2;
  let slowFor = 0;
  let lastNow = 0;
  const ptr = { down: false, id: -1, x: 0, y: 0, x0: 0, y0: 0, drag: false };
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const wantPos = new THREE.Vector3();
  const wantLook = new THREE.Vector3();

  function init() {
    if (renderer || !available) return;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: stage3d, antialias: false, powerPreference: 'low-power' });
    } catch (err) {
      available = false;          // no WebGL on this device: the opening is skipped, the ritual still works
      renderer = null;
      return;
    }
    scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 36, 120);
    camera = new THREE.PerspectiveCamera(60, 1, 0.1, 220);
    scene.add(new THREE.HemisphereLight(0xc4c1ee, 0x6e5c68, 2.3));
    const warm = new THREE.DirectionalLight(0xffd9a8, 1.5);
    warm.position.set(8, 18, 14);
    scene.add(warm);
    world = buildWorld();
    scene.add(world.group);
    actors = createActors();
    scene.add(actors.group);
    resize(true);
  }

  function resize(force) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const maxPixels = 1600 * 900;          // keep fill-rate sane on very dense screens
    if (w * h * dpr * dpr > maxPixels) dpr = Math.max(1, Math.sqrt(maxPixels / (w * h)));
    if (!force && w === lastW && h === lastH && dpr === lastDpr) return;
    lastW = w;
    lastH = h;
    lastDpr = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 72 : 55;          // portrait needs a taller view to keep the stall in frame
    camera.updateProjectionMatrix();
  }

  function aimCamera() {
    const fx = Math.cos(yaw);
    const fz = Math.sin(yaw);
    wantPos.set(pos.x - fx * CAM_DIST, 3.4 + pitch * 4.5, pos.z - fz * CAM_DIST);
    wantLook.set(pos.x + fx * 4, 1.7, pos.z + fz * 4);
    // keep the camera inside the street: out of the tram lane, behind the near railing, under the deck
    wantPos.x = clamp(wantPos.x, -22, 72);
    wantPos.z = clamp(wantPos.z, 0.5, 6.2);
    wantPos.y = clamp(wantPos.y, 1.4, 8.2);
    const a = world.altar;
    if (mode === 'arrived') {
      // three-quarter view of the stall from the street side, low enough to see under the awning
      wantPos.set(a.x - 3.8, 2.5, 0.6);
      wantLook.set(a.x, 1.9, 5.2);
    } else if (mode === 'sitting') {
      // glide in over the shoulder to the altar in front of the stool
      wantPos.set(lerp(a.x - 3.8, a.x - 1.9, sitK), lerp(2.5, 2.35, sitK), lerp(0.6, 2.5, sitK));
      wantLook.set(a.x, lerp(1.9, 1.3, sitK), lerp(5.2, 5.4, sitK));
    }
  }

  /* ----- scene interface ----- */

  function enter() {
    active = true;
    time = 0;
    mode = 'idle';
    yaw = SIDE;
    pitch = 0.2;
    pos = { x: STREET.startX, z: STREET.laneZ };
    target = null;
    auto = false;
    phase = 0;
    sitT = 0;
    sitK = 0;
    done = false;
    lastNow = 0;
    slowFor = 0;
    ptr.down = false;
    app.ui.show('btn-sit', false);
    app.ui.show('btn-walk-skip', true);
    app.ui.show('walk-hint', true);
    init();
    if (!available) return;
    stage3d.hidden = false;
    stage2d.hidden = true;
    stage3d.style.opacity = '1';
    resize(true);
    actors.reset();
    aimCamera();
    camPos.copy(wantPos);
    camLook.copy(wantLook);
  }

  function exit() {
    active = false;
    if (stage3d) stage3d.hidden = true;
    if (stage2d) stage2d.hidden = false;
  }

  function beginWalk(isAuto) {
    if (!available) {
      app.ui.toast(t('intro.noWebgl'));
      app.go('photo');
      return;
    }
    if (mode !== 'idle') return;
    mode = 'walking';
    auto = !!isAuto;
    if (auto) target = { x: STREET.stallX, z: STREET.arriveZ };
  }

  function arrive() {
    mode = 'arrived';
    target = null;
    auto = false;
    buzz(12);
    app.ui.setGuide('intro.arrived');
    app.ui.show('walk-hint', false);
    app.ui.show('btn-sit', true);
  }

  function sit() {
    if (mode !== 'arrived') return;
    mode = 'sitting';
    sitT = 0;
    sfx.tap();
    buzz(15);
    app.ui.setGuide('intro.sitting');
    app.ui.show('btn-sit', false);
    app.ui.show('btn-walk-skip', false);
  }

  function pointerDown(x, y, id) {
    if (!active || !available || mode === 'arrived' || mode === 'sitting' || ptr.down) return;
    ptr.down = true;
    ptr.id = id;
    ptr.x = ptr.x0 = x;
    ptr.y = ptr.y0 = y;
    ptr.drag = false;
  }

  function pointerMove(x, y, id) {
    if (!ptr.down || id !== ptr.id) return;
    const dx = x - ptr.x;
    const dy = y - ptr.y;
    ptr.x = x;
    ptr.y = y;
    if (!ptr.drag && Math.hypot(x - ptr.x0, y - ptr.y0) > 8) ptr.drag = true;
    if (ptr.drag) {
      yaw += dx * 0.006;                 // drag right = look right
      pitch = clamp(pitch + dy * 0.004, -0.05, 0.75);
    }
  }

  function pointerUp(x, y, id) {
    if (!ptr.down || id !== ptr.id) return;
    ptr.down = false;
    if (ptr.drag || mode === 'arrived' || mode === 'sitting') return;
    if (mode === 'idle') app.go('walk');      // tapping the street starts the walk
    if (mode !== 'walking') return;
    auto = false;
    // a tap is a few steps down the street toward the stall, whatever way the camera is facing
    target = {
      x: clamp(pos.x + TAP_STEP, STREET.minX, STREET.maxX),
      z: clamp(pos.z, STREET.minZ, STREET.maxZ)
    };
  }

  function update(dt) {
    if (!active || !available) return;
    // Walk in real time, not in frames: a slow phone should still reach the stall in the same seconds.
    const now = performance.now();
    const real = lastNow ? Math.min(0.25, (now - lastNow) / 1000) : dt;
    lastNow = now;
    dt = real;
    time += dt;

    // drop the resolution one notch when the device cannot keep up
    if (dt > 0.045) slowFor += dt;
    else slowFor = Math.max(0, slowFor - dt * 0.5);
    if (slowFor > 1.2 && dprCap > 1) {
      dprCap = Math.max(1, dprCap - 0.5);
      slowFor = 0;
      resize(true);
    }
    resize(false);

    let moving = false;
    let dirX = Math.cos(yaw);
    let dirZ = Math.sin(yaw);

    if (mode === 'walking' && target) {
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.12) {
        pos.x = target.x;
        pos.z = target.z;
        if (auto) arrive();
        else target = null;
      } else {
        const step = Math.min(d, (auto ? AUTO_SPEED : WALK_SPEED) * dt);
        pos.x += dx / d * step;
        pos.z += dz / d * step;
        dirX = dx;
        dirZ = dz;
        moving = true;
        if (auto) yaw = turnToward(yaw, Math.atan2(dz, dx) + SIDE, dt * 3.5);   // keep the half-side framing while walking
        phase += step * 2.6;
        const idx = Math.floor(phase / Math.PI);
        if (idx !== stepIndex) {
          stepIndex = idx;
          sfx.step();
        }
      }
    } else if (mode === 'arrived') {
      yaw = turnToward(yaw, Math.PI / 2, dt * 3);      // turn to face the altar
      dirX = Math.cos(yaw);
      dirZ = Math.sin(yaw);
    } else if (mode === 'sitting') {
      sitT += dt;
      sitK = easeInOutCubic(clamp(sitT / 1.1, 0, 1));
      dirX = 0;
      dirZ = 1;
      stage3d.style.opacity = String(1 - clamp((sitT - 1.2) / 0.5, 0, 1));
      if (sitT > 1.8 && !done) {
        done = true;
        app.go('photo');
        return;
      }
    }

    const ax = lerp(pos.x, STREET.stallX, sitK);
    const az = lerp(pos.z, STREET.stoolZ - 0.15, sitK);
    actors.setAvatar(ax, az, dirX, dirZ, phase, moving, sitK);
    actors.update(dt, time);

    aimCamera();
    const k = 1 - Math.exp(-dt * 9);
    camPos.lerp(wantPos, k);
    camLook.lerp(wantLook, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    renderer.render(scene, camera);
  }

  return {
    is3d: true,
    enter: enter,
    exit: exit,
    update: update,
    draw: function () { /* the 2D stage is hidden while the 3D scene is active */ },
    pointerDown: pointerDown,
    pointerMove: pointerMove,
    pointerUp: pointerUp,
    beginWalk: beginWalk,
    sit: sit,
    /** Debug/test only: pin the render resolution instead of letting it adapt. */
    setDprCap: function (n) {
      dprCap = n;
      slowFor = 0;
      if (renderer) resize(true);
    },

    /** Draw-call / triangle counts of the last frame, for checking the scene stays light. */
    stats: function () {
      if (!renderer) return null;
      const r = renderer.info.render;
      return { calls: r.calls, triangles: r.triangles, dpr: lastDpr, w: lastW, h: lastH };
    },

    getState: function () {
      return {
        mode: mode,
        available: available,
        x: pos.x,
        z: pos.z,
        yaw: yaw,
        target: target ? target.x : pos.x,
        dist: pos.x - STREET.startX,
        stallX: STREET.stallX
      };
    }
  };
}
