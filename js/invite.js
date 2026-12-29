/**
 * Invite codes for result cards. Codes are local; payouts go through the server.
 */
import { STORAGE_KEYS as K } from './config.js';

function get(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

function set(key, value) {
  try { localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
}

function randomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += alphabet.charAt((Math.random() * alphabet.length) | 0);
  return out;
}

export function myInviteCode() {
  let code = get(K.inviteCode, '');
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    code = randomCode();
    set(K.inviteCode, code);
  }
  return code;
}

export function captureInviteFromUrl() {
  try {
    const u = new URL(window.location.href);
    const ref = String(u.searchParams.get('ref') || '').toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(ref) && ref !== myInviteCode()) {
      set(K.pendingRef, ref);
    }
  } catch (e) { /* ignore */ }
}

export function pendingRef() {
  const ref = String(get(K.pendingRef, '') || '').toUpperCase();
  return /^[A-Z0-9]{6}$/.test(ref) ? ref : '';
}

export function clearPendingRef() {
  try { localStorage.removeItem(K.pendingRef); } catch (e) { /* ignore */ }
}

export function inviteLink() {
  const base = window.location.href.split('?')[0].split('#')[0];
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'ref=' + myInviteCode();
}
