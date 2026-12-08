/**
 * i18n: loads locale JSON dictionaries and applies them to the DOM.
 * Locales live in /i18n/<lang>.json as flat "key": "text" maps with {var} placeholders.
 */
import { STORAGE_KEYS } from './config.js';

export const SUPPORTED = ['en', 'zh-Hans', 'zh-Hant', 'es'];
export const LABELS = { 'en': 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', 'es': 'Español' };

const FALLBACK = 'en';
const listeners = new Set();
let current = FALLBACK;
let dict = {};
let fallback = {};

function localeUrl(lang) {
  return new URL('../i18n/' + lang + '.json', import.meta.url).href;
}

async function fetchDict(lang) {
  const res = await fetch(localeUrl(lang), { cache: 'no-cache' });
  if (!res.ok) throw new Error('i18n ' + lang + ': HTTP ' + res.status);
  return res.json();
}

/** Saved choice first, then the browser's language list. */
export function detectLang() {
  let saved = null;
  try { saved = localStorage.getItem(STORAGE_KEYS.lang); } catch (e) { /* ignore */ }
  if (saved && SUPPORTED.indexOf(saved) !== -1) return saved;

  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  for (const raw of prefs) {
    const l = String(raw).toLowerCase();
    if (l.indexOf('zh') === 0) {
      const hant = l.indexOf('hant') !== -1 || l.indexOf('tw') !== -1 || l.indexOf('hk') !== -1 || l.indexOf('mo') !== -1;
      return hant ? 'zh-Hant' : 'zh-Hans';
    }
    if (l.indexOf('es') === 0) return 'es';
    if (l.indexOf('en') === 0) return 'en';
  }
  return FALLBACK;
}

export async function setLang(lang) {
  if (SUPPORTED.indexOf(lang) === -1) lang = FALLBACK;
  if (!Object.keys(fallback).length) {
    try { fallback = await fetchDict(FALLBACK); } catch (e) { fallback = {}; }
  }
  try { dict = await fetchDict(lang); } catch (e) { dict = fallback; }
  current = lang;
  try { localStorage.setItem(STORAGE_KEYS.lang, lang); } catch (e) { /* ignore */ }
  document.documentElement.lang = lang;
  applyDom();
  listeners.forEach(function (fn) { fn(lang); });
}

export function getLang() { return current; }

export function onLangChange(fn) {
  listeners.add(fn);
  return function () { listeners.delete(fn); };
}

/** Translate a key, with optional {var} substitutions. Missing keys fall back to English, then to the key itself. */
export function t(key, vars) {
  let s = dict[key];
  if (s === undefined) s = fallback[key];
  if (s === undefined) return key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? vars[k] : m; });
}

/** Fill every [data-i18n*] element under root (document by default). */
export function applyDom(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-i18n]').forEach(function (el) {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  scope.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  scope.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
  if (!root) document.title = t('app.title');
}
