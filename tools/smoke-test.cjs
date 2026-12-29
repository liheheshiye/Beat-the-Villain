/**
 * End-to-end smoke test: plays one full round in headless Chromium with a phone viewport.
 *
 *   python3 -m http.server 8765            # serve the project folder
 *   node tools/smoke-test.cjs [baseUrl] [screenshotDir] [sampleImage]
 *
 * Requires Playwright (npm i -D playwright). Optional: pass a sample picture to test the upload path;
 * without it the default paper figure is used. WebGL is required for the 3D opening (headless Chromium
 * renders it with SwiftShader, so the walk is slower there than on a phone but takes the same seconds).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:8765/';
const SHOTS = process.argv[3] || 'smoke-shots';
const SAMPLE = process.argv[4] || '';
const HITS = 20;

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
  console.log('  ok  ' + msg);
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN'
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = (m.location() && m.location().url) || '';
    // The Pi SDK and the Netlify functions are not part of the offline cache and may be unreachable.
    if (url.indexOf('sdk.minepi.com') !== -1 || url.indexOf('/api/') !== -1 || url.indexOf('/.netlify/') !== -1) return;
    errors.push('console: ' + m.text() + (url ? ' @ ' + url : ''));
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => {
    // The Pi SDK is loaded from minepi.com and is not part of the offline cache.
    if (r.url().indexOf('sdk.minepi.com') !== -1) return;
    errors.push('requestfailed: ' + r.url());
  });

  // Record every haptic request so the slap feedback can be asserted.
  await page.addInitScript(() => {
    window.__vibes = [];
    if (navigator.vibrate) {
      const orig = navigator.vibrate.bind(navigator);
      navigator.vibrate = function (p) { window.__vibes.push(p); try { return orig(p); } catch (e) { return false; } };
    }
  });

  const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
  const quota = () => page.evaluate(() => localStorage.getItem('dxr.quota'));
  const hits = () => page.evaluate(() => window.dxr.store.hits);
  const introState = () => page.evaluate(() => window.dxr.scenes.intro.getState());

  console.log('home / 3D street');
  await page.goto(BASE + '?dev=1');
  await page.waitForSelector('#screen-home.active');
  assert((await page.textContent('#quota')).indexOf('5') !== -1, 'free rounds start at 5');
  let st = await introState();
  assert(st.mode === 'idle' && st.available, 'the voxel street is the title screen (WebGL available)');
  await page.waitForTimeout(900);
  await shot('01-home');
  const stats = await page.evaluate(() => window.dxr.scenes.intro.stats());
  assert(stats && stats.calls < 400 && stats.triangles < 60000, 'scene stays light: ' + stats.calls + ' draw calls, ' + stats.triangles + ' triangles');

  console.log('look around / walk by tapping');
  assert(Math.abs(st.yaw + 0.4) < 0.05, 'the default view is half-side (yaw ' + st.yaw.toFixed(2) + ')');
  const walkX0 = st.x;
  // The home panel covers the lower half, so look for a spot where the street canvas takes the pointer.
  const freeY = await page.evaluate(() => {
    for (const y of [250, 220, 300, 200, 340, 180]) {
      const el = document.elementFromPoint(260, y);
      if (el && el.id === 'stage3d') return y;
    }
    return 0;
  });
  assert(freeY > 0, 'the street canvas takes pointer input on the title screen (y ' + freeY + ')');
  await page.mouse.move(260, freeY);
  await page.mouse.down();
  await page.mouse.move(140, freeY, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  st = await introState();
  assert(Math.abs(st.yaw + 0.4) > 0.2 && st.mode === 'idle', 'dragging turns the camera without leaving the title screen (yaw ' + st.yaw.toFixed(2) + ')');
  await page.touchscreen.tap(195, freeY);
  await page.waitForTimeout(1200);
  st = await introState();
  assert(st.mode === 'idle' && st.dist > 0.8, 'a tap steps along the view without leaving the title screen');
  assert(st.x - walkX0 > 1, 'a tap walks forward along the street (x +' + (st.x - walkX0).toFixed(2) + ')');
  await page.waitForTimeout(500);
  await shot('01b-walk');
  await page.tap('#btn-skip-intro');
  await page.waitForSelector('#screen-photo.active');
  assert(true, 'skip jumps straight to the picture step');
  await page.tap('#btn-back');
  await page.waitForSelector('#screen-home.active');
  st = await introState();
  assert(st.mode === 'idle' && Math.abs(st.dist) < 0.01, 'back returns to the street scene');

  console.log('walk to the stall (auto) and sit down');
  await page.tap('#btn-start');
  await page.waitForSelector('#screen-walk.active');
  await page.waitForSelector('#btn-sit', { state: 'visible', timeout: 40000 });
  st = await introState();
  assert(st.mode === 'arrived' && Math.abs(st.x - st.stallX) < 0.5, 'the walk ends in front of the villain-beating stall');
  await page.waitForTimeout(1200);
  await shot('01c-arrived');
  await page.tap('#btn-sit');
  await page.waitForTimeout(450);
  await shot('01d-sitting');
  await page.waitForSelector('#screen-photo.active', { timeout: 10000 });

  console.log('photo');
  assert(await page.isDisabled('#btn-photo-next'), 'continue is disabled until a picture is chosen');
  if (SAMPLE) {
    await page.setInputFiles('#file-pick', SAMPLE);
    await page.waitForFunction(() => !document.querySelector('#btn-photo-next').disabled);
    const src = await page.evaluate(() => {
      const p = window.dxr.photo;
      return p && p.sourceSize ? p.sourceSize() : null;
    });
    if (src) assert(Math.max(src.w, src.h) <= 1280, 'big upload is squeezed to <= 1280px (' + src.w + 'x' + src.h + ')');
    await page.$eval('#photo-zoom', (el) => { el.value = '1.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    const box = await page.locator('#photo-preview').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2 + 20, { steps: 4 });
    await page.mouse.up();
  } else {
    await page.tap('#btn-default');
  }
  await page.waitForTimeout(200);
  await shot('02-photo');

  console.log('name');
  await page.tap('#btn-photo-next');
  await page.waitForSelector('#screen-name.active');
  await page.fill('#name-input', '张三');
  await page.tap('#btn-name-next');
  assert((await page.evaluate(() => localStorage.getItem('dxr.name'))) === '张三', 'name is kept in localStorage only');

  console.log('invite');
  await page.waitForSelector('#screen-invite.active');
  await page.waitForFunction(() => window.dxr.inviteSpritesReady && window.dxr.inviteSpritesReady(), null, { timeout: 10000 });
  assert(true, 'the invite stickers are decoded');
  assert((await quota()) === '4', 'one free round is consumed when the ritual starts');
  for (let i = 0; i < 3; i++) {
    await page.touchscreen.tap(195, 600);
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('#btn-invite-start', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(700);
  await shot('03-invite');

  console.log('slap');
  await page.tap('#btn-invite-start');
  await page.waitForSelector('#screen-slap.active');
  const size = Math.min(390 * 0.86, 844 - 140 - 118, 520);
  const x0 = (390 - size) / 2;
  const y0 = 118 + (844 - 140 - 118 - size) / 2;
  for (let i = 1; i <= HITS; i++) {
    await page.touchscreen.tap(x0 + 50 + Math.random() * (size - 100), y0 + 50 + Math.random() * (size - 100));
    await page.waitForFunction((n) => window.dxr.store.hits === n, i, { timeout: 3000 });
    if (i % 5 === 0) {
      await page.waitForTimeout(160);
      await shot('04-slap-' + String(i).padStart(2, '0'));
      await page.waitForTimeout(160);
    } else {
      await page.waitForTimeout(300);
    }
  }
  assert((await hits()) === HITS, 'all ' + HITS + ' hits registered');
  const vibes = await page.evaluate(() => window.__vibes.length);
  assert(vibes >= HITS, 'every hit asks for a short haptic tick (' + vibes + ' calls)');
  await page.waitForSelector('#btn-to-rite', { state: 'visible', timeout: 5000 });
  const chantText = await page.textContent('#chant');
  assert(chantText && chantText.length > 0, 'slap chant subtitle is shown');

  console.log('rite');
  await page.tap('#btn-to-rite');
  await page.waitForSelector('#screen-rite.active');
  // tiger (drag the pork, then the torn paper is fed in) → beans (7 taps) → noble (3) → burn (~10 taps)
  await page.waitForFunction(() => window.dxr.riteSpritesReady && window.dxr.riteSpritesReady(), null, { timeout: 10000 });
  assert(true, 'the rite stickers are decoded');
  const ra = await page.evaluate(() => window.dxr.scenes.rite.anchors());
  await page.waitForTimeout(400);
  await shot('05-rite-tiger');
  await page.mouse.move(ra.porkX, ra.porkY);
  await page.mouse.down();
  await page.mouse.move(ra.mouthX, ra.mouthY, { steps: 14 });
  await page.mouse.up();
  await page.waitForFunction(() => window.dxr.scenes.rite.anchors().phase === 'beans', null, { timeout: 10000 });
  for (let i = 0; i < 8; i++) {
    await page.touchscreen.tap(ra.cx + (Math.random() * 60 - 30), ra.cy);
    await page.waitForTimeout(100);
  }
  await shot('05-rite-beans');
  await page.waitForFunction(() => window.dxr.scenes.rite.anchors().phase === 'noble', null, { timeout: 10000 });
  for (let i = 0; i < 3; i++) {
    await page.touchscreen.tap(ra.cx, ra.cy);
    await page.waitForTimeout(450);
  }
  await page.waitForFunction(() => window.dxr.scenes.rite.anchors().phase === 'burn', null, { timeout: 10000 });
  for (let i = 0; i < 12; i++) {
    await page.touchscreen.tap(ra.cx, ra.cy + 20);
    await page.waitForTimeout(90);
  }
  await shot('05-rite-burn');
  await page.waitForSelector('#btn-rite-next', { state: 'visible', timeout: 12000 });
  await shot('05-rite-done');

  console.log('blocks');
  await page.tap('#btn-rite-next');
  await page.waitForSelector('#screen-blocks.active');
  let casts = 0;
  for (; casts < 8; casts++) {
    await page.tap('#btn-throw');
    await page.waitForFunction(() => document.querySelector('#btn-throw').hidden);
    if (casts === 0) {
      await page.waitForTimeout(500);
      await shot('05-blocks-flying');
    }
    await page.waitForFunction(() => !document.querySelector('#btn-throw').hidden || document.querySelector('#screen-result').classList.contains('active'), null, { timeout: 5000 });
    if (await page.isVisible('#screen-result')) break;
    await page.waitForTimeout(900);
    if (casts === 0) await shot('05-blocks-again');
  }
  await page.waitForSelector('#screen-result.active', { timeout: 6000 });
  await page.waitForTimeout(700);
  await shot('06-result');
  const statsText = await page.textContent('#result-stats');
  assert(statsText.indexOf('20') !== -1 && statsText.indexOf(String(casts + 1)) !== -1, 'result stats: ' + statsText);

  console.log('back home / i18n / pi');
  await page.tap('#btn-result-home');
  await page.waitForSelector('#screen-home.active');
  assert((await page.textContent('#quota')).indexOf('4') !== -1, 'home shows 4 rounds left');
  assert((await introState()).mode === 'idle', 'the street scene is back on the title screen');
  await page.tap('#btn-pi-login');
  await page.waitForSelector('#modal:not([hidden])');
  const piTitle = await page.textContent('#modal-title');
  const piBody = await page.textContent('#modal-body');
  assert(piTitle.indexOf('Pi') !== -1, 'Pi Login opens a dialog (' + piTitle + ')');
  assert(piBody.indexOf('Sandbox') !== -1, 'desktop login says to open Pi Browser or the sandbox');
  assert((await page.evaluate(() => window.dxr.getPiUser())) === null, 'no Pi user is stored outside Pi Browser');
  await page.tap('#modal-actions button');
  const quotaBeforePay = await quota();
  await page.tap('#btn-pi-pay');
  await page.waitForSelector('#modal:not([hidden])');
  assert((await page.textContent('#modal-title')).indexOf('Pi') !== -1, 'payment dialog does not pretend to succeed');
  await page.tap('#modal-actions button');
  assert((await quota()) === quotaBeforePay, 'the payment button does not grant rounds');
  for (const [label, title, start] of [['English', 'Beat the Villain', 'Walk to the stall'], ['Español', 'Golpear al Muñeco', 'Ir al puesto'], ['繁體中文', '打小人', '走到檔口']]) {
    await page.tap('#btn-lang');
    await page.tap('#modal-actions button:has-text("' + label + '")');
    await page.waitForFunction((tt) => document.querySelector('.title').textContent === tt, title);
    assert((await page.textContent('#btn-start')) === start, label + ': title "' + title + '", button "' + start + '"');
    if (label === 'English') {
      await page.waitForTimeout(300);
      await shot('07-home-en');
    }
  }

  console.log('offline');
  const swReady = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!(r && r.active); });
  assert(swReady, 'service worker is active');
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('#screen-home.active');
  assert((await page.textContent('#btn-start')).length > 0, 'app reloads from cache while offline');
  await context.setOffline(false);

  console.log('quota exhausted');
  await page.evaluate(() => localStorage.setItem('dxr.quota', '0'));
  await page.reload();
  await page.waitForSelector('#screen-home.active');
  assert(await page.isVisible('#btn-dev-reset'), 'dev reset link is visible with ?dev=1');
  await page.tap('#btn-skip-intro');
  await page.waitForSelector('#screen-photo.active');
  await page.tap('#btn-default');
  await page.tap('#btn-photo-next');
  await page.waitForSelector('#screen-name.active');
  assert((await page.inputValue('#name-input')) === '张三', 'saved name is pre-filled on the next round');
  await page.tap('#btn-name-clear');
  assert((await page.evaluate(() => localStorage.getItem('dxr.name'))) === null, 'clear button removes the name from localStorage');
  await page.tap('#btn-name-next');
  await page.waitForSelector('#modal:not([hidden])');
  assert((await quota()) === '0', 'no round is consumed when none are left');
  await page.tap('#modal-actions button:last-child');
  await page.waitForSelector('#screen-home.active');
  await page.tap('#btn-dev-reset');
  assert((await quota()) === '5', 'dev reset restores 5 rounds');

  console.log('no WebGL');
  const plain = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  await plain.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (String(type).indexOf('webgl') === 0 || type === 'experimental-webgl') return null;
      return orig.call(this, type, ...rest);
    };
  });
  const plainPage = await plain.newPage();
  const plainErrors = [];
  plainPage.on('pageerror', (e) => plainErrors.push('pageerror: ' + e.message));
  await plainPage.goto(BASE + '?dev=1');
  await plainPage.waitForSelector('#screen-home.active');
  assert(!(await plainPage.evaluate(() => window.dxr.scenes.intro.getState().available)), 'the opening reports that WebGL is missing');
  await plainPage.tap('#btn-start');
  await plainPage.waitForSelector('#screen-photo.active', { timeout: 5000 });
  assert(plainErrors.length === 0, 'without WebGL the ritual still starts and nothing crashes' + (plainErrors.length ? ' -> ' + plainErrors.join(' | ') : ''));
  await plain.close();

  assert(errors.length === 0, 'no console/page/network errors' + (errors.length ? ' -> ' + errors.join(' | ') : ''));
  await browser.close();
  console.log('\nSMOKE TEST PASSED');
})().catch((err) => {
  console.error('\n' + err.stack);
  process.exit(1);
});
