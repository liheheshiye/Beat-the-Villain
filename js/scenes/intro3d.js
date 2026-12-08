/**
 * 3D voxel opening under the flyover to the villain-beating stall.
 *
 * Title screen keeps the original half-side third-person view. After you start walking,
 * the camera eases into first-person by the time you reach the stall.
 *
 * Controls: tap = steps toward the stall (then along your look direction as the blend completes),
 * drag = look around, button = walk to the stall automatically.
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
const EYE_STAND = 1.72;
const EYE_SIT = 1.38;
const LOOK_REACH = 10;
const SKY = 0x33284a;
const SIDE = -0.4;                // default title view: half-side down the street
const FACE_STALL = Math.PI / 2; // +Z toward the stall counters and altar
const WALK_SPAN = STREET.stallX - STREET.startX;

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
  const tpPos = new THREE.Vector3();
  const tpLook = new THREE.Vector3();
  const fpPos = new THREE.Vector3();
  const fpLook = new THREE.Vector3();
  const altarLook = new THREE.Vector3();

  /** 0 on the title screen; eases to 1 while walking; 1 at the stall and when sitting. */
  function firstPersonBlend() {
    if (mode === 'idle') return 0;
    if (mode === 'arrived' || mode === 'sitting') return 1;
    const along = clamp((pos.x - STREET.startX) / WALK_SPAN, 0, 1);
    return easeInOutCubic(clamp((along - 0.06) / 0.78, 0, 1));
  }

  function thirdPersonAim(px, pz, viewYaw, viewPitch, outPos, outLook) {
    const fx = Math.cos(viewYaw);
    const fz = Math.sin(viewYaw);
    outPos.set(px - fx * CAM_DIST, 3.4 + viewPitch * 4.5, pz - fz * CAM_DIST);
    outLook.set(px + fx * 4, 1.7, pz + fz * 4);
    outPos.x = clamp(outPos.x, -22, 72);
    outPos.z = clamp(outPos.z, 0.5, 6.2);
    outPos.y = clamp(outPos.y, 1.4, 8.2);
  }

  function firstPersonAim(px, pz, viewYaw, viewPitch, eyeY, outPos, outLook, lookAlt) {
    outPos.set(px, eyeY, pz);
    if (lookAlt) {
      outLook.copy(lookAlt);
      return;
    }
    const cp = Math.cos(viewPitch);
    const sp = Math.sin(viewPitch);
    const cy = Math.cos(viewYaw);
    const sy = Math.sin(viewYaw);
    outLook.set(
      px + cy * cp * LOOK_REACH,
      eyeY + sp * LOOK_REACH,
      pz + sy * cp * LOOK_REACH
    );
  }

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

  function aimCamera(moving) {
    const a = world.altar;
    const fp = firstPersonBlend();
    let px = pos.x;
    let pz = pos.z;
    const sitActive = mode === 'sitting' ? sitK : 0;
    if (mode === 'sitting') {
      px = lerp(pos.x, STREET.stallX, sitK);
      pz = lerp(pos.z, STREET.stoolZ - 0.15, sitK);
    }
    let eyeY = lerp(EYE_STAND, EYE_SIT, sitActive);
    if (moving && mode === 'walking' && fp > 0.35) eyeY += Math.sin(phase) * 0.035 * fp;

    altarLook.set(a.x, a.y + 0.12, a.z);
    const fpLookAlt = mode === 'sitting' ? altarLook : null;

    thirdPersonAim(px, pz, yaw, pitch, tpPos, tpLook);
    firstPersonAim(px, pz, yaw, pitch, eyeY, fpPos, fpLook, fpLookAlt);

    if (fp <= 0) {
      wantPos.copy(tpPos);
      wantLook.copy(tpLook);
      return;
    }
    if (fp >= 1) {
      wantPos.copy(fpPos);
      wantLook.copy(fpLook);
      return;
    }
    wantPos.lerpVectors(tpPos, fpPos, fp);
    wantLook.lerpVectors(tpLook, fpLook, fp);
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
    actors.avatar.group.visible = true;
    aimCamera(false);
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
      const fp = firstPersonBlend();
      const pMin = lerp(-0.05, -0.32, fp);
      const pMax = lerp(0.75, 0.48, fp);
      pitch = clamp(pitch + dy * 0.004, pMin, pMax);
    }
  }

  function pointerUp(x, y, id) {
    if (!ptr.down || id !== ptr.id) return;
    ptr.down = false;
    if (ptr.drag || mode === 'arrived' || mode === 'sitting') return;
    if (mode === 'idle') app.go('walk');      // tapping the street starts the walk
    if (mode !== 'walking') return;
    auto = false;
    const fp = firstPersonBlend();
    const street = {
      x: clamp(pos.x + TAP_STEP, STREET.minX, STREET.maxX),
      z: clamp(pos.z, STREET.minZ, STREET.maxZ)
    };
    const fx = Math.cos(yaw);
    const fz = Math.sin(yaw);
    const faced = {
      x: clamp(pos.x + fx * TAP_STEP, STREET.minX, STREET.maxX),
      z: clamp(pos.z + fz * TAP_STEP, STREET.minZ, STREET.maxZ)
    };
    target = {
      x: lerp(street.x, faced.x, fp),
      z: lerp(street.z, faced.z, fp)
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
        if (auto) {
          const walkYaw = Math.atan2(dz, dx);
          const fp = firstPersonBlend();
          const aimYaw = lerp(walkYaw + SIDE, walkYaw, fp);
          yaw = turnToward(yaw, aimYaw, dt * 3.5);
        }
        phase += step * 2.6;
        const idx = Math.floor(phase / Math.PI);
        if (idx !== stepIndex) {
          stepIndex = idx;
          sfx.step();
        }
      }
    } else if (mode === 'arrived') {
      yaw = turnToward(yaw, FACE_STALL, dt * 3.2);
      pitch = turnToward(pitch, 0.04, dt * 2.5);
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
    const fpVis = firstPersonBlend();
    actors.avatar.group.visible = fpVis < 0.88;
    actors.update(dt, time);

    aimCamera(moving);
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
