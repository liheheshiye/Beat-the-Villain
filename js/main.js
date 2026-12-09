/**
 * App bootstrap and step controller.
 * Flow: home (street) -> walk -> photo -> name -> invite -> slap -> blocks -> result -> home
 * The opening walk can be skipped: it goes straight from home to photo.
 */
import { STEPS } from './config.js';
import { store } from './store.js';
import { t, setLang, getLang, detectLang, onLangChange, SUPPORTED, LABELS } from './i18n.js';
import { unlockAudio, setMuted, sfx } from './audio.js';
import { ui } from './ui.js';
import { setupCanvas } from './gfx/canvas.js';
import { createBackground } from './gfx/background.js';
import { createIntroScene } from './scenes/intro3d.js';
import { createInviteScene } from './scenes/invite.js';
import { createSlapScene } from './scenes/slap.js';
import { createBlocksScene } from './scenes/blocks.js';
import { initPhotoStage } from './photo.js';
import { piInit, piLogin, piLogout, piPayment, getPiUser, onIncompletePayment, piSession } from './pi.js';
import { registerServiceWorker } from './pwa.js';

function $(sel) { return document.querySelector(sel); }

const view = setupCanvas($('#stage'));
const bg = createBackground();
const scenes = {};
let photo = null;
let current = 'home';
let scene = null;

const app = { ui: ui, view: view, store: store, scenes: scenes, go: go };

/* ---------- navigation ---------- */

function go(step, opts) {
  const keepScene = !!(opts && opts.keepScene);

  // The walk keeps the opening scene running; it only switches the overlay and starts moving.
  if (step === 'walk') {
    if (current !== 'home') return false;
    current = 'walk';
    ui.showScreen('walk');
    ui.setSteps(0);
    ui.setGuide('intro.walkGuide');
    scenes.intro.beginWalk(!!(opts && opts.auto));
    return true;
  }

  if (step === 'invite') {
    if (!store.consumeRound()) {
      go('home');
      showQuotaModal();
      return false;
    }
    store.resetRound();
  }

  const from = current;
  if (!keepScene) {
    if (scene) scene.exit();
    // The title screen is drawn by the street scene (it is also the walk scene).
    scene = scenes[step === 'home' ? 'intro' : step] || null;
  }
  current = step;
  ui.showScreen(step);
  ui.setSteps(STEPS.indexOf(step) + 1);
  ui.show('btn-back', step === 'photo');

  if (step === 'home') {
    ui.setGuide('');
    refreshHome();
  } else if (step === 'photo') {
    if (from !== 'name') photo.reset();
    ui.setGuide('photo.title');
  } else if (step === 'name') {
    ui.setGuide('name.title');
    $('#name-input').value = store.name;
  } else if (step === 'blocks') {
    ui.setGuide('blocks.guide');
  } else if (step === 'result') {
    refreshResult();
  }

  if (scene && !keepScene) scene.enter();
  return true;
}

/* ---------- dynamic text ---------- */

function refreshHome() {
  const q = store.quota;
  const el = $('#quota');
  el.textContent = q > 0 ? t('home.quota', { n: q }) : t('home.quotaZero');
  el.classList.toggle('is-zero', q <= 0);
}

function refreshResult() {
  $('#result-stats').textContent = t('result.stats', { hits: store.hits, throws: store.throws });
}

/** Latin titles are long: shrink the home title until it fits on one line. */
function fitTitle() {
  const el = $('.title');
  const avail = $('#screen-home').clientWidth - 40;
  el.style.fontSize = '';
  const base = parseFloat(getComputedStyle(el).fontSize);
  const need = el.scrollWidth;
  if (avail > 0 && need > avail) el.style.fontSize = Math.floor(base * avail / need) + 'px';
}

function refreshSoundButton() {
  $('#btn-sound').classList.toggle('is-off', !store.soundOn);
}

/** Login label, or the Pi username once authenticate() has succeeded. */
function refreshPiButton() {
  const btn = $('#btn-pi-login');
  if (!btn) return;
  const user = getPiUser();
  if (user) {
    const name = user.username || user.uid || 'Pi';
    btn.textContent = name;
    btn.setAttribute('aria-label', t('pi.loggedInBody', { username: name }));
    btn.classList.add('is-pi-user');
  } else {
    btn.textContent = t('home.piLogin');
    btn.setAttribute('aria-label', t('home.piLogin'));
    btn.classList.remove('is-pi-user');
  }
}

/* ---------- dialogs ---------- */

function showQuotaModal() {
  ui.modal({
    title: t('quota.outTitle'),
    body: [t('quota.outDesc')],
    actions: [
      { label: t('home.piPay'), onClick: onPiPay },
      { label: t('common.close') }
    ]
  });
}

