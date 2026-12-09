/**
 * 3D voxel opening under the flyover to the villain-beating stall.
 *
 * Title screen: third-person. Starting the walk (home button or tap) begins easing toward first-person;
 * the view toggle can switch first/third any time while walking. Drag always turns the camera.
 *
 * Controls: tap = step along view, hold = walk continuously, drag = look (cancels auto path),
 * walk button = auto route to the stall, view toggle = first/third person.
 * Ground chevrons + stall beacon mark the route while free-roaming.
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
const HOLD_WALK_MS = 140;
const DRAG_PX = 14;
const CAM_DIST = 7.8;
const EYE_STAND = 1.72;
const EYE_SIT = 1.38;
const LOOK_REACH = 10;
const SKY = 0x33284a;
const SIDE = -0.4;                // default title view: half-side down the street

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
  let pathGuide = null;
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
  /** 0 = third person, 1 = first person; eased toward fpBlendGoal (not tied to walk distance). */
  let fpBlend = 0;
  let fpBlendGoal = 0;
  const ptr = { down: false, id: -1, x: 0, y: 0, x0: 0, y0: 0, drag: false, downAt: 0, holdWalk: false };
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const wantPos = new THREE.Vector3();
  const wantLook = new THREE.Vector3();
  const tpPos = new THREE.Vector3();
  const tpLook = new THREE.Vector3();
  const fpPos = new THREE.Vector3();
  const fpLook = new THREE.Vector3();
  const altarLook = new THREE.Vector3();

  function firstPersonBlend() {
    if (mode === 'sitting') return fpBlend;
    if (mode === 'idle' && fpBlend <= 0) return 0;
    return fpBlend;
  }

  function nearStall() {
    return Math.hypot(pos.x - STREET.stallX, pos.z - STREET.arriveZ) < 2.6;
  }

  function cancelAutoPath() {
    auto = false;
    target = null;
  }

  function stepAlongYaw(dist) {
    // Manual step cancels auto-nav, but must keep the new step target.
    auto = false;
    const fx = Math.cos(yaw);
    const fz = Math.sin(yaw);
    target = {
      x: clamp(pos.x + fx * dist, STREET.minX, STREET.maxX),
      z: clamp(pos.z + fz * dist, STREET.minZ, STREET.maxZ)
    };
  }

  function syncViewToggleButton() {
    const btn = document.getElementById('btn-view-toggle');
    const label = document.getElementById('btn-view-toggle-label');
    if (!btn || btn.hidden || !label) return;
    const next = fpBlendGoal < 0.5 ? 'intro.toFirst' : 'intro.toThird';
    label.textContent = t(next);
    btn.setAttribute('aria-label', t('intro.viewToggle') + '：' + t(next));
  }

  function setViewToggleVisible(on) {
    app.ui.show('btn-view-toggle', on);
    if (on) syncViewToggleButton();
  }

  function makeChevronShape() {
    const s = new THREE.Shape();
    s.moveTo(0.55, 0);
    s.lineTo(-0.35, 0.42);
    s.lineTo(-0.12, 0.42);
    s.lineTo(0.18, 0);
    s.lineTo(-0.12, -0.42);
    s.lineTo(-0.35, -0.42);
    s.closePath();
    return s;
  }

  function buildPathGuide() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe7b85a,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    const geo = new THREE.ShapeGeometry(makeChevronShape());
    geo.rotateX(-Math.PI / 2);

    const fromX = STREET.startX - 1.2;
    const toX = STREET.stallX;
    const span = toX - fromX;
    const count = 18;
    const markers = [];
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const x = fromX + span * u;
      const z = lerp(STREET.laneZ, STREET.arriveZ, clamp((x - STREET.startX) / (STREET.stallX - STREET.startX), 0, 1));
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.position.set(x, 0.06, z);
      // ShapeGeometry lies on XZ after rotateX; tip already faces +X toward the stall.
      mesh.renderOrder = 2;
      group.add(mesh);
      markers.push({ mesh: mesh, x: x, z: z });
    }

    const beacon = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.22, 3.2, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xd6382f, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.y = 1.7;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0xe7b85a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.55, 4),
      new THREE.MeshBasicMaterial({ color: 0xe7b85a, transparent: true, opacity: 0.95, depthWrite: false })
    );
    tip.position.y = 3.45;
    tip.rotation.x = Math.PI;
    beacon.add(beam, ring, tip);
    beacon.position.set(STREET.stallX, 0, STREET.arriveZ);
    group.add(beacon);

    return { group: group, markers: markers, beacon: beacon, mat: mat };
  }

  function updatePathGuide(dt) {
    if (!pathGuide) return;
    const show = active && available && (mode === 'idle' || mode === 'walking') && !nearStall();
    pathGuide.group.visible = show;
    if (!show) return;

    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 4.2));
    const flow = (time * 2.4) % 1;
    for (let i = 0; i < pathGuide.markers.length; i++) {
      const m = pathGuide.markers[i];
      const ahead = m.x - pos.x;
      // only the stretch just ahead of the player (classic route breadcrumbs)
      const onRoute = ahead > -0.8 && ahead < 16;
      m.mesh.visible = onRoute;
      if (!onRoute) continue;
      const u = clamp(ahead / 16, 0, 1);
      const wave = 0.45 + 0.55 * Math.abs(Math.sin((i * 0.37 - flow) * Math.PI));
      m.mesh.material.opacity = (0.35 + 0.55 * (1 - u)) * wave;
      m.mesh.position.y = 0.05 + 0.04 * Math.sin(time * 5 + i * 0.7);
    }

    const b = pathGuide.beacon;
    b.visible = true;
    b.position.y = 0.08 * Math.sin(time * 2.6);
    b.children[0].material.opacity = 0.22 + 0.2 * pulse;
    b.children[1].material.opacity = 0.45 + 0.35 * pulse;
    b.children[1].scale.setScalar(1 + 0.08 * Math.sin(time * 3.1));
    b.children[2].material.opacity = 0.75 + 0.2 * pulse;
    b.children[2].position.y = 3.35 + 0.12 * Math.sin(time * 2.6);
  }

  function thirdPersonAim(px, pz, viewYaw, viewPitch, outPos, outLook) {
    const fx = Math.cos(viewYaw);
    const fz = Math.sin(viewYaw);
    outPos.set(px - fx * CAM_DIST, 3.4 + viewPitch * 4.5, pz - fz * CAM_DIST);
    outLook.set(px + fx * 4, 1.7, pz + fz * 4);
    outPos.x = clamp(outPos.x, STREET.minX - 10, STREET.maxX + 12);
    outPos.z = clamp(outPos.z, STREET.minZ - 1.5, STREET.maxZ + 1.2);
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
    pathGuide = buildPathGuide();
    scene.add(pathGuide.group);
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
    const lockAltar = mode === 'sitting' && fp >= 0.92;
    const fpLookAlt = lockAltar ? altarLook : null;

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
    fpBlend = 0;
    fpBlendGoal = 0;
    app.ui.show('btn-sit', false);
    app.ui.show('btn-walk-skip', true);
    app.ui.show('walk-hint', true);
    setViewToggleVisible(true);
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
    setViewToggleVisible(false);
    if (pathGuide) pathGuide.group.visible = false;
    if (stage3d) stage3d.hidden = true;
    if (stage2d) stage2d.hidden = false;
  }

  function beginWalk(isAuto) {
    if (!available) {
      app.ui.toast(t('intro.noWebgl'));
      app.go('photo');
      return;
    }
    // Allow re-trigger from idle/walking (e.g. after free-roam), but not after sit.
    if (mode === 'sitting' || mode === 'arrived') return;
    mode = 'walking';
    auto = !!isAuto;
    fpBlendGoal = 1;
    setViewToggleVisible(true);
    if (auto) target = { x: STREET.stallX, z: STREET.arriveZ };
  }

  function toggleViewPerson() {
    fpBlendGoal = fpBlendGoal < 0.5 ? 1 : 0;
    syncViewToggleButton();
    sfx.tap();
    buzz(8);
  }

  function arrive() {
    mode = 'arrived';
    target = null;
    auto = false;
    buzz(12);
    app.ui.setGuide('intro.arrived');
    app.ui.show('walk-hint', false);
    app.ui.show('btn-sit', true);
    fpBlendGoal = 1;
    syncViewToggleButton();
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
    if (!active || !available || ptr.down) return;
    ptr.down = true;
    ptr.id = id;
    ptr.x = ptr.x0 = x;
    ptr.y = ptr.y0 = y;
    ptr.drag = false;
    ptr.holdWalk = false;
    ptr.downAt = performance.now();
  }

  function pointerMove(x, y, id) {
    if (!ptr.down || id !== ptr.id) return;
    const dx = x - ptr.x;
    const dy = y - ptr.y;
    ptr.x = x;
    ptr.y = y;
    if (!ptr.drag && Math.hypot(x - ptr.x0, y - ptr.y0) > DRAG_PX) {
      ptr.drag = true;
      ptr.holdWalk = false;
      cancelAutoPath();
    }
    if (ptr.drag) {
      yaw += dx * 0.006;                 // drag right = look right
      pitch = clamp(pitch - dy * 0.004, -0.32, 0.75); // drag up = look up (screen y grows downward)
    }
  }

  function ensureWalkMode() {
    if (mode === 'arrived') {
      app.ui.show('btn-sit', false);
      app.ui.show('walk-hint', true);
      app.ui.setGuide('intro.walkGuide');
      mode = 'walking';
    }
  }

  function pointerUp(x, y, id) {
    if (!ptr.down || id !== ptr.id) return;
    const held = ptr.holdWalk;
    ptr.down = false;
    ptr.holdWalk = false;
    if (ptr.drag || mode === 'sitting') return;
    if (held) return;
    ensureWalkMode();
    stepAlongYaw(TAP_STEP);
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

    const canFreeMove = mode === 'idle' || mode === 'walking' || mode === 'arrived';
    // Hold-to-walk must be armed in update: a still finger never fires pointermove.
    if (ptr.down && !ptr.drag && performance.now() - ptr.downAt >= HOLD_WALK_MS) {
      ptr.holdWalk = true;
    }
    if (canFreeMove && ptr.holdWalk && ptr.down && !ptr.drag) {
      ensureWalkMode();
      cancelAutoPath();
      const speed = WALK_SPEED * dt;
      const fx = Math.cos(yaw);
      const fz = Math.sin(yaw);
      pos.x = clamp(pos.x + fx * speed, STREET.minX, STREET.maxX);
      pos.z = clamp(pos.z + fz * speed, STREET.minZ, STREET.maxZ);
      dirX = fx;
      dirZ = fz;
      moving = true;
      phase += speed * 2.6;
      const idx = Math.floor(phase / Math.PI);
      if (idx !== stepIndex) {
        stepIndex = idx;
        sfx.step();
      }
    } else if ((mode === 'idle' || mode === 'walking') && target) {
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
        phase += step * 2.6;
        const idx = Math.floor(phase / Math.PI);
        if (idx !== stepIndex) {
          stepIndex = idx;
          sfx.step();
        }
      }
    } else if (mode === 'arrived' || mode === 'idle') {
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

    if (mode === 'idle' && !ptr.holdWalk && !target && nearStall()) app.go('walk');
    if (mode === 'walking' && !target && !auto && !ptr.holdWalk && nearStall()) arrive();

    const ax = lerp(pos.x, STREET.stallX, sitK);
    const az = lerp(pos.z, STREET.stoolZ - 0.15, sitK);
    if (mode !== 'idle' || fpBlendGoal > 0 || fpBlend > 0) {
      const rate = mode === 'sitting' ? 3.2 : 2.6;
      fpBlend += (fpBlendGoal - fpBlend) * (1 - Math.exp(-dt * rate));
    }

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
    updatePathGuide(dt);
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
    toggleViewPerson: toggleViewPerson,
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
        stallX: STREET.stallX,
        fpBlend: fpBlend,
        fpBlendGoal: fpBlendGoal
      };
    }
  };
}
