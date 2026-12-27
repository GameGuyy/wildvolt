// What a player owns in a game with rewards: coins, steps, the goals that were met (each wins its paint), the chosen paint
// and the results of the second round. Races go by the short key that the page gives them, so that all of it stays when
// races move. Plain data, and it packs into a short text for the line to copy.
import { LINES, MOST_MISSES, MOST_STEPS, MOST_WINS, NO_STEPS, payFor, priceOf } from './rewards.mjs';

const MOST_COINS = 1e9;
const MOST_MET = 300;
const KEY = /^[0-9a-z]{1,8}$/;
const whole = (value, most) => (Number.isFinite(value) ? Math.max(0, Math.min(most, Math.floor(value))) : 0);

/**
 * `goals` holds 1, 2 or 3 for a race: its goal was met in the first round, the second one, or both. `again` holds stars
 * and best time of the second round.  `misses` counts finishes without a star, by `key.round`, and `wins`
 * the first places in a row. `duel`: races so far, and how often in a row the player was ahead of the main rival, both for
 * what rivals say. `paint` is the id of a paint, see `paintsOf`, or '' for the car's own.
 */
export const newPurse = () => ({ coins: 0, steps: { ...NO_STEPS }, paint: '', goals: {}, again: {}, misses: {}, wins: 0, duel: { met: 0, won: 0 } });

/** Puts what a finished race pays into the purse, and says what it was. The goal of a race pays once in each round. */
export function earn(purse, game, key, { met = false, round = 1, ...race }) {
  const had = purse.goals[key] ?? 0;
  const paid = payFor(game, { ...race, round, goal: met && !(had & round) });
  if (met) purse.goals[key] = had | round;
  purse.coins = whole(purse.coins + paid.all, MOST_COINS);
  return paid;
}

/** Counts a finish without a star. With one there is nothing left to count. */
export function noteMiss(purse, id, star) {
  if (star) delete purse.misses[id];
  else purse.misses[id] = Math.min(MOST_MISSES, (purse.misses[id] ?? 0) + 1);
}

/** Counts the first places in a row, of all races and rounds together. */
export function noteWin(purse, first) { purse.wins = first ? Math.min(MOST_WINS, purse.wins + 1) : 0; }

/** After a race: was the player `ahead` of the main rival? null when that one was not there. */
export function noteDuel({ duel }, ahead) {
  // Goes round, always at the same place of three, since lines take turns in threes.
  duel.met = (duel.met + 1) % MOST_MET;
  if (ahead !== null) duel.won = ahead ? Math.min(MOST_MET - 1, duel.won + 1) : 0;
}

/** Buys the next step of a line. False when there is none, or too few coins. */
export function buy(purse, game, line) {
  const price = priceOf(game, purse.steps, line);
  if (!price || price > purse.coins) return false;
  purse.coins -= price;
  purse.steps[line]++;
  return true;
}

/** The paints of the game with `id` and `won`. `keys` are those of the races, in order. */
export const paintsOf = (purse, game, keys) => game.paints.map((paint) => ({
  ...paint, id: `${keys[paint.race]}.${paint.round}`, won: Boolean((purse.goals[keys[paint.race]] ?? 0) & paint.round),
}));

/** Only what makes sense of a stored purse, whatever it was. */
export function cleanPurse(data, game, keys) {
  const purse = newPurse();
  const { coins, steps, paint, goals, again, misses, wins, duel } = data && typeof data === 'object' ? data : {};
  purse.coins = whole(coins, MOST_COINS);
  for (const line of LINES) purse.steps[line] = whole(steps?.[line], MOST_STEPS);
  purse.wins = whole(wins, MOST_WINS);
  purse.duel = { met: whole(duel?.met, MOST_MET - 1), won: whole(duel?.won, MOST_MET - 1) };
  for (const key of keys) {
    const met = goals && Object.hasOwn(goals, key) ? whole(goals[key], 3) : 0;
    if (met) purse.goals[key] = met;
    for (const id of [`${key}.1`, `${key}.2`]) {
      const missed = misses && Object.hasOwn(misses, id) ? whole(misses[id], MOST_MISSES) : 0;
      if (missed) purse.misses[id] = missed;
    }
    const one = again && Object.hasOwn(again, key) ? again[key] : null;
    if (!one) continue;
    const best = one.best > 0 && one.best < 36000 ? Math.round(one.best * 1000) / 1000 : 0;
    purse.again[key] = { stars: whole(one.stars, 3), best };
  }
  if (paintsOf(purse, game, keys).some(({ id, won }) => won && id === paint)) purse.paint = paint;
  return purse;
}

