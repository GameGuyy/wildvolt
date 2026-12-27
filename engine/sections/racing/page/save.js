// What a race game keeps: stars, the chosen car, best times and settings, and
// the line that carries them to another phone.

import { SETTINGS, keyOf, openLine, packSettings, sealLine, takeSettings, unpackSettings, whole } from '../../../core/page/store.js';

const STEERING = ['buttons', 'drag', 'tilt'];
const DEFAULTS = { ...SETTINGS, steering: 'buttons' };

export function emptyProgress(game) {
  return { opens: 0, car: Math.max(0, game.cars.findIndex((car) => car.name === game.startCar)), races: {}, settings: { ...DEFAULTS } };
}

export const starsOf = (progress, race) => progress.races[keyOf(race.name)]?.stars ?? 0;
export const bestOf = (progress, race) => progress.races[keyOf(race.name)]?.best ?? 0;
export const allStars = (progress, game) => game.races.reduce((sum, race) => sum + starsOf(progress, race), 0);

/** Notes a finished race. Gives what was better than before. */
export function noteRace(progress, race, stars, seconds) {
  const key = keyOf(race.name);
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
  progress.opens = whole(data.opens, 1e6);
  if (Number.isInteger(data.car) && data.car >= 0 && data.car < game.cars.length) progress.car = data.car;
  for (const race of game.races) {
    const key = keyOf(race.name);
    const one = data.races && Object.hasOwn(data.races, key) ? data.races[key] : null;
    if (!one) continue;
    const best = Number.isFinite(one.best) && one.best > 0 && one.best < 36000 ? Math.round(one.best * 1000) / 1000 : 0;
    progress.races[key] = { stars: whole(one.stars, 3), best };
  }
  const { settings } = data;
  if (settings && typeof settings === 'object') {
    takeSettings(progress.settings, settings);
    if (STEERING.includes(settings.steering)) progress.settings.steering = settings.steering;
  }
  // A car that is still locked cannot be the chosen one.
  if (game.cars[progress.car].stars > allStars(progress, game)) progress.car = emptyProgress(game).car;
  return progress;
}

/** The line to copy: WVR-opens-car-settings-races-check. */
export function toLine(progress, gameId) {
  const flags = packSettings(progress.settings) + STEERING.indexOf(progress.settings.steering) * 16;
  const races = Object.entries(progress.races).map(([key, { stars, best }]) => `${key}.${stars}.${Math.round(best * 1000).toString(36)}`).join('_') || '0';
  return sealLine([progress.opens.toString(36), progress.car.toString(36), flags.toString(36), races], gameId);
}

/** Reads a line back, or gives null when any of it is wrong. */
export function fromLine(line, gameId, game) {
  const parts = openLine(line, gameId, '([0-9a-z]{1,6})-([0-9a-z]{1,2})-([0-9a-z]{1,2})-([0-9a-z._]{1,2000})');
  if (!parts) return null;
  const [opens, car, flags] = parts.slice(0, 3).map((part) => parseInt(part, 36));
  const races = {};
  if (parts[3] !== '0') {
    for (const part of parts[3].split('_')) {
      const [key, stars, best] = part.split('.');
      if (!key || best === undefined) return null;
      races[key] = { stars: Number(stars), best: parseInt(best, 36) / 1000 };
    }
  }
  return clean({ opens, car, races, settings: { ...unpackSettings(flags), steering: STEERING[flags >> 4] } }, game);
}
