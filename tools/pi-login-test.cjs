/**
 * Pi sign-in checks that do not play the ritual.
 *
 *   python3 -m http.server 8080
 *   node tools/pi-login-test.cjs http://localhost:8080/
 *
 * Requires Playwright. The real SDK is used for the desktop and missing-script
 * cases. A fake window.Pi covers the success path so this does not need the
 * Pi Sandbox or a Developer Portal app.
 */
const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:8080/';

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
  console.log('  ok  ' + msg);
}

const FAKE_SDK = `
  window.__piCreateCalled = false;
  window.Pi = {
    init: function (cfg) {
      window.__piInit = cfg;
      return Promise.resolve();
    },
    authenticate: function (scopes, onIncomplete) {
      window.__piScopes = scopes.slice();
      if (typeof onIncomplete === 'function') {
        onIncomplete({ identifier: 'incomplete-1', amount: 1, transaction: { txid: 'incomplete-tx' } });
      }
      return Promise.resolve({
        accessToken: 'secret-token-do-not-render',
        user: { uid: 'uid-1', username: 'pioneer' }
      });
    },
    createPayment: function () {
      window.__piCreateCalled = true;
      throw new Error('createPayment must not run from the static page');
    }
  };
`;

(async function () {
  const browser = await chromium.launch();

  console.log('desktop browser, real SDK');
  const desktop = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN'
  });
  const page = await desktop.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page.goto(BASE);
  await page.waitForSelector('#screen-home.active');
  assert(await page.evaluate(() => !!(window.Pi && typeof window.Pi.init === 'function')), 'window.Pi exists after the SDK script');
  const quota = () => page.evaluate(() => localStorage.getItem('dxr.quota'));
  await page.tap('#btn-pi-login');
  await page.waitForSelector('#modal:not([hidden])');
  const title = await page.textContent('#modal-title');
  const body = await page.textContent('#modal-body');
  assert(title.indexOf('Pi') !== -1, 'login dialog title mentions Pi (' + title + ')');
  assert(body.indexOf('Sandbox') !== -1, 'dialog tells the player to use Pi Browser or the sandbox');
  assert((await page.evaluate(() => window.dxr.getPiUser())) === null, 'getPiUser() is null');
  assert((await page.evaluate(() => document.body.innerText.indexOf('secret-token'))) === -1, 'no access token on screen');
  await page.tap('#modal-actions button');
  const before = await quota();
  await page.tap('#btn-pi-pay');
  await page.waitForSelector('#modal:not([hidden])');
  await page.tap('#modal-actions button');
  assert((await quota()) === before, 'payment button does not change the free-round quota');
  assert(errors.length === 0, 'desktop login does not throw' + (errors.length ? ' -> ' + errors.join(' | ') : ''));
  await desktop.close();

  console.log('SDK script missing');
  const bare = await browser.newContext({ locale: 'en-US' });
  await bare.route('https://sdk.minepi.com/pi-sdk.js', (route) => route.abort());
  const barePage = await bare.newPage();
  const bareErrors = [];
  barePage.on('pageerror', (e) => bareErrors.push(e.message));
  await barePage.goto(BASE);
  await barePage.waitForSelector('#screen-home.active');
  await barePage.waitForFunction(() => document.querySelector('#btn-pi-login').textContent.indexOf('Pi') !== -1);
  assert((await barePage.evaluate(() => window.Pi)) === undefined, 'missing script leaves window.Pi unset');
  await barePage.click('#btn-pi-login');
  await barePage.waitForSelector('#modal:not([hidden])');
  const missing = await barePage.textContent('#modal-body');
  assert(missing.indexOf('SDK') !== -1, 'missing SDK explains itself (' + missing + ')');
  assert((await barePage.locator('#btn-start').textContent()) === 'Walk to the stall', 'the ritual home screen still renders');
  assert(bareErrors.length === 0, 'missing SDK does not crash the page');
  await bare.close();

  console.log('scripted Pi Browser sign-in');
  const hosted = await browser.newContext({
    locale: 'en-US',
    userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36 PiBrowser/1.9'
  });
  await hosted.route('https://sdk.minepi.com/pi-sdk.js', (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: FAKE_SDK
  }));
  const hostPage = await hosted.newPage();
  const hostErrors = [];
  hostPage.on('pageerror', (e) => hostErrors.push(e.message));
  await hostPage.goto(BASE + '?dev=1');
  await hostPage.waitForSelector('#screen-home.active');
  await hostPage.waitForFunction(() => window.__piInit && window.__piInit.version === '2.0' && window.__piInit.sandbox === true);
  assert(true, 'Pi.init({ version: "2.0", sandbox: true }) ran');
  await hostPage.click('#btn-pi-login');
  await hostPage.waitForFunction(() => document.querySelector('#btn-pi-login').textContent === 'pioneer');
  await hostPage.waitForSelector('#modal:not([hidden])');
  assert((await hostPage.textContent('#modal-title')).indexOf('Pi') !== -1, 'a successful sign-in shows the Pi dialog');
  await hostPage.click('#modal-actions button');
  await hostPage.waitForFunction(() => document.querySelector('#modal').hidden);
  const scopes = await hostPage.evaluate(() => window.__piScopes);
  assert(scopes.join(',') === 'username,payments', 'authenticate requested username and payments');
  const session = await hostPage.evaluate(() => ({
    user: window.dxr.getPiUser(),
    tokenOnPage: document.documentElement.innerHTML.indexOf('secret-token-do-not-render') !== -1,
    stored: Object.keys(localStorage)
  }));
  assert(session.user && session.user.uid === 'uid-1' && session.user.username === 'pioneer', 'getPiUser() returns uid and username');
  assert(session.user.accessToken === undefined, 'getPiUser() does not include the access token');
  assert(session.tokenOnPage === false, 'the access token is not in the DOM');
  const held = await hostPage.evaluate(() => window.dxr.piSession());
  assert(held.hasAccessToken === true && held.incomplete && held.incomplete.identifier === 'incomplete-1', 'token stays in memory and the unfinished payment is recorded');
  assert(held.accessToken === undefined, 'piSession() does not return the token');
  assert(session.stored.every((k) => k.indexOf('token') === -1 && k.indexOf('pi') === -1), 'Pi session is not written to localStorage (' + session.stored.join(',') + ')');
  assert((await hostPage.evaluate(() => window.__piCreateCalled)) === false, 'sign-in did not create a payment');
  const quotaAfterAuth = await hostPage.evaluate(() => localStorage.getItem('dxr.quota'));
  await hostPage.click('#btn-pi-login');
  await hostPage.waitForSelector('#modal:not([hidden])');
  assert((await hostPage.textContent('#modal-title')).indexOf('Pi') !== -1, 'logged-in control opens the account dialog');
  await hostPage.click('#modal-actions button:has-text("Log out")');
  await hostPage.waitForFunction(() => document.querySelector('#btn-pi-login').textContent === 'Pi Login');
  assert((await hostPage.evaluate(() => window.dxr.getPiUser())) === null, 'piLogout() clears the user');
  await hostPage.click('#btn-pi-pay');
  await hostPage.waitForSelector('#modal:not([hidden])');
  await hostPage.click('#modal-actions button');
  assert((await hostPage.evaluate(() => window.__piCreateCalled)) === false, 'pay button does not call Pi.createPayment');
  assert((await hostPage.evaluate(() => localStorage.getItem('dxr.quota'))) === quotaAfterAuth, 'incomplete payment and pay button do not grant rounds');
  assert(hostErrors.length === 0, 'scripted sign-in does not throw' + (hostErrors.length ? ' -> ' + hostErrors.join(' | ') : ''));
  await hosted.close();

  await browser.close();
  console.log('\nPI LOGIN TEST PASSED');
})().catch((err) => {
  console.error('\n' + err.stack);
  process.exit(1);
});
