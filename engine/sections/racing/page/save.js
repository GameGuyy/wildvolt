// Keeps stars, the chosen car, best times and settings on this phone, and
// turns them into one line that a person can copy to another.

import { hashText } from '../../../core/page/gl.js';

export const STEERING = ['buttons', 'drag', 'tilt'];
export const DEFAULTS = { sound: true, music: true, vibration: true, steering: 'buttons', calm: false };
const FLAGS = ['sound', 'music', 'vibration', 'calm'];
const HEAD = 'WVR';

export const raceKey = (name) => hashText(name).toString(36).slice(0, 5);
const check = (text) => hashText(text).toString(36).padStart(7, '0').slice(-6);

export function emptyProgress(game) {
  return { opens: 0, car: Math.max(0, game.cars.findIndex((car) => car.name === game.startCar)), races: {}, settings: { ...DEFAULTS } };
}

export const starsOf = (progress, race) => progress.races[raceKey(race.name)]?.stars ?? 0;
export const bestOf = (progress, race) => progress.races[raceKey(race.name)]?.best ?? 0;
export const allStars = (progress, game) => game.races.reduce((sum, race) => sum + starsOf(progress, race), 0);

/** Notes a finished race. Gives what was better than before. */
export function noteRace(progress, race, stars, seconds) {
  const key = raceKey(race.name);
  const old = progress.races[key] ?? { stars: 0, best: 0 };
  const faster = seconds > 0 && (!old.best || seconds < old.best);
  progress.races[key] = { stars: Math.max(old.stars, stars), best: faster ? seconds : old.best };
  return { moreStars: Math.max(0, stars - old.stars), faster: faster && old.best > 0 };
}

/** Progress brought from another phone, with the better of the two results in every race. */
export function better(mine, found) {
  const races = { ...mine.races };
  for (const [key, theirs] of Object.entries(found.races)) {
    const old = races[key] ?? { stars: 0, best: 0 };
    const times = [old.best, theirs.best].filter((time) => time > 0);
    races[key] = { stars: Math.max(old.stars, theirs.stars), best: times.length ? Math.min(...times) : 0 };
  }
  return { opens: Math.max(mine.opens, found.opens), car: found.car, races };
}

/** Only what makes sense, whatever was stored. */
export function clean(data, game) {
  const progress = emptyProgress(game);
  if (!data || typeof data !== 'object') return progress;
  const whole = (v, most) => (Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : 0);
  progress.opens = whole(data.opens, 1e6);
  if (Number.isInteger(data.car) && data.car >= 0 && data.car < game.cars.length) progress.car = data.car;
  for (const race of game.races) {
    const key = raceKey(race.name);
    const one = data.races && Object.hasOwn(data.races, key) ? data.races[key] : null;
    if (!one) continue;
    const best = Number.isFinite(one.best) && one.best > 0 && one.best < 36000 ? Math.round(one.best * 1000) / 1000 : 0;
    progress.races[key] = { stars: whole(one.stars, 3), best };
  }
  const { settings } = data;
  if (settings && typeof settings === 'object') {
    for (const flag of FLAGS) if (typeof settings[flag] === 'boolean') progress.settings[flag] = settings[flag];
    if (STEERING.includes(settings.steering)) progress.settings.steering = settings.steering;
  }
  // A car that is still locked cannot be the chosen one.
  if (game.cars[progress.car].stars > allStars(progress, game)) progress.car = emptyProgress(game).car;
  return progress;
}

/** The line to copy: WVR-opens-car-settings-races-check. */
export function toLine(progress, gameId) {
  const flags = FLAGS.reduce((sum, flag, i) => sum + (progress.settings[flag] ? 1 << i : 0), 0) + STEERING.indexOf(progress.settings.steering) * 16;
  const races = Object.entries(progress.races).map(([key, { stars, best }]) => `${key}.${stars}.${Math.round(best * 1000).toString(36)}`).join('_') || '0';
  const body = [HEAD, progress.opens.toString(36), progress.car.toString(36), flags.toString(36), races].join('-');
  return `${body}-${check(`${gameId}|${body}`)}`;
}

/** Reads a line back, or gives null when any of it is wrong. */
export function fromLine(line, gameId, game) {
  const text = String(line).replace(/\s+/g, '');
  const match = /^(WVR-([0-9a-z]{1,6})-([0-9a-z]{1,2})-([0-9a-z]{1,2})-([0-9a-z._]{1,2000}))-([0-9a-z]{6})$/.exec(text);
  if (!match || check(`${gameId}|${match[1]}`) !== match[6]) return null;
  const flags = parseInt(match[4], 36);
  const races = {};
  if (match[5] !== '0') {
    for (const part of match[5].split('_')) {
      const [key, stars, best] = part.split('.');
      if (!key || best === undefined) return null;
      races[key] = { stars: Number(stars), best: parseInt(best, 36) / 1000 };
    }
  }
  const settings = { steering: STEERING[flags >> 4] };
  FLAGS.forEach((flag, i) => { settings[flag] = Boolean(flags & (1 << i)); });
  return clean({ opens: parseInt(match[2], 36), car: parseInt(match[3], 36), races, settings }, game);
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
