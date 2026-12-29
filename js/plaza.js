/**
 * Stress plaza: short anonymous vent posts + cheer counts.
 * Auth for write actions uses the in-memory Pi access token.
 */

function api(path, body) {
  const opts = {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    headers: {}
  };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  return fetch(path, opts).then(function (res) {
    return res.json().catch(function () {
      return { ok: false, code: 'BAD_RESPONSE' };
    });
  });
}

export function loadPlaza() {
  return api('/api/plaza').then(function (data) {
    if (!data || !data.ok) return { ok: false, code: (data && data.code) || 'LOAD_FAILED', posts: [] };
    return { ok: true, posts: Array.isArray(data.posts) ? data.posts : [] };
  }).catch(function () {
    return { ok: false, code: 'LOAD_FAILED', posts: [] };
  });
}

export function postPlaza(text, accessToken) {
  return api('/api/plaza', {
    action: 'post',
    text: text,
    accessToken: accessToken
  });
}

export function cheerPlaza(id, accessToken) {
  return api('/api/plaza', {
    action: 'cheer',
    id: id,
    accessToken: accessToken
  });
}

export function registerInvite(code, accessToken) {
  return api('/api/plaza', {
    action: 'register-invite',
    code: code,
    accessToken: accessToken
  });
}

export function claimInvite(ref, accessToken) {
  return api('/api/plaza', {
    action: 'claim-invite',
    ref: ref,
    accessToken: accessToken
  });
}
