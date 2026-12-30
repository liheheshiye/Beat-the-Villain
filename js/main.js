/**
 * App bootstrap and step controller.
 * Flow: home -> walk -> photo -> name -> invite -> slap -> rite -> blocks -> result -> home
 * The opening walk can be skipped: it goes straight from home to photo.
 */
import { STEPS } from './config.js';
import { store } from './store.js';
import { t, setLang, getLang, detectLang, onLangChange, SUPPORTED, LABELS } from './i18n.js';
import { unlockAudio, setMuted, sfx } from './audio.js';
import { ui } from './ui.js';
import { setupCanvas } from './gfx/canvas.js';
import { createBackground } from './gfx/background.js';
import { createIntroScene } from './scenes/intro3d.js?v=34';
import { createInviteScene } from './scenes/invite.js?v=47';
import { createSlapScene } from './scenes/slap.js?v=72';
import { createRiteScene } from './scenes/rite.js?v=68';
import { createBlocksScene } from './scenes/blocks.js?v=34';
import { riteSpritesReady, inviteSpritesReady } from './gfx/draw.js?v=72';
import { initPhotoStage } from './photo.js?v=72';
import { piInit, piLogin, piLogout, piPayment, piIncensePayout, piBackendToken, getPiUser, onIncompletePayment, piSession } from './pi.js';
import { registerServiceWorker } from './pwa.js';
import { incenseStatus, claimIncense, markIncensePayoutClaimed } from './incense.js';
import { captureInviteFromUrl, myInviteCode, pendingRef, clearPendingRef } from './invite.js';
import { shareResultCard } from './share-card.js';
import { loadPlaza, postPlaza, cheerPlaza, registerInvite, claimInvite, plazaAccessToken } from './plaza.js?v=69';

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
    maybeClaimInvite();
  } else if (step === 'plaza') {
    refreshPlaza();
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
  const incense = incenseStatus();
  const line = $('#incense-line');
  if (line) {
    line.textContent = incense.claimed
      ? t('incense.done', { n: incense.streak })
      : t('incense.ready', { n: Math.max(1, incense.streak + 1) });
  }
  const btn = $('#btn-incense');
  if (btn) {
    btn.disabled = !incense.canClaim && !incense.canPayout;
    btn.textContent = incense.canPayout && !incense.canClaim
      ? t('incense.payout')
      : (incense.canClaim ? t('incense.claim') : t('incense.claimed'));
  }
}

function refreshResult() {
  $('#result-stats').textContent = t('result.stats', { hits: store.hits, throws: store.throws });
  const inviteEl = $('#result-invite');
  if (inviteEl) inviteEl.textContent = t('share.inviteLabel') + ' ' + myInviteCode();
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

function showAboutModal() {
  ui.modal({
    title: t('about.title'),
    body: [t('about.p1'), t('about.p2'), t('about.p3')],
    actions: [{ label: t('common.close') }]
  });
}

function showPrivacyModal() {
  ui.modal({
    title: t('privacy.title'),
    body: [t('privacy.p1'), t('privacy.p2'), t('privacy.p3')],
    actions: [{ label: t('common.close') }]
  });
}

/* ---------- Pi sign-in and paid rounds (1 Pi → 3 rounds) ---------- */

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
      syncInviteCode();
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

function piPayMessage(code) {
  if (code === 'NOT_SIGNED_IN') return 'pi.payNeedLogin';
  if (code === 'NOT_IN_PI_BROWSER' || code === 'SDK_UNAVAILABLE') return 'pi.unavailable';
  if (code === 'PAY_CANCELLED') return 'pi.payCancelled';
  if (code === 'SERVER_MISCONFIGURED') return 'pi.payBlocked';
  return 'pi.payFailed';
}

async function onPiPay() {
  if (piBusy) return;
  if (!getPiUser()) {
    ui.modal({
      title: t('pi.payTitle'),
      body: [t('pi.payNeedLogin'), t('pi.payDesc')],
      actions: [{ label: t('common.close') }]
    });
    return;
  }
  piBusy = true;
  try {
    const result = await piPayment();
    if (result.ok) {
      if (result.rounds > 0) store.addQuota(result.rounds);
      refreshHome();
      ui.toast(result.rounds > 0 ? t('pi.payOk', { n: result.rounds }) : t('pi.payAlready'));
      return;
    }
    ui.modal({
      title: t('pi.payTitle'),
      body: [t(piPayMessage(result.code))],
      actions: [{ label: t('common.close') }]
    });
  } finally {
    piBusy = false;
  }
}

async function onIncense() {
  const st = incenseStatus();
  if (st.canClaim) {
    const r = claimIncense();
    refreshHome();
    if (r.ok) {
      ui.toast(r.skinUnlocked ? t('incense.skin') : t('incense.ok', { n: r.streak }));
    }
    return;
  }
  if (!st.canPayout) return;
  if (!getPiUser()) {
    ui.modal({
      title: t('incense.payoutTitle'),
      body: [t('pi.payNeedLogin')],
      actions: [{ label: t('common.close') }]
    });
    return;
  }
  if (piBusy) return;
  piBusy = true;
  try {
    const result = await piIncensePayout();
    if (result.ok) {
      markIncensePayoutClaimed();
      refreshHome();
      ui.toast(result.already ? t('incense.payoutAlready') : t('incense.payoutOk', { n: result.amount }));
      return;
    }
    ui.modal({
      title: t('incense.payoutTitle'),
      body: [t(result.code === 'PAYOUT_UNCONFIGURED' ? 'incense.payoutBlocked' : 'incense.payoutFailed')],
      actions: [{ label: t('common.close') }]
    });
  } finally {
    piBusy = false;
  }
}

async function onShareResult() {
  const result = await shareResultCard({ hits: store.hits, throws: store.throws });
  if (result.ok) ui.toast(result.mode === 'share' ? t('share.ok') : t('share.saved'));
  else if (result.code !== 'CANCELLED') ui.toast(t('share.fail'));
}

async function syncInviteCode() {
  const token = piBackendToken();
  if (!token) return;
  try { await registerInvite(myInviteCode(), token); } catch (e) { /* ignore */ }
  try {
    const reward = await fetch('/api/plaza', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'claim-reward', accessToken: token })
    }).then(function (res) { return res.json(); });
    if (reward && reward.ok && (reward.rounds | 0) > 0) {
      store.addQuota(reward.rounds | 0);
      refreshHome();
      ui.toast(t('share.reward', { n: reward.rounds | 0 }));
    }
  } catch (e) { /* ignore */ }
}

