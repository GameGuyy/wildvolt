// Keeps progress and settings on this phone, and packs them into one line that a person can copy to another.
// What progress is, a section decides; the settings here are the ones that every game has.

import { TUNES, cleanTune, packTune, unpackTune } from '../ui/tune.mjs';
import { hashText } from './gl.js';

const FLAGS = ['sound', 'music', 'vibration', 'calm'];
const HEAD = 'WVR';

/** `tune`: what was chosen on the Tune card, see core/ui/tune.mjs. */
export const SETTINGS = { sound: true, music: true, vibration: true, calm: false, tune: {} };
/** What starts off where the game gives it the volume 0. */
const HEARD = ['sound', 'music'];
/** Those of a new player. `chosen`: what of HEARD the player turned on or off; until then the game decides. */
export const newSettings = (game) => ({ ...SETTINGS, ...Object.fromEntries(HEARD.map((key) => [key, game[key]?.volume !== 0])), chosen: {} });

/** A short name for a level, so that its result stays when others move round it. */
export const keyOf = (name) => hashText(name).toString(36).slice(0, 5);
const check = (text) => hashText(text).toString(36).padStart(7, '0').slice(-6);

/** A stored number as a whole one from 0 to `most`. */
export const whole = (v, most) => (Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : 0);

/** Copies the settings that make sense from what was stored into new ones. `steers`: the section's ways to steer, the usual one first. */
export function takeSettings(into, stored, steers = []) {
  for (const flag of FLAGS) {
    // Before `chosen` was stored, what is off had been turned off.
    const on = !HEARD.includes(flag) ? stored[flag] : stored.chosen ? stored.chosen[flag] : stored[flag] === false ? false : undefined;
    if (typeof on !== 'boolean') continue;
    into[flag] = on;
    if (HEARD.includes(flag)) into.chosen[flag] = on;
  }
  into.tune = cleanTune(stored.tune, steers);
}

/**
 * The settings as a whole number of up to five signs in base 36, and back: the switches, the way to steer in two bits
 * (0 not chosen, 3 the usual one), the Tune card, and over it which of HEARD the player turned on. Of these only what the
 * player turned off is off in the switches, as in the lines from before.
 */
export function packSettings({ tune, chosen, ...settings }, steers = []) {
  const steer = steers.indexOf(tune.steer);
  const on = (flag) => (HEARD.includes(flag) ? chosen[flag] !== false : settings[flag]);
  const bits = (list, yes) => list.reduce((sum, flag, i) => sum + (yes(flag) ? 1 << i : 0), 0);
  return bits(FLAGS, on) + (steer < 0 ? 0 : steer || 3) * 16 + (packTune(tune) + bits(HEARD, (flag) => chosen[flag]) * TUNES) * 64;
}
export function unpackSettings(n, steers = []) {
  const steer = (n >> 4) & 3;
  const more = Math.floor((n >> 6) / TUNES);
  const flags = Object.fromEntries(FLAGS.map((flag, i) => [flag, Boolean(n & (1 << i))]));
  const chosen = Object.fromEntries(HEARD.map((key, i) => [key, flags[key] ? more & (1 << i) ? true : undefined : false]));
  return { ...flags, chosen, tune: { ...unpackTune((n >> 6) % TUNES), ...(steer ? { steer: steers[steer % 3] } : {}) } };
}

/** Joins parts into a line that shows when any of it is wrong or from another game. */
export function sealLine(parts, gameId) {
  const body = [HEAD, ...parts].join('-');
  return `${body}-${check(`${gameId}|${body}`)}`;
}

/** The parts of a line, or null. `shape` is a pattern with a group for each part. */
export function openLine(line, gameId, shape) {
  const text = String(line).replace(/\s+/g, '');
  const match = new RegExp(`^(${HEAD}-${shape})-([0-9a-z]{6})$`).exec(text);
  if (!match || check(`${gameId}|${match[1]}`) !== match.at(-1)) return null;
  return match.slice(2, -1);
}

/** Reads and writes the phone's own store, or the app's when the game is in one. */
export class Store {
  constructor(gameId) {
    this.key = `wvr.${gameId}`;
    this.shell = window.WildvoltShell ?? null;
    this.state = 'new';
  }

  load() {
    let text = null;
    try { text = this.shell ? this.shell.load() : localStorage.getItem(this.key); } catch { this.state = 'blocked'; return null; }
    if (!text) return null;
    try {
      const data = JSON.parse(text);
      this.state = 'kept';
      return data;
    } catch { return null; }
  }

  save(progress) {
    const text = JSON.stringify(progress);
    try {
      if (this.shell) this.shell.save(text);
      else {
        localStorage.setItem(this.key, text);
        if (localStorage.getItem(this.key) !== text) throw new Error('not kept');
      }
      if (this.state === 'blocked') this.state = 'new';
    } catch { this.state = 'blocked'; }
    return this.state !== 'blocked';
  }
}
