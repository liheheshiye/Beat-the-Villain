/** Small DOM helpers: screens, guide line, step dots, hit counter, modal, toast. */
import { t } from './i18n.js';
import { store } from './store.js';
import { HITS_TO_SHATTER } from './config.js';

function $(sel) { return document.querySelector(sel); }

let guideKey = '';
let guideVars = {};
let toastTimer = 0;
let lastFocus = null;

export const ui = {
  screens: Array.prototype.slice.call(document.querySelectorAll('[data-screen]')),

  showScreen(name) {
    this.screens.forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-screen') === name);
    });
  },

  /** n = 1-based step index, 0 hides the dots. */
  setSteps(n) {
    const list = $('#steps');
    list.hidden = n === 0;
    Array.prototype.forEach.call(list.children, function (li, i) {
      li.classList.toggle('done', i < n - 1);
      li.classList.toggle('current', i === n - 1);
    });
  },

  /** Guide line is stored as a key so it survives a language switch. */
  setGuide(key, vars) {
    guideKey = key || '';
    guideVars = vars || {};
    this.renderGuide(true);
  },

  renderGuide(pulse) {
    const el = $('#guide');
    const text = guideKey ? t(guideKey, guideVars) : '';
    if (el.textContent === text) return;
    el.textContent = text;
    if (pulse) {
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.classList.add('pulse');
    }
  },

  show(id, on) {
    const el = document.getElementById(id);
    if (el) el.hidden = !on;
  },

  refreshHit(bump) {
    const count = $('#hit-count');
    count.textContent = t('slap.count', { n: store.hits, total: HITS_TO_SHATTER });
    $('#hit-fill').style.width = Math.min(100, (store.hits / HITS_TO_SHATTER) * 100) + '%';
    if (bump) {
      count.classList.remove('bump');
      void count.offsetWidth;
      count.classList.add('bump');
    }
  },

  toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
  },

  /** actions: [{ label, onClick?, active? }] */
  modal(opts) {
    lastFocus = document.activeElement;
    $('#modal-title').textContent = opts.title || '';
    const body = $('#modal-body');
    body.textContent = '';
    (opts.body || []).forEach(function (line) {
      const p = document.createElement('p');
      p.textContent = line;
      body.appendChild(p);
    });
    const actions = $('#modal-actions');
    actions.textContent = '';
    (opts.actions || []).forEach(function (a) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn--ghost' + (a.active ? ' is-active' : '');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        ui.closeModal();
        if (a.onClick) a.onClick();
      });
      actions.appendChild(b);
    });
    $('#modal').hidden = false;
    const first = actions.querySelector('button');
    if (first) first.focus();
  },

  closeModal() {
    const modal = $('#modal');
    if (modal.hidden) return;
    modal.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
};
