/**
 * Pi Network sign-in.
 *
 * index.html loads https://sdk.minepi.com/pi-sdk.js, which creates window.Pi.
 * piInit() calls Pi.init({ version: '2.0', sandbox: true }). If the script
 * never loads (offline, or not in a browser), init returns without throwing.
 *
 * piLogin() calls Pi.authenticate(['username', 'payments'], onIncompletePaymentFound)
 * only when a Pi host can answer the SDK. Outside Pi Browser / the sandbox the
 * current SDK waits forever on a postMessage with no timeout, so login returns
 * a clear error instead of hanging. The signed-in { uid, username } is kept in
 * memory for the UI. The access token stays in memory too and is never stored
 * or shown; a backend must verify it with the Platform API /me endpoint.
 *
 * Paid rounds: 1 Pi buys 3 rounds. The page calls Pi.createPayment only after
 * sign-in inside Pi Browser / Sandbox. The Netlify function approves and
 * completes the payment with the server API key, then tells this page how
 * many rounds to add. This file never sees the API key and never adds rounds
 * by itself.
 */

export const PI_CONFIG = {
  sandbox: true,
  /** User-to-app price for one pack, in Pi. */
  packPrice: 1,
  /** Rounds granted only after the backend completes that payment. */
  packRounds: 3,
  /** Must match the memo checked by netlify/functions/pi-payment.mjs. */
  memo: 'Beat the Villain - 3 rounds'
};

const SCOPES = ['username', 'payments'];

let user = null;
/** Access token from the last successful authenticate(). Memory only. */
let accessToken = null;
let initState = null;
let incompleteListener = null;
let incompletePayment = null;

function piGlobal() {
  if (typeof window === 'undefined') return null;
  return window.Pi || null;
}

function hostText(value) {
  return /minepi\.com|pinet\.com/i.test(String(value || ''));
}

/**
 * True when Pi Browser or the sandbox shell is around to answer SDK messages.
 * A same-origin iframe does not count: only minepi.com / pinet.com hosts, or
 * the Pi Browser user agent, can complete authenticate().
 */
export function piHostPresent() {
  if (typeof window === 'undefined') return false;
  try {
    const origins = window.location.ancestorOrigins;
    if (origins) {
      for (let i = 0; i < origins.length; i++) {
        if (hostText(origins[i])) return true;
      }
    }
  } catch (e) { /* ancestorOrigins is not on every engine */ }
  if (hostText(document.referrer)) return true;
  return /PiBrowser/i.test(navigator.userAgent || '');
}

function embeddedInParent() {
  try {
    return !!(window.parent && window.parent !== window);
  } catch (e) {
    return true;
  }
}

function errText(err) {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (err.message) return String(err.message);
  return String(err);
}

function onIncompletePaymentFound(payment) {
  const tx = payment && payment.transaction;
  incompletePayment = {
    identifier: payment && payment.identifier ? String(payment.identifier) : '',
    txid: tx && tx.txid ? String(tx.txid) : ''
  };
  // No backend: do not approve, complete, cancel, or grant rounds.
  if (incompleteListener) {
    try { incompleteListener(incompletePayment); } catch (e) { /* UI must not break auth */ }
  }
}

export function onIncompletePayment(fn) {
  incompleteListener = typeof fn === 'function' ? fn : null;
}

export function getIncompletePayment() {
  return incompletePayment ? { identifier: incompletePayment.identifier, txid: incompletePayment.txid } : null;
}

/** Safe to call at startup. Missing SDK is a result, not an exception. */
export function piInit() {
  const Pi = piGlobal();
  if (!Pi || typeof Pi.init !== 'function') {
    initState = { ok: false, code: 'SDK_UNAVAILABLE' };
    return Promise.resolve(initState);
  }
  return Promise.resolve()
    .then(function () {
      return Pi.init({ version: '2.0', sandbox: PI_CONFIG.sandbox === true });
    })
    .then(function () {
      initState = { ok: true };
      return initState;
    })
    .catch(function (err) {
      initState = { ok: false, code: 'INIT_FAILED', message: errText(err) };
      return initState;
    });
}

