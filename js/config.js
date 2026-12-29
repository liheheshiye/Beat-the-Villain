/** Tunable constants shared across modules. */

/** Slaps needed before the paper shatters. */
export const HITS_TO_SHATTER = 20;

/** Slap numbers that trigger a new shatter stage (crack -> tear -> crumble -> shatter). */
export const STAGE_HITS = [5, 10, 15, 20];

/** Free rounds granted on first launch (stored in localStorage afterwards). */
export const FREE_ROUNDS = 5;

/** Offscreen size of the "villain paper" texture, in pixels. */
export const PAPER_PX = 720;

/** Ritual steps shown in the progress bar. */
export const STEPS = ['photo', 'name', 'invite', 'slap', 'rite', 'blocks'];

/** localStorage keys. Nothing else is persisted. */
export const STORAGE_KEYS = {
  lang: 'dxr.lang',
  name: 'dxr.name',
  quota: 'dxr.quota',
  sound: 'dxr.sound',
  incenseDay: 'dxr.incenseDay',
  incenseStreak: 'dxr.incenseStreak',
  incensePayout: 'dxr.incensePayout',
  skin: 'dxr.skin',
  inviteCode: 'dxr.invite',
  pendingRef: 'dxr.ref'
};
