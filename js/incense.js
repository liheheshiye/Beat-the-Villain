/**
 * Daily incense: claim 1 round once per local calendar day.
 * Streak of 3 unlocks the gold slipper skin; streak payout is claimed separately.
 */
import { STORAGE_KEYS as K } from './config.js';
import { store } from './store.js';

function todayKey() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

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

export function incenseStatus() {
  const last = get(K.incenseDay, '');
  const streak = Math.max(0, parseInt(get(K.incenseStreak, '0'), 10) || 0);
  const claimed = last === todayKey();
  const skin = get(K.skin, '') === 'gold' ? 'gold' : '';
  const payoutClaimed = get(K.incensePayout, '') === '1';
  return {
    claimed: claimed,
    streak: claimed ? streak : (last === yesterdayKey() ? streak : 0),
    canClaim: !claimed,
    skin: skin,
    canPayout: skin === 'gold' && !payoutClaimed
  };
}

/** Claim today's incense. Returns { ok, streak, skinUnlocked } or { ok:false, code }. */
export function claimIncense() {
  const st = incenseStatus();
  if (!st.canClaim) return { ok: false, code: 'ALREADY' };
  const last = get(K.incenseDay, '');
  let streak = 1;
  if (last === yesterdayKey()) streak = Math.max(1, (parseInt(get(K.incenseStreak, '0'), 10) || 0) + 1);
  set(K.incenseDay, todayKey());
  set(K.incenseStreak, streak);
  store.addQuota(1);
  let skinUnlocked = false;
  if (streak >= 3 && get(K.skin, '') !== 'gold') {
    set(K.skin, 'gold');
    skinUnlocked = true;
  }
  return { ok: true, streak: streak, skinUnlocked: skinUnlocked };
}

export function markIncensePayoutClaimed() {
  set(K.incensePayout, '1');
}

export function slipperSkin() {
  return get(K.skin, '') === 'gold' ? 'gold' : '';
}
