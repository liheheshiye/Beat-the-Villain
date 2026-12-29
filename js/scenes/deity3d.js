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
  let dprCap = 2.5;
  let baseScale = 1;
  let faceYaw = 0;
  const loadWaiters = [];
  /** Target seated height in world units so the fixed camera frames the whole statue. */
  const FIT_HEIGHT = 1.85;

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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(28, 1, 0.05, 40);
    camera.position.set(0, 0.98, 3.85);
    camera.lookAt(0, 0.82, 0);

    // Warm shrine light: readable wood paint, still one practical.
    scene.add(new THREE.HemisphereLight(0xffe2c0, 0x2a1418, 0.78));
    const key = new THREE.DirectionalLight(0xffd2a0, 2.05);
    key.position.set(0.45, 2.0, 3.6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xd89868, 0.45);
    fill.position.set(-2.2, 0.6, 1.8);
    scene.add(fill);
    scene.add(new THREE.AmbientLight(0x3a2418, 0.42));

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
            // Scan is authored double-sided; keep both faces so the robe reads solid.
            m.side = THREE.DoubleSide;
            // Keep photogrammetry albedo (polychrome wood). Never replace it with flat clay.
            if (!m.map) {
              m.vertexColors = false;
              m.color = new THREE.Color(0xe8d2a8);
            } else {
              m.color = new THREE.Color(0xffffff);
              if (m.map.colorSpace !== undefined) m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.anisotropy = 8;
              m.map.needsUpdate = true;
            }
            if (m.normalMap) {
              m.normalScale = new THREE.Vector2(0.85, 0.85);
              m.normalMap.needsUpdate = true;
            }
            // Old lacquered wood: matte, not a wet game material.
            if ('roughness' in m) m.roughness = Math.max(0.78, m.roughness == null ? 0.82 : m.roughness);
            if ('metalness' in m) m.metalness = 0;
            m.emissive = new THREE.Color(0x000000);
            m.emissiveIntensity = 0;
            m.needsUpdate = true;
          });
        });
        root.rotation.y = faceYaw;
        root.position.set(0, 0, 0);
        // Photogrammetry scans often arrive in raw scan units — fit to the camera frustum.
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const tall = Math.max(size.y, 0.001);
        baseScale = FIT_HEIGHT / tall;
        root.scale.setScalar(baseScale);
        root.position.set(
          -center.x * baseScale,
          -box.min.y * baseScale,
          -center.z * baseScale
        );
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
    // Large enough to read painted wood detail, still framed above the burner.
    const s = Math.max(160, Math.min(size || 280, 320));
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
    // Keep the scan's own paint. A pulsing emissive is what made the statue look lit from inside.
    const glow = 0;
    const shade = summoned ? 1 : 0.9 + lit * 0.1;
    root.traverse(function (obj) {
      if (!obj.isMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (!m) return;
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        if (m.color) {
          // Keep map at near-white so JPEG paint colors stay vivid.
          if (m.map) m.color.setRGB(shade, shade, shade);
          else m.color.setRGB(0.94 * shade, 0.88 * shade, 0.76 * shade);
        }
        if (m.emissive) {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = glow;
        }
      });
    });
    if (summoned) {
      const appear = Math.min(1, summonT / 0.45);
      root.scale.setScalar(baseScale * appear);
      root.rotation.y = faceYaw;
      root.visible = true;
    } else {
      // Do not preview the statue while lighting incense — only appear on summon.
      root.scale.setScalar(baseScale);
      root.rotation.y = faceYaw;
      root.visible = false;
    }
  }

  function setFaceYaw(rad) {
    faceYaw = Number(rad) || 0;
    if (root) root.rotation.y = faceYaw;
  }

  function update(dt) {
    if (!active || !ready || failed) return;
    time += dt;
    if (summoned) summonT += dt;
    resize(false);
    applyLook();
    // Hide the overlay until there is something to show (avoids a blank/huge crop box).
    if (canvas) canvas.hidden = !(root && root.visible);
    if (root && root.visible) renderer.render(scene, camera);
  }

  function available() {
    return ready && !failed;
  }

  return {
    setVisible: setVisible,
    setLit: setLit,
    setSummoned: setSummoned,
    setFaceYaw: setFaceYaw,
    place: place,
    update: update,
    whenReady: whenReady,
    available: available,
    failed: function () { return failed; }
  };
}
