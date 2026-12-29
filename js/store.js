/** Session state + the few values kept in localStorage (language, name, free rounds, sound). */
import { FREE_ROUNDS, STORAGE_KEYS as K } from './config.js';

function get(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

function set(key, value) {
  try { localStorage.setItem(key, String(value)); } catch (e) { /* private mode: keep in memory only */ }
}

function del(key) {
  try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
}

export const store = {
  /** Cropped 720x720 canvas with the user's picture, or null when using the default paper figure. Never persisted. */
  photo: null,
  /** Slaps landed in the current round. */
  hits: 0,
  /** Block casts in the current round. */
  throws: 0,

  /** Optional name written on the paper. */
  get name() { return get(K.name, '').slice(0, 16); },
  saveName(value) { set(K.name, String(value || '').trim().slice(0, 16)); },
  clearName() { del(K.name); },

  /** Free rounds left. */
  get quota() {
    const v = parseInt(get(K.quota, FREE_ROUNDS), 10);
    return Number.isFinite(v) ? Math.max(0, v) : FREE_ROUNDS;
  },
  set quota(v) { set(K.quota, Math.max(0, v | 0)); },
  consumeRound() {
    if (this.quota <= 0) return false;
    this.quota = this.quota - 1;
    return true;
  },
  /** Add rounds after the payment backend confirms a completed Pi payment. */
  addQuota(n) {
    const add = n | 0;
    if (add <= 0) return this.quota;
    this.quota = this.quota + add;
    return this.quota;
  },
  resetQuota() { this.quota = FREE_ROUNDS; },

  get soundOn() { return get(K.sound, '1') !== '0'; },
  set soundOn(on) { set(K.sound, on ? '1' : '0'); },

  resetRound() { this.hits = 0; this.throws = 0; }
};