/** What the steps of a purse have cost. */
const paidFor = ({ steps }, game) => LINES.reduce((sum, line) => sum + game.rewards.prices.slice(0, steps[line]).reduce((all, price) => all + price, 0), 0);

/**
 * The better of two purses in everything. The one that is worth more, in coins and steps together, pays for all the steps:
 * else a line from before a purchase would bring the coins back. The chosen paint is that of the second. The shorter row of
 * first places counts: an old line must not undo a loss.
 */
export function joinPurses(mine, found, game) {
  const purse = { ...newPurse(), paint: found.paint || mine.paint, wins: Math.min(mine.wins, found.wins), duel: { ...found.duel } };
  for (const line of LINES) purse.steps[line] = Math.max(mine.steps[line], found.steps[line]);
  purse.coins = Math.max(0, ...[mine, found].map((one) => one.coins + paidFor(one, game) - paidFor(purse, game)));
  for (const { goals } of [mine, found]) for (const key of Object.keys(goals)) purse.goals[key] = (purse.goals[key] ?? 0) | goals[key];
  for (const { misses } of [mine, found]) for (const id of Object.keys(misses)) purse.misses[id] = Math.max(purse.misses[id] ?? 0, misses[id]);
  return purse;
}

/** coins.steps.paint.round.met.won.wins_key.goals.stars.best.misses_... or '' when there is nothing to keep. */
export function packPurse({ coins, steps, paint, goals, again, misses, wins, duel }) {
  const missed = Object.keys(misses).map((id) => id.split('.')[0]);
  const races = [...new Set([...Object.keys(goals), ...Object.keys(again), ...missed])].map((key) => {
    const { stars, best } = again[key] ?? { stars: 0, best: 0 };
    return `${key}.${goals[key] ?? 0}.${stars}.${Math.round(best * 1000).toString(36)}.${misses[`${key}.1`] ?? 0}${misses[`${key}.2`] ?? 0}`;
  });
  const bought = LINES.map((line) => steps[line]).join('');
  if (!coins && !races.length && !Number(bought)) return '';
  return [`${coins.toString(36)}.${bought}.${paint || '0.0'}.${duel.met}.${duel.won}.${wins}`, ...races].join('_');
}

/** What was packed, for `cleanPurse` to look through, or null. */
export function unpackPurse(text) {
  const [head, ...races] = text.split('_');
  const [coins, bought, paint, round, met, won, wins] = head.split('.');
  if (!round) return null;
  const purse = { ...newPurse(), coins: parseInt(coins, 36), steps: Object.fromEntries(LINES.map((line, i) => [line, Number(bought[i])])), paint: `${paint}.${round}`, duel: { met: Number(met), won: Number(won) }, wins: Number(wins) };
  for (const race of races) {
    const [key, met, stars, best, missed] = race.split('.');
    if (!KEY.test(key) || !best) return null;
    if (Number(met)) purse.goals[key] = Number(met);
    if (Number(stars) || best !== '0') purse.again[key] = { stars: Number(stars), best: parseInt(best, 36) / 1000 };
    [1, 2].forEach((round, i) => { if (Number(missed?.[i])) purse.misses[`${key}.${round}`] = Number(missed[i]); });
  }
  return purse;
}