async function maybeClaimInvite() {
  const ref = pendingRef();
  const token = piBackendToken();
  if (!ref || !token) return;
  try {
    const data = await claimInvite(ref, token);
    if (data && data.ok) {
      clearPendingRef();
      if ((data.rounds | 0) > 0) {
        store.addQuota(data.rounds | 0);
        refreshHome();
        ui.toast(t('share.inviteBonus', { n: data.rounds | 0 }));
      }
    }
  } catch (e) { /* ignore */ }
}

function renderPlazaPosts(posts) {
  const list = $('#plaza-list');
  if (!list) return;
  list.innerHTML = '';
  if (!posts.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = t('plaza.empty');
    list.appendChild(empty);
    return;
  }
  posts.forEach(function (post) {
    const row = document.createElement('article');
    row.className = 'plaza-post';
    const meta = document.createElement('div');
    meta.className = 'plaza-meta';
    meta.textContent = (post.name || '…') + ' · ' + t('plaza.cheers', { n: post.cheers | 0 });
    const body = document.createElement('p');
    body.className = 'plaza-text';
    body.textContent = post.text || '';
    const cheer = document.createElement('button');
    cheer.type = 'button';
    cheer.className = 'btn btn--link btn--inline';
    cheer.textContent = t('plaza.cheer');
    cheer.addEventListener('click', async function () {
      const data = await cheerPlaza(post.id, plazaAuthToken());
      if (data && data.ok) {
        meta.textContent = (post.name || '…') + ' · ' + t('plaza.cheers', { n: data.cheers != null ? data.cheers : ((post.cheers | 0) + 1) });
        ui.toast(data.already ? t('plaza.cheerAlready') : t('plaza.cheerOk'));
      } else ui.toast(t('plaza.fail'));
    });
    row.appendChild(meta);
    row.appendChild(body);
    row.appendChild(cheer);
    list.appendChild(row);
  });
}

function plazaAuthToken() {
  return plazaAccessToken(piBackendToken());
}

function refreshPlazaGuestHint() {
  const el = $('#plaza-guest');
  if (!el) return;
  el.hidden = !!piBackendToken();
}

async function refreshPlaza() {
  ui.setGuide('');
  refreshPlazaGuestHint();
  const data = await loadPlaza();
  renderPlazaPosts(data.posts || []);
  if (!data.ok) ui.toast(t('plaza.fail'));
}

async function onPlazaPost() {
  const input = $('#plaza-input');
  const text = input ? input.value : '';
  const data = await postPlaza(text, plazaAuthToken());
  if (data && data.ok) {
    if (input) input.value = '';
    ui.toast(t('plaza.posted'));
    refreshPlaza();
  } else if (data && data.code === 'RATE') ui.toast(t('plaza.rate'));
  else ui.toast(t('plaza.fail'));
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
    go('photo');
  });
  $('#btn-walk-skip').addEventListener('click', function () {
    unlockAudio();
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
  $('#btn-to-rite').addEventListener('click', function () { sfx.tap(); go('rite'); });
  $('#btn-rite-next').addEventListener('click', function () { sfx.tap(); go('blocks'); });
  $('#btn-throw').addEventListener('click', function () { scenes.blocks.throwBlocks(); });
  $('#btn-about').addEventListener('click', showAboutModal);
  $('#btn-privacy').addEventListener('click', showPrivacyModal);
  $('#btn-again').addEventListener('click', function () {
    if (store.quota <= 0) {
      showQuotaModal();
      return;
    }
    sfx.tap();
    go('photo');
  });
  $('#btn-result-home').addEventListener('click', function () { go('home'); });
  $('#btn-share').addEventListener('click', function () { onShareResult(); });
  $('#btn-incense').addEventListener('click', function () { onIncense(); });
  $('#btn-plaza').addEventListener('click', function () { sfx.tap(); go('plaza'); });
  $('#btn-plaza-home').addEventListener('click', function () { go('home'); });
  $('#btn-plaza-post').addEventListener('click', function () { onPlazaPost(); });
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
  scenes.rite = createRiteScene(app);
  scenes.blocks = createBlocksScene(app);
  photo = initPhotoStage(app);
  app.photo = photo;

  setMuted(!store.soundOn);
  refreshSoundButton();
  bind();

  if (new URLSearchParams(location.search).has('dev')) $('#btn-dev-reset').hidden = false;
  captureInviteFromUrl();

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
  refreshHome();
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
  app.riteSpritesReady = riteSpritesReady;
  app.inviteSpritesReady = inviteSpritesReady;
  app.piSession = piSession;
  window.dxr = app;
}

boot();
