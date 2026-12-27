// What a race game keeps: stars, the chosen car, best times and settings, and
// the line that carries them to another phone.

import { SETTINGS, keyOf, openLine, packSettings, sealLine, takeSettings, unpackSettings, whole } from '../../../core/page/store.js';
import { cleanPurse, joinPurses, newPurse, noteMiss, noteWin, packPurse, unpackPurse } from '../rules/purse.mjs';

const STEERING = ['buttons', 'drag', 'tilt'];
const DEFAULTS = { ...SETTINGS, steering: 'buttons' };

export function emptyProgress(game) {
  const progress = { opens: 0, car: Math.max(0, game.cars.findIndex((car) => car.name === game.startCar)), races: {}, settings: { ...DEFAULTS } };
  if (game.rewards) progress.purse = newPurse();
  return progress;
}

/** The results of a round. Those of the second one are kept in the purse, so that cars still open by the first. */
const resultsOf = (progress, round) => (round > 1 ? progress.purse.again : progress.races);
export const starsOf = (progress, race, round = 1) => resultsOf(progress, round)[keyOf(race.name)]?.stars ?? 0;
export const bestOf = (progress, race, round = 1) => resultsOf(progress, round)[keyOf(race.name)]?.best ?? 0;
export const allStars = (progress, game) => game.races.reduce((sum, race) => sum + starsOf(progress, race), 0);

/** How often a race was finished without a star, for `createRace`: rivals get slower until there is one. */
export const missesOf = (progress, race, round = 1) => (starsOf(progress, race, round) ? 0 : progress.purse?.misses[`${keyOf(race.name)}.${round}`] ?? 0);

/** First places in a row, for `createRace` of any race: rivals get faster. */
export const winsOf = (progress) => progress.purse?.wins ?? 0;

/** Notes a finished race. Gives what was better than before. */
export function noteRace(progress, race, stars, seconds, round = 1) {
  const key = keyOf(race.name);
  const results = resultsOf(progress, round);
  const old = results[key] ?? { stars: 0, best: 0 };
  const faster = seconds > 0 && (!old.best || seconds < old.best);
  if (progress.purse) {
    noteMiss(progress.purse, `${key}.${round}`, old.stars || stars);
    noteWin(progress.purse, stars === 3);
  }
  results[key] = { stars: Math.max(old.stars, stars), best: faster ? seconds : old.best };
  return { moreStars: Math.max(0, stars - old.stars), faster: faster && old.best > 0 };
}

/** The better of two results in every race. */
function mostOf(mine, found) {
  const races = { ...mine };
  for (const [key, theirs] of Object.entries(found)) {
    const old = races[key] ?? { stars: 0, best: 0 };
    const times = [old.best, theirs.best].filter((time) => time > 0);
    races[key] = { stars: Math.max(old.stars, theirs.stars), best: times.length ? Math.min(...times) : 0 };
  }
  return races;
}

/** Progress brought from another phone, with the better of the two in everything. */
export function better(mine, found, game) {
  const both = { opens: Math.max(mine.opens, found.opens), car: found.car, races: mostOf(mine.races, found.races) };
  if (mine.purse && found.purse) both.purse = { ...joinPurses(mine.purse, found.purse, game), again: mostOf(mine.purse.again, found.purse.again) };
  if (!both.purse) return both;
  // A star won on either side ends the help there.
  for (const round of [1, 2]) {
    for (const [key, { stars }] of Object.entries(resultsOf(both, round))) if (stars) delete both.purse.misses[`${key}.${round}`];
  }
  return both;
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
  if (game.rewards) progress.purse = cleanPurse(data.purse, game, game.races.map((race) => keyOf(race.name)));
  // A car that is still locked cannot be the chosen one.
  if (game.cars[progress.car].stars > allStars(progress, game)) progress.car = emptyProgress(game).car;
  return progress;
}

/** The purse with a check of its own, that also holds the line before it. */
const purseSeal = (gameId, line) => `${gameId}|${line}`;

/** The line to copy: WVR-opens-car-settings-races-check, and after it -purse-check when there is a purse with something in it. */
export function toLine(progress, gameId) {
  const flags = packSettings(progress.settings) + STEERING.indexOf(progress.settings.steering) * 16;
  const races = Object.entries(progress.races).map(([key, { stars, best }]) => `${key}.${stars}.${Math.round(best * 1000).toString(36)}`).join('_') || '0';
  const line = sealLine([progress.opens.toString(36), progress.car.toString(36), flags.toString(36), races], gameId);
  const purse = progress.purse ? packPurse(progress.purse) : '';
  return purse ? line + sealLine([purse], purseSeal(gameId, line)).slice(3) : line;
}

/**
 * Reads a line back, or gives null when any of it is wrong. Only a purse that is wrong is left out and the rest is read:
 * then `purseLost` is true, so that the page can say that coins and upgrades are missing.
 */
export function fromLine(text, gameId, game) {
  // The check before the purse has six letters, so a wrong mark after it harms only the purse.
  const [, line, more] = /^(WVR(?:-[^-]*){4}-[^-]{0,6})(.*)$/.exec(String(text).replace(/\s+/g, '')) ?? [];
  const purse = more?.startsWith('-') && openLine(`WVR${more}`, purseSeal(gameId, line), '([0-9a-z._]{1,4000})');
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
  const found = clean({ opens, car, races, purse: purse && unpackPurse(purse[0]), settings: { ...unpackSettings(flags), steering: STEERING[flags >> 4] } }, game);
  if (more && !purse && found.purse) found.purseLost = true;
  return found;
}
