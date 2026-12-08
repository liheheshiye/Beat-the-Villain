/**
 * Web Audio sound effects, synthesised on the fly (no audio files).
 * Every sound is a short recipe of filtered noise bursts and decaying oscillators.
 */

let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);

  const len = Math.floor(ctx.sampleRate * 1.5);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Call from a user gesture: browsers keep the context suspended until then. */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(function () {});
}

export function setMuted(value) {
  muted = !!value;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02);
}

function envelope(gainNode, t0, peak, attack, decay) {
  gainNode.gain.setValueAtTime(0.0001, t0);
  gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

function noise(opts) {
  const c = ensure();
  if (!c || muted) return;
  const t0 = c.currentTime + (opts.t || 0);
  const dur = opts.dur || 0.1;
  const attack = opts.attack || 0.002;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = opts.type || 'bandpass';
  filter.frequency.setValueAtTime(opts.freq || 1500, t0);
  filter.Q.value = opts.q || 1;
  if (opts.sweepTo) filter.frequency.exponentialRampToValueAtTime(opts.sweepTo, t0 + dur);
  const g = c.createGain();
  envelope(g, t0, opts.gain || 0.5, attack, dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0, Math.random());
  src.stop(t0 + attack + dur + 0.05);
}

function tone(opts) {
  const c = ensure();
  if (!c || muted) return;
  const t0 = c.currentTime + (opts.t || 0);
  const dur = opts.dur || 0.2;
  const attack = opts.attack || 0.003;
  const osc = c.createOscillator();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  const g = c.createGain();
  envelope(g, t0, opts.gain || 0.3, attack, dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + attack + dur + 0.05);
}

export const sfx = {
  /** Soft UI tick. */
  tap() {
    tone({ freq: 660, dur: 0.06, gain: 0.15, type: 'triangle' });
  },

  /** Air whoosh as the slipper comes down. */
  whoosh() {
    noise({ dur: 0.09, freq: 500, sweepTo: 2200, q: 0.8, gain: 0.18, attack: 0.02 });
  },

  /** Soft footstep while walking to the stall. */
  step() {
    noise({ dur: 0.05, type: 'lowpass', freq: 320, gain: 0.16 });
    tone({ freq: 90, to: 60, dur: 0.05, gain: 0.1 });
  },

  /** Slipper hitting paper: bright slap + low thump. */
  slap(power) {
    const p = power || 1;
    noise({ dur: 0.09, freq: 1700 + Math.random() * 700, q: 0.7, gain: 0.75 * p });
    noise({ dur: 0.03, type: 'highpass', freq: 4000, gain: 0.35 * p });
    tone({ freq: 150, to: 55, dur: 0.14, gain: 0.7 * p });
  },

  /** Paper cracking (stage 1). */
  crack() {
    for (let i = 0; i < 5; i++) {
      noise({ t: i * 0.035 + Math.random() * 0.02, dur: 0.02, type: 'highpass', freq: 2500 + Math.random() * 2500, gain: 0.5 });
    }
    tone({ freq: 900, to: 300, dur: 0.07, gain: 0.2, type: 'sawtooth' });
  },

  /** Paper tearing (stages 2 and 3). */
  tear() {
    for (let i = 0; i < 9; i++) {
      noise({ t: i * 0.03, dur: 0.035, freq: 900 + i * 180, q: 2, gain: 0.4 });
    }
    noise({ dur: 0.3, freq: 600, sweepTo: 2600, q: 1.2, gain: 0.3 });
  },

  /** Paper shattering (stage 4). */
  shatter() {
    noise({ dur: 0.9, type: 'highpass', freq: 1800, gain: 0.6, attack: 0.004 });
    noise({ dur: 0.25, freq: 900, q: 0.6, gain: 0.6 });
    tone({ freq: 110, to: 40, dur: 0.35, gain: 0.7 });
    for (let i = 0; i < 9; i++) {
      tone({ t: 0.03 + i * 0.05 + Math.random() * 0.03, freq: 1500 + Math.random() * 3800, dur: 0.18 + Math.random() * 0.2, gain: 0.12 });
    }
  },

  /** Small bell when an incense stick is lit. */
  bell() {
    tone({ freq: 1046, dur: 1.2, gain: 0.22 });
    tone({ freq: 1568, dur: 0.9, gain: 0.12 });
    tone({ freq: 2093, dur: 0.5, gain: 0.06 });
  },

  /** Gong when the deity arrives. */
  gong() {
    tone({ freq: 98, dur: 2.6, gain: 0.6, attack: 0.01 });
    tone({ freq: 147.5, dur: 2.2, gain: 0.3 });
    tone({ freq: 196.6, dur: 1.8, gain: 0.22 });
    tone({ freq: 392, dur: 1.0, gain: 0.08 });
    noise({ dur: 0.5, type: 'lowpass', freq: 900, gain: 0.25 });
  },

  /** Wooden blocks knocking the table. */
  clack(volume) {
    const v = volume || 1;
    tone({ freq: 820, to: 600, dur: 0.07, gain: 0.45 * v, type: 'triangle' });
    noise({ dur: 0.04, freq: 1300, q: 2, gain: 0.5 * v });
  },

  /** Sacred answer: rising pentatonic chime. */
  success() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach(function (f, i) {
      tone({ t: i * 0.11, freq: f, dur: 0.9, gain: 0.22 });
      tone({ t: i * 0.11, freq: f * 2, dur: 0.4, gain: 0.07 });
    });
  },

  /** Laughing / negative answer: two falling notes. */
  deny() {
    tone({ freq: 392, dur: 0.25, gain: 0.2, type: 'triangle' });
    tone({ t: 0.16, freq: 311, dur: 0.35, gain: 0.2, type: 'triangle' });
  }
};
