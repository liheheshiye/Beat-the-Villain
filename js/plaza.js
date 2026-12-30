/**
 * Stress plaza: short anonymous vent posts + cheer counts.
 * Logged-in Pi users send an access token. Everyone else uses a local guest id.
 * If /api/plaza is missing (static preview), posts stay on this device.
 */

const GUEST_KEY = 'dxr.plazaGuest';
const LOCAL_KEY = 'dxr.plazaLocal';
const MAX_POSTS = 40;
const MAX_TEXT = 40;
const BLOCK = /(https?:\/\/|www\.|脚本|操|妈逼|傻逼|色情|赌博)/i;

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

function guestId() {
  let id = '';
  try { id = localStorage.getItem(GUEST_KEY) || ''; } catch (e) { id = ''; }
  if (!/^[a-z0-9]{12,24}$/.test(id)) {
    id = (Math.random().toString(36).slice(2, 12) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 16);
    if (id.length < 12) id = (id + 'guestplaza0001').slice(0, 16);
    try { localStorage.setItem(GUEST_KEY, id); } catch (e) { /* ignore */ }
  }
  return id;
}

export function guestAccessToken() {
  return 'guest:' + guestId();
}

export function plazaAccessToken(piToken) {
  return piToken || guestAccessToken();
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function cleanText(raw) {
  let text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
  if (!text) return '';
  if (BLOCK.test(text)) return '';
  return text;
}

function seedPosts() {
  return [
    { id: 'seed-overtime', text: '今天把加班气打散', name: '阿***', cheers: 7, at: Date.now() - 3600000 },
    { id: 'seed-commute', text: '地铁挤到想拍小人', name: '游***', cheers: 4, at: Date.now() - 1800000 },
    { id: 'seed-luck', text: '霉运退散，今晚早睡', name: '林***', cheers: 11, at: Date.now() - 600000 }
  ];
}

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    if (raw && Array.isArray(raw.posts)) return raw;
  } catch (e) { /* ignore */ }
  const fresh = { posts: seedPosts(), day: today(), postsToday: 0, cheers: {} };
  writeLocal(fresh);
  return fresh;
}

function writeLocal(data) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}

function localLoad() {
  const data = readLocal();
  return { ok: true, local: true, posts: data.posts.slice(0, MAX_POSTS) };
}

function localPost(text) {
  const cleaned = cleanText(text);
  if (!cleaned) return { ok: false, code: 'BAD_TEXT' };
  const data = readLocal();
  if (data.day !== today()) {
    data.day = today();
    data.postsToday = 0;
    data.cheers = {};
  }
  if ((data.postsToday | 0) >= 5) return { ok: false, code: 'RATE' };
  data.postsToday = (data.postsToday | 0) + 1;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  data.posts.unshift({
    id: id,
    text: cleaned,
    name: '游客' + guestId().slice(-2),
    cheers: 0,
    at: Date.now()
  });
  data.posts = data.posts.slice(0, MAX_POSTS);
  writeLocal(data);
  return { ok: true, id: id, local: true };
}

function localCheer(id) {
  if (!id) return { ok: false, code: 'BAD_ID' };
  const data = readLocal();
  if (data.day !== today()) {
    data.day = today();
    data.postsToday = 0;
    data.cheers = {};
  }
  data.cheers = data.cheers || {};
  const post = data.posts.find(function (item) { return item && item.id === id; });
  if (!post) return { ok: false, code: 'NOT_FOUND' };
  if (data.cheers[id]) return { ok: true, already: true, cheers: post.cheers | 0, local: true };
  data.cheers[id] = true;
  post.cheers = (post.cheers | 0) + 1;
  writeLocal(data);
  return { ok: true, cheers: post.cheers, local: true };
}

function apiFailed(data) {
  return !data || data.ok !== true;
}

export function loadPlaza() {
  return api('/api/plaza').then(function (data) {
    if (!apiFailed(data) && Array.isArray(data.posts)) {
      return { ok: true, posts: data.posts };
    }
    return localLoad();
  }).catch(function () {
    return localLoad();
  });
}

export function postPlaza(text, accessToken) {
  return api('/api/plaza', {
    action: 'post',
    text: text,
    accessToken: plazaAccessToken(accessToken)
  }).then(function (data) {
    if (data && data.ok) return data;
    if (data && data.code === 'RATE') return data;
    return localPost(text);
  }).catch(function () {
    return localPost(text);
  });
}

export function cheerPlaza(id, accessToken) {
  return api('/api/plaza', {
    action: 'cheer',
    id: id,
    accessToken: plazaAccessToken(accessToken)
  }).then(function (data) {
    if (data && data.ok) return data;
    return localCheer(id);
  }).catch(function () {
    return localCheer(id);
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