function showLangModal() {
  ui.modal({
    title: t('common.lang'),
    actions: SUPPORTED.map(function (code) {
      return {
        label: LABELS[code],
        active: code === getLang(),
        onClick: function () { setLang(code); }
      };
    })
  });
}

/* ---------- Pi sign-in (payments stay gated) ---------- */

let piBusy = false;

function piFailureKey(code) {
  if (code === 'SDK_UNAVAILABLE') return 'pi.sdkMissing';
  if (code === 'NOT_IN_PI_BROWSER') return 'pi.unavailable';
  if (code === 'AUTH_CANCELLED') return 'pi.authCancelled';
  return 'pi.authFailed';
}

async function onPiLogin() {
  if (piBusy) return;
  const existing = getPiUser();
  if (existing) {
    const name = existing.username || existing.uid || 'Pi';
    ui.modal({
      title: t('pi.loggedInTitle'),
      body: [t('pi.loggedInBody', { username: name })],
      actions: [
        {
          label: t('pi.logout'),
          onClick: function () {
            piLogout();
            refreshPiButton();
            ui.toast(t('pi.loggedOut'));
          }
        },
        { label: t('common.close') }
      ]
    });
    return;
  }

  const btn = $('#btn-pi-login');
  piBusy = true;
  if (btn) btn.disabled = true;
  try {
    const result = await piLogin();
    refreshPiButton();
    if (result.ok && result.user) {
      const name = result.user.username || result.user.uid || 'Pi';
      ui.modal({
        title: t('pi.loggedInTitle'),
        body: [t('pi.loggedInBody', { username: name })],
        actions: [{ label: t('common.close') }]
      });
      return;
    }
    ui.modal({
      title: t('pi.loginTitle'),
      body: [t(piFailureKey(result.code))],
      actions: [{ label: t('common.close') }]
    });
  } finally {
    piBusy = false;
    if (btn) btn.disabled = false;
  }
}

async function onPiPay() {
  await piPayment();
  ui.modal({
    title: t('pi.payTitle'),
    body: [t('pi.payBlocked'), t('pi.payDesc')],
    actions: [{ label: t('common.close') }]
  });
}

/* ---------- sound / fullscreen ---------- */

function toggleSound() {
  store.soundOn = !store.soundOn;
  setMuted(!store.soundOn);
  refreshSoundButton();
  ui.toast(t(store.soundOn ? 'toast.soundOn' : 'toast.soundOff'));
  if (store.soundOn) sfx.tap();
}

function requestFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  const lock = function () {
    try {
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(function () {});
    } catch (e) { /* not supported */ }
  };
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    if (p && p.then) p.then(lock, function () {
      const p2 = req.call(el);
      if (p2 && p2.catch) p2.catch(function () {});
    });
  } catch (e) { /* ignore */ }
}

function toggleFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) exit.call(document);
    return;
  }
  if (!(el.requestFullscreen || el.webkitRequestFullscreen)) {
    ui.toast(t('toast.fullscreenUnsupported'));
    return;
  }
  requestFullscreen();
}

/* ---------- wiring ---------- */

