// What a race game keeps: stars, the chosen car, the best of each race and settings, and
// the line that carries them to another phone.

import { STEERS } from '../ui/steers.mjs';
import { keyOf, newSettings, openLine, packSettings, sealLine, takeSettings, unpackSettings, whole } from '../../../core/page/store.js';
import { cleanPurse, joinPurses, newPurse, noteMiss, noteWin, packPurse, unpackPurse } from '../rules/purse.mjs';
import { MOST_STARS, bestIn, isBetter } from '../rules/rewards.mjs';

export function emptyProgress(game) {
  const progress = { opens: 0, car: Math.max(0, game.cars.findIndex((car) => car.name === game.startCar)), races: {}, settings: newSettings(game) };
  if (game.rewards) progress.purse = newPurse();
  return progress;
}

/** The results of a round. Those of the second one are kept in the purse, so that cars still open by the first. */
const resultsOf = (progress, round) => (round > 1 ? progress.purse.again : progress.races);
export const starsOf = (progress, race, round = 1) => resultsOf(progress, round)[keyOf(race.name)]?.stars ?? 0;
export const bestOf = (progress, race, round = 1) => resultsOf(progress, round)[keyOf(race.name)]?.best ?? 0;
export const allStars = (progress, game) => game.races.reduce((sum, race) => sum + starsOf(progress, race), 0);

/*! [coins:on */
/** How often a race was finished without a star, for `createRace`: rivals get slower until there is one. */
export const missesOf = (progress, race, round = 1) => (starsOf(progress, race, round) ? 0 : progress.purse?.misses[`${keyOf(race.name)}.${round}`] ?? 0);

/** First places in a row, for `createRace` of any race: rivals get faster. */
export const winsOf = (progress) => progress.purse?.wins ?? 0;
/*! ]coins:on */

/** Notes a race that is over, by its `result`. Says whether it was better than the best before. */
export function noteRace(progress, race, { stars, value }, round = 1) {
  const key = keyOf(race.name);
  const results = resultsOf(progress, round);
  const old = results[key] ?? { stars: 0, best: 0 };
  const best = bestIn(race, value);
  const better = isBetter(race, best, old.best);
  if (progress.purse) {
    noteMiss(progress.purse, `${key}.${round}`, old.stars || stars);
    noteWin(progress.purse, stars === MOST_STARS);
  }
  results[key] = { stars: Math.max(old.stars, stars), best: better ? best : old.best };
  return better && old.best > 0;
}

/** The better of two results in every race. */
function mostOf(mine, found, game) {
  const races = { ...mine };
  for (const race of game.races) {
    const key = keyOf(race.name);
    const [old, theirs] = [mine[key], found[key]];
    if (theirs) races[key] = old ? { stars: Math.max(old.stars, theirs.stars), best: isBetter(race, theirs.best, old.best) ? theirs.best : old.best } : theirs;
  }
  return races;
}

/** Progress brought from another phone, with the better of the two in everything. */
export function better(mine, found, game) {
  const both = { opens: Math.max(mine.opens, found.opens), car: found.car, races: mostOf(mine.races, found.races, game) };
  if (mine.purse && found.purse) both.purse = { ...joinPurses(mine.purse, found.purse, game), again: mostOf(mine.purse.again, found.purse.again, game) };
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
    progress.races[key] = { stars: whole(one.stars, MOST_STARS), best: bestIn(race, one.best) };
  }
  const { settings } = data;
  if (settings && typeof settings === 'object') {
    // Before there was a Tune card, the way to steer was a setting of its own.
    const { steering } = settings;
    takeSettings(progress.settings, { ...settings, tune: settings.tune ?? (steering === STEERS[0] ? {} : { steer: steering }) }, STEERS);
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
  const flags = packSettings(progress.settings, STEERS);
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
  const parts = openLine(line, gameId, '([0-9a-z]{1,6})-([0-9a-z]{1,2})-([0-9a-z]{1,5})-([0-9a-z._]{1,2000})');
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
  const found = clean({ opens, car, races, purse: game.rewards && purse && unpackPurse(purse[0]), settings: unpackSettings(flags, STEERS) }, game);
  if (more && !purse && found.purse) found.purseLost = true;
  return found;
}
