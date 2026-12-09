/**
 * Lightweight WebGL overlay for the invite-scene Guanyin.
 * Model: Minneapolis Institute of Art Water-Moon Guanyin scan (CC0), decimated + Draco.
 */
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { DRACOLoader } from '../vendor/DRACOLoader.js';

const MODEL_URL = new URL('../../models/guanyin.glb', import.meta.url).href;
const DRACO_PATH = new URL('../vendor/draco/', import.meta.url).href;

export function createDeity3d() {
  const canvas = document.getElementById('deity3d');
  let renderer = null;
  let scene = null;
  let camera = null;
  let root = null;
  let ready = false;
  let failed = false;
  let active = false;
  let lit = 0;
  let summoned = false;
  let summonT = 0;
  let time = 0;
  let lastW = 0;
  let lastH = 0;
  let dprCap = 2;
  const loadWaiters = [];

  function notifyReady() {
    while (loadWaiters.length) loadWaiters.shift()(ready && !failed);
  }

  function whenReady() {
    if (ready || failed) return Promise.resolve(ready && !failed);
    return new Promise(function (resolve) { loadWaiters.push(resolve); });
  }

  function initRenderer() {
    if (renderer || failed || !canvas) return;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power'
      });
    } catch (err) {
      failed = true;
      notifyReady();
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(28, 1, 0.05, 40);
    camera.position.set(0, 1.15, 3.6);
    camera.lookAt(0, 0.92, 0);

    const hemi = new THREE.HemisphereLight(0xffefd6, 0x3a2030, 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff6e4, 2.1);
    key.position.set(2.4, 5.0, 3.6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb7c7ff, 0.55);
    fill.position.set(-2.8, 2.0, 1.6);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd27a, 0.85);
    rim.position.set(0.2, 2.6, -3.0);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0xffe0b0, 0.35));

    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    loader.load(
      MODEL_URL,
      function (gltf) {
        root = gltf.scene || gltf.scenes[0];
        root.traverse(function (obj) {
          if (!obj.isMesh) return;
          obj.castShadow = false;
          obj.receiveShadow = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function (m) {
            if (!m) return;
            m.side = THREE.FrontSide;
            // Keep photogrammetry albedo when present; otherwise warm lacquer fallback.
            if (!m.map) {
              m.vertexColors = false;
              m.color = new THREE.Color(0xe8d2a8);
            } else {
              m.color = new THREE.Color(0xffffff);
              if (m.map.colorSpace !== undefined) m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.anisotropy = 4;
              m.map.needsUpdate = true;
            }
            if ('roughness' in m) m.roughness = Math.min(0.55, m.roughness == null ? 0.42 : m.roughness);
            if ('metalness' in m) m.metalness = Math.min(0.08, m.metalness == null ? 0.04 : m.metalness);
            m.emissive = new THREE.Color(0x5a3814);
            m.emissiveIntensity = 0;
            m.needsUpdate = true;
          });
        });
        // Face the camera (altar looks toward -Z in world; model faces +Z after export).
        root.rotation.y = Math.PI;
        root.position.set(0, 0, 0);
        scene.add(root);
        ready = true;
        notifyReady();
        draco.dispose();
      },
      undefined,
      function () {
        failed = true;
        notifyReady();
        try { draco.dispose(); } catch (e) { /* ignore */ }
      }
    );
  }

  function place(cx, cy, size) {
    if (!canvas) return;
    const s = Math.max(120, size || 280);
    canvas.style.width = s + 'px';
    canvas.style.height = s + 'px';
    canvas.style.left = Math.round(cx - s / 2) + 'px';
    canvas.style.top = Math.round(cy - s * 0.58) + 'px';
    resize(true);
  }

  function resize(force) {
    if (!renderer || !canvas) return;
    const w = Math.max(1, canvas.clientWidth || 280);
    const h = Math.max(1, canvas.clientHeight || 280);
    let dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    if (!force && w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setVisible(on) {
    active = !!on;
    if (!canvas) return;
    if (on) {
      initRenderer();
      canvas.hidden = failed;
      resize(true);
    } else {
      canvas.hidden = true;
    }
  }

  function setLit(amount) {
    lit = Math.max(0, Math.min(1, amount));
  }

  function setSummoned(on) {
    if (on && !summoned) summonT = 0;
    summoned = !!on;
  }

  function applyLook() {
    if (!root) return;
    const glow = summoned ? 0.48 + Math.sin(time * 2.2) * 0.05 : lit * 0.18;
    // Keep the mesh opaque: low alpha on dense scans reads as a broken point cloud.
    const shade = summoned ? 1 : 0.62 + lit * 0.35;
    root.traverse(function (obj) {
      if (!obj.isMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (!m) return;
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        if (m.color) {
          if (m.map) m.color.setRGB(shade, shade, shade);
          else m.color.setRGB(0.94 * shade, 0.88 * shade, 0.76 * shade);
        }
        if (m.emissive) m.emissiveIntensity = glow;
      });
    });
    if (summoned) {
      const appear = Math.min(1, summonT / 0.45);
      const s = appear * (1 + Math.sin(time * 2.2) * 0.012);
      root.scale.setScalar(s);
      root.rotation.y = Math.PI + Math.sin(time * 0.35) * 0.04;
    } else {
      root.scale.setScalar(0.96 + lit * 0.04);
      root.rotation.y = Math.PI;
    }
  }

  function update(dt) {
    if (!active || !ready || failed) return;
    time += dt;
    if (summoned) summonT += dt;
    resize(false);
    applyLook();
    renderer.render(scene, camera);
  }

  function available() {
    return ready && !failed;
  }

  return {
    setVisible: setVisible,
    setLit: setLit,
    setSummoned: setSummoned,
    place: place,
    update: update,
    whenReady: whenReady,
    available: available,
    failed: function () { return failed; }
  };
}