function fail(code, err) {
  return { ok: false, code: code, message: errText(err) };
}

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    const timer = setTimeout(function () {
      reject(new Error('PI_AUTH_TIMEOUT'));
    }, ms);
    promise.then(function (value) {
      clearTimeout(timer);
      resolve(value);
    }, function (err) {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function rememberAuth(auth) {
  const raw = auth && auth.user ? auth.user : null;
  if (!raw) return null;
  const uid = raw.uid != null ? String(raw.uid) : '';
  const username = raw.username != null ? String(raw.username) : '';
  if (!uid && !username) return null;
  user = { uid: uid, username: username };
  accessToken = auth.accessToken ? String(auth.accessToken) : null;
  return { uid: user.uid, username: user.username };
}

/**
 * Sign in with Pi. Resolves with { ok, user } or { ok: false, code }.
 * Codes: SDK_UNAVAILABLE, NOT_IN_PI_BROWSER, AUTH_CANCELLED, AUTH_FAILED.
 */
export function piLogin() {
  const Pi = piGlobal();
  if (!Pi || typeof Pi.authenticate !== 'function') return Promise.resolve(fail('SDK_UNAVAILABLE'));
  if (!piHostPresent()) return Promise.resolve(fail('NOT_IN_PI_BROWSER'));

  // Top-level Pi Browser builds have no parent frame. The SDK's consent
  // message then never settles, so give up instead of leaving the button stuck.
  const authPromise = Pi.authenticate(SCOPES.slice(), onIncompletePaymentFound);
  const pending = embeddedInParent() ? authPromise : withTimeout(authPromise, 20000);

  return Promise.resolve(pending)
    .then(function (auth) {
      const signedIn = rememberAuth(auth);
      if (!signedIn) return fail('AUTH_FAILED');
      return { ok: true, user: signedIn };
    })
    .catch(function (err) {
      const message = errText(err);
      if (/cancel/i.test(message)) return fail('AUTH_CANCELLED', err);
      if (/PI_AUTH_TIMEOUT|timed out/i.test(message)) return fail('NOT_IN_PI_BROWSER', err);
      return fail('AUTH_FAILED', err);
    });
}

export function piLogout() {
  user = null;
  accessToken = null;
  return Promise.resolve({ ok: true });
}

/** Currently signed-in Pi user ({ uid, username }), or null. No access token. */
export function getPiUser() {
  return user ? { uid: user.uid, username: user.username } : null;
}

/** Whether this page is holding an access token. The token itself is not returned. */
export function piSession() {
  return {
    user: getPiUser(),
    hasAccessToken: typeof accessToken === 'string' && accessToken.length > 0,
    init: initState,
    incomplete: getIncompletePayment()
  };
}

/**
 * Access token for same-origin backend calls only. Do not render or persist.
 * Returns null when signed out.
 */
export function piBackendToken() {
  return typeof accessToken === 'string' && accessToken.length > 0 ? accessToken : null;
}

/** Claim incense A2U payout (0.01 Test Pi) after gold skin unlock. */
export function piIncensePayout() {
  const token = piBackendToken();
  if (!token) return Promise.resolve(fail('NOT_SIGNED_IN'));
  return fetch('/api/pi-payout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'incense', accessToken: token })
  }).then(function (res) {
    return res.json().catch(function () {
      return { ok: false, code: 'BAD_RESPONSE' };
    });
  }).then(function (data) {
    if (!data || !data.ok) return fail((data && data.code) || 'PAYOUT_FAILED');
    return { ok: true, already: !!data.already, amount: data.amount || '0.01' };
  }).catch(function (err) {
    return fail('PAYOUT_FAILED', err);
  });
}

function postPayment(action, fields) {
  return fetch('/api/pi-payment', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: action,
      paymentId: fields.paymentId,
      txid: fields.txid || '',
      accessToken: accessToken
    })
  }).then(function (res) {
    return res.json().catch(function () {
      return { ok: false, code: 'BAD_RESPONSE' };
    });
  });
}

/**
 * Buy one pack (1 Pi → 3 rounds) after the server completes the payment.
 * Resolves with { ok, rounds } or { ok: false, code }. Does not touch quota.
 */
export function piPayment() {
  const Pi = piGlobal();
  if (!Pi || typeof Pi.createPayment !== 'function') return Promise.resolve(fail('SDK_UNAVAILABLE'));
  if (!piHostPresent()) return Promise.resolve(fail('NOT_IN_PI_BROWSER'));
  if (!accessToken || !user) return Promise.resolve(fail('NOT_SIGNED_IN'));

  if (incompletePayment && incompletePayment.identifier && incompletePayment.txid) {
    const pending = incompletePayment;
    return postPayment('complete', { paymentId: pending.identifier, txid: pending.txid }).then(function (data) {
      if (!data || !data.ok) return fail((data && data.code) || 'COMPLETE_FAILED');
      incompletePayment = null;
      return { ok: true, rounds: data.rounds | 0, already: !!data.already };
    }).catch(function (err) {
      return fail('COMPLETE_FAILED', err);
    });
  }

  return new Promise(function (resolve) {
    let settled = false;
    const timer = setTimeout(function () { done(fail('PAY_FAILED')); }, 90000);
    function done(value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    }
    try {
      Pi.createPayment({
        amount: PI_CONFIG.packPrice,
        memo: PI_CONFIG.memo,
        metadata: { product: 'rounds3' }
      }, {
        onReadyForServerApproval: function (paymentId) {
          postPayment('approve', { paymentId: paymentId }).then(function (data) {
            if (!data || !data.ok) done(fail((data && data.code) || 'APPROVE_FAILED'));
          }).catch(function (err) {
            done(fail('APPROVE_FAILED', err));
          });
        },
        onReadyForServerCompletion: function (paymentId, txid) {
          postPayment('complete', { paymentId: paymentId, txid: txid }).then(function (data) {
            if (!data || !data.ok) done(fail((data && data.code) || 'COMPLETE_FAILED'));
            else done({ ok: true, rounds: data.rounds | 0, already: !!data.already });
          }).catch(function (err) {
            done(fail('COMPLETE_FAILED', err));
          });
        },
        onCancel: function () { done(fail('PAY_CANCELLED')); },
        onError: function (err) { done(fail('PAY_FAILED', err)); }
      });
    } catch (err) {
      done(fail('PAY_FAILED', err));
    }
  });
}
