/** Math helpers, easings and haptics. */

export function rand(a, b) {
  if (a === undefined) return Math.random();
  if (b === undefined) return Math.random() * a;
  return a + Math.random() * (b - a);
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function lerp(a, b, k) {
  return a + (b - a) * k;
}

export function easeOutCubic(k) {
  return 1 - Math.pow(1 - k, 3);
}

export function easeOutQuad(k) {
  return 1 - (1 - k) * (1 - k);
}

export function easeInQuad(k) {
  return k * k;
}

export function easeInOutCubic(k) {
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

export function easeOutBack(k) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}

/** True when the Vibration API exists (mostly Android Chrome; not iOS Safari). */
export function hapticsAvailable() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** Haptic tick where supported; a no-op elsewhere. */
export function buzz(pattern) {
  try {
    if (hapticsAvailable()) navigator.vibrate(pattern);
  } catch (e) { /* ignore */ }
}

/**
 * Slap wind-up then impact in one vibrate() call so mobile browsers still honor
 * it (they often block vibrate() fired only from requestAnimationFrame).
 * pauseMs should match the slipper swing-down time before impact.
 */
export function buzzSlapImpact(pauseMs, impactMs) {
  const lead = 10;
  const gap = Math.max(12, Math.round(pauseMs) - lead);
  const hit = Math.max(16, Math.round(impactMs));
  buzz([lead, gap, hit]);
}
