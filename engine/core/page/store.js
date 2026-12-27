// Keeps progress and settings on this phone, and packs them into one line that a person can copy to another.
// What progress is, a section decides; the settings here are the ones that every game has.

import { hashText } from './gl.js';

const FLAGS = ['sound', 'music', 'vibration', 'calm'];
const HEAD = 'WVR';

export const SETTINGS = { sound: true, music: true, vibration: true, calm: false };

/** A short name for a level, so that its result stays when others move round it. */
export const keyOf = (name) => hashText(name).toString(36).slice(0, 5);
const check = (text) => hashText(text).toString(36).padStart(7, '0').slice(-6);

/** A stored number as a whole one from 0 to `most`. */
export const whole = (v, most) => (Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : 0);

/** Copies the switches that make sense from what was stored. */
export function takeSettings(into, stored) {
  for (const flag of FLAGS) if (typeof stored[flag] === 'boolean') into[flag] = stored[flag];
}

/** The switches as one number below 16, and back. */
export const packSettings = (settings) => FLAGS.reduce((sum, flag, i) => sum + (settings[flag] ? 1 << i : 0), 0);
export const unpackSettings = (n) => Object.fromEntries(FLAGS.map((flag, i) => [flag, Boolean(n & (1 << i))]));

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