function bind() {
  $('#btn-start').addEventListener('click', function () {
    unlockAudio();
    sfx.tap();
    requestFullscreen();
    go('walk', { auto: true });
  });
  $('#btn-skip-intro').addEventListener('click', function () {
    unlockAudio();
    sfx.tap();
    requestFullscreen();
    go('photo');
  });
  $('#btn-walk-skip').addEventListener('click', function () {
    sfx.tap();
    go('photo');
  });
  $('#btn-view-toggle').addEventListener('click', function () {
    unlockAudio();
    scenes.intro.toggleViewPerson();
  });
  $('#btn-sit').addEventListener('click', function () { scenes.intro.sit(); });
  $('#btn-photo-next').addEventListener('click', function () {
    photo.commit();
    sfx.tap();
    go('name');
  });
  $('#btn-back').addEventListener('click', function () { go('home'); });
  $('#btn-name-back').addEventListener('click', function () { go('photo'); });
  $('#btn-name-next').addEventListener('click', function () {
    store.saveName($('#name-input').value);
    sfx.tap();
    go('invite');
  });
  $('#btn-name-clear').addEventListener('click', function () {
    store.clearName();
    $('#name-input').value = '';
    ui.toast(t('name.cleared'));
  });
  $('#name-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('#btn-name-next').click();
    }
  });
  $('#btn-invite-start').addEventListener('click', function () { sfx.tap(); go('slap'); });
  $('#btn-to-blocks').addEventListener('click', function () { sfx.tap(); go('blocks'); });
  $('#btn-throw').addEventListener('click', function () { scenes.blocks.throwBlocks(); });
  $('#btn-again').addEventListener('click', function () {
    if (store.quota <= 0) {
      showQuotaModal();
      return;
    }
    sfx.tap();
    go('photo');
  });
  $('#btn-result-home').addEventListener('click', function () { go('home'); });
  $('#btn-pi-login').addEventListener('click', onPiLogin);
  $('#btn-pi-pay').addEventListener('click', onPiPay);
  $('#btn-result-pay').addEventListener('click', onPiPay);
  $('#btn-dev-reset').addEventListener('click', function () {
    store.resetQuota();
    refreshHome();
    ui.toast(t('toast.reset'));
  });
  // Home disclaimer: tap 5 times quickly to refill free rounds (hidden reset).
  (function () {
    const el = $('#disclaimer-tap');
    if (!el) return;
    let taps = 0;
    let timer = 0;
    el.addEventListener('click', function () {
      clearTimeout(timer);
      taps += 1;
      if (taps >= 5) {
        taps = 0;
        store.resetQuota();
        refreshHome();
        ui.toast(t('toast.reset'));
        return;
      }
      timer = setTimeout(function () { taps = 0; }, 1600);
    });
  })();
  $('#btn-lang').addEventListener('click', showLangModal);
  $('#btn-sound').addEventListener('click', toggleSound);
  $('#btn-fs').addEventListener('click', toggleFullscreen);
  $('#modal').addEventListener('click', function (e) {
    if (e.target === e.currentTarget) ui.closeModal();
  });

  // The 3D opening draws on its own canvas, so both stages take the same pointer input.
  [$('#stage'), $('#stage3d')].forEach(function (stage) {
    stage.addEventListener('pointerdown', function (e) {
      unlockAudio();
      if (scene && scene.pointerDown) {
        e.preventDefault();
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        scene.pointerDown(e.clientX, e.clientY, e.pointerId);
      }
    });
    stage.addEventListener('pointermove', function (e) {
      if (scene && scene.pointerMove) scene.pointerMove(e.clientX, e.clientY, e.pointerId);
    });
    const pointerEnd = function (e) {
      if (scene && scene.pointerUp) scene.pointerUp(e.clientX, e.clientY, e.pointerId);
    };
    stage.addEventListener('pointerup', pointerEnd);
    stage.addEventListener('pointercancel', pointerEnd);
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });

  // iOS only unlocks audio on certain events; listen to all the likely ones.
  ['pointerdown', 'pointerup', 'touchend', 'click'].forEach(function (ev) {
    window.addEventListener(ev, unlockAudio, { passive: true });
  });
  // Block pinch-zoom of the page itself (the photo crop handles its own pinch).
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
}

/* ---------- render loop ---------- */

let last = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  try {
    const sc = scene;
    if (sc && sc.is3d) {
      // The voxel opening renders itself with WebGL and hides the 2D stage.
      sc.update(dt);
    } else {
      const ctx = view.ctx;
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      bg.update(dt);
      bg.draw(ctx, view.w, view.h);
      // A scene may hand over to the next step while updating (sitting ends by going to the photo step),
      // so keep a local reference and only draw it if it is still the current one.
      if (sc) {
        sc.update(dt);
        if (scene === sc) sc.draw(ctx, view.w, view.h);
      }
    }
  } catch (err) {
    // Never let one bad frame stop the loop; report it once so it still shows up in the console.
    if (!frame.reported) {
      frame.reported = true;
      console.error(err);
    }
  }
  requestAnimationFrame(frame);
}

/* ---------- boot ---------- */

async function boot() {
  scenes.intro = createIntroScene(app);
  scenes.invite = createInviteScene(app);
  scenes.slap = createSlapScene(app);
  scenes.blocks = createBlocksScene(app);
  photo = initPhotoStage(app);
  app.photo = photo;

  setMuted(!store.soundOn);
  refreshSoundButton();
  bind();

  if (new URLSearchParams(location.search).has('dev')) $('#btn-dev-reset').hidden = false;

  await setLang(detectLang());
  onLangChange(function () {
    ui.renderGuide(false);
    refreshHome();
    ui.refreshHit(false);
    refreshResult();
    refreshPiButton();
    fitTitle();
  });
  refreshPiButton();
  window.addEventListener('resize', fitTitle);

  onIncompletePayment(function () {
    ui.toast(t('pi.incomplete'));
  });

  go('home');
  requestAnimationFrame(frame);
  registerServiceWorker();

  // SDK init must not block the ritual if Pi Browser is absent.
  piInit();

  // Debug handle for the console and automated tests.
  app.getPiUser = getPiUser;
  app.piSession = piSession;
  window.dxr = app;
}

boot();
