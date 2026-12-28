/*! [coins:on */
// What a player owns in a game with rewards: coins, steps, the goals that were met (each wins its paint), the chosen paint
// and the results of the second round. Races go by the short key that the page gives them, so that all of it stays when
// races move. Plain data, and it packs into a short text for the line to copy.
import { written } from '../../../core/ui/texts.mjs';
import { LINES, MOST_MISSES, MOST_STARS, MOST_STEPS, MOST_WINS, NO_STEPS, bestIn, payFor, priceOf } from './rewards.mjs';

const MOST_COINS = 1e9;
const MOST_MET = 300;
/** So many wins against the main rival open the rival's colours. */
export const MOST_BEAT = 3;
/** What the shop sells for good, one bit each in `goods`; the paints of missed goals are in `paid`. New ones go to the end. */
export const RIVAL_PAINT = 'rival.3';
export const GOODS = ['flame.1', 'flame.2', 'flame.3', 'smoke.1', 'smoke.2', 'smoke.3', RIVAL_PAINT];
/** What things in the shop cost, or did before the author closed it: what was bought there still counts in a purse. */
const costsIn = ({ rewards: { shop, closed } }) => shop ?? closed;
export const goodPrice = (game, id) => costsIn(game)[id === RIVAL_PAINT ? 'rival' : 'glow'];
const owns = ({ goods }, id) => Boolean(goods & (1 << GOODS.indexOf(id)));
const KEY = /^[0-9a-z]{1,8}$/;
const whole = (value, most) => (Number.isFinite(value) ? Math.max(0, Math.min(most, Math.floor(value))) : 0);

/**
 * `goals` holds 1, 2 or 3 for a race: its goal was met in the first round, the second one, or both. `again` holds stars
 * and the best of the second round. `misses` counts finishes without a star, by `key.round`, and `wins`
 * the first places in a row. `duel`: races so far, and how often in a row the player was ahead of the main rival, both for
 * what rivals say, and `beat` counts those wins up to three. `goods` and `paid` are from the shop, `paid` like `goals`;
 * `flame` and `smoke` are the chosen ones, 0 for the usual. `paint` is the id of a paint, see `paintsOf`, or '' for the car's own.
 */
export const newPurse = () => ({ coins: 0, steps: { ...NO_STEPS }, paint: '', goals: {}, again: {}, misses: {}, wins: 0, duel: { met: 0, won: 0, beat: 0 }, goods: 0, paid: {}, flame: 0, smoke: 0 });

/**
 * Puts what a finished race pays into the purse, and says what it was. `race` holds the `stars` won, or the `place` where they
 * go by it. The goal of a race pays once in each round.
 */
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
  if (ahead) duel.beat = Math.min(MOST_BEAT, duel.beat + 1);
}

/** Buys the next step of a line. False when there is none, or too few coins. */
export function buy(purse, game, line) {
  const price = priceOf(game, purse.steps, line);
  if (!price || price > purse.coins) return false;
  purse.coins -= price;
  purse.steps[line]++;
  return true;
}

/** The paints of the game with `id` and `won`, by a goal or in the shop. `keys` are those of the races, in order. */
export function paintsOf(purse, game, keys) {
  const paints = game.paints.map((paint) => {
    const key = keys[paint.race];
    return { ...paint, id: `${key}.${paint.round}`, won: Boolean(((purse.goals[key] ?? 0) | (purse.paid[key] ?? 0)) & paint.round) };
  });
  if (!game.rewards.shop) return paints;
  const { name, colour } = game.rivals.find(({ main }) => main);
  return [...paints, { name: written(game.words.rival_paint, { rival: name }), colour, id: RIVAL_PAINT, won: owns(purse, RIVAL_PAINT) }];
}

/** Only what makes sense of a stored purse, whatever it was. `keys` are those of the races, in order. */
export function cleanPurse(data, game, keys) {
  const purse = newPurse();
  const { coins, steps, paint, goals, again, misses, wins, duel, goods, paid, flame, smoke } = data && typeof data === 'object' ? data : {};
  purse.coins = whole(coins, MOST_COINS);
  for (const line of LINES) purse.steps[line] = whole(steps?.[line], MOST_STEPS);
  purse.wins = whole(wins, MOST_WINS);
  purse.duel = { met: whole(duel?.met, MOST_MET - 1), won: whole(duel?.won, MOST_MET - 1), beat: whole(duel?.beat, MOST_BEAT) };
  purse.goods = whole(goods, 1e6) & ((1 << GOODS.length) - 1);
  // The author may name fewer colours now, or close the shop.
  const { flames = [], smokes = [] } = game.rewards.shop ?? {};
  if (owns(purse, `flame.${flame}`) && flames[flame - 1]) purse.flame = flame;
  if (owns(purse, `smoke.${smoke}`) && smokes[smoke - 1]) purse.smoke = smoke;
  for (const [i, key] of keys.entries()) {
    const met = goals && Object.hasOwn(goals, key) ? whole(goals[key], 3) : 0;
    if (met) purse.goals[key] = met;
    const bought = paid && Object.hasOwn(paid, key) ? whole(paid[key], 3) : 0;
    if (bought) purse.paid[key] = bought;
    for (const id of [`${key}.1`, `${key}.2`]) {
      const missed = misses && Object.hasOwn(misses, id) ? whole(misses[id], MOST_MISSES) : 0;
      if (missed) purse.misses[id] = missed;
    }
    const one = again && Object.hasOwn(again, key) ? again[key] : null;
    if (!one) continue;
    purse.again[key] = { stars: whole(one.stars, MOST_STARS), best: bestIn(game.races[i], one.best) };
  }
  if (paintsOf(purse, game, keys).some(({ id, won }) => won && id === paint)) purse.paint = paint;
  return purse;
}

/** What the steps of a purse and its things from the shop have cost. */
function paidFor(purse, game) {
  const { prices } = game.rewards;
  let all = 0;
  for (const line of LINES) for (let step = 0; step < purse.steps[line]; step++) all += prices[step];
  for (const id of GOODS) if (owns(purse, id)) all += goodPrice(game, id);
  for (const rounds of Object.values(purse.paid)) all += (rounds === 3 ? 2 : 1) * costsIn(game).paint;
  return all;
}

/**
 * The better of two purses in everything. The one that is worth more, in coins and all that it bought, pays for what both bought:
 * else a line from before a purchase would bring the coins back. The chosen paint is that of the second. The shorter row of
 * first places counts: an old line must not undo a loss.
 */
export function joinPurses(mine, found, game) {
  const purse = { ...newPurse(), paint: found.paint || mine.paint, wins: Math.min(mine.wins, found.wins), duel: { ...found.duel, beat: Math.max(mine.duel.beat, found.duel.beat) } };
  purse.goods = mine.goods | found.goods;
  purse.flame = found.flame || mine.flame;
  purse.smoke = found.smoke || mine.smoke;
  for (const { paid } of [mine, found]) for (const key of Object.keys(paid)) purse.paid[key] = (purse.paid[key] ?? 0) | paid[key];
  for (const line of LINES) purse.steps[line] = Math.max(mine.steps[line], found.steps[line]);
  purse.coins = Math.max(0, ...[mine, found].map((one) => one.coins + paidFor(one, game) - paidFor(purse, game)));
  for (const { goals } of [mine, found]) for (const key of Object.keys(goals)) purse.goals[key] = (purse.goals[key] ?? 0) | goals[key];
  for (const { misses } of [mine, found]) for (const id of Object.keys(misses)) purse.misses[id] = Math.max(purse.misses[id] ?? 0, misses[id]);
  return purse;
}

/**
 * coins.steps.paint.round.met.won.wins.beat.goods.flame.smoke_key.goals.stars.best.misses_... or '' when there is nothing
 * to keep. The two rounds of `goals` are the bits 1 and 2, those of `paid` 4 and 8.
 */
export function packPurse({ coins, steps, paint, goals, again, misses, wins, duel, goods, paid, flame, smoke }) {
  const missed = Object.keys(misses).map((id) => id.split('.')[0]);
  const races = [...new Set([...Object.keys(goals), ...Object.keys(again), ...missed, ...Object.keys(paid)])].map((key) => {
    const { stars, best } = again[key] ?? { stars: 0, best: 0 };
    return `${key}.${(goals[key] ?? 0) + 4 * (paid[key] ?? 0)}.${stars}.${Math.round(best * 1000).toString(36)}.${misses[`${key}.1`] ?? 0}${misses[`${key}.2`] ?? 0}`;
  });
  const bought = LINES.map((line) => steps[line]).join('');
  if (!coins && !races.length && !Number(bought) && !goods) return '';
  return [`${coins.toString(36)}.${bought}.${paint || '0.0'}.${duel.met}.${duel.won}.${wins}.${duel.beat}.${goods.toString(36)}.${flame}.${smoke}`, ...races].join('_');
}

/** What was packed, for `cleanPurse` to look through, or null. */
export function unpackPurse(text) {
  const [head, ...races] = text.split('_');
  const [coins, bought, paint, round, met, won, wins, beat, goods = '0', flame, smoke] = head.split('.');
  if (!round) return null;
  const purse = {
    ...newPurse(), coins: parseInt(coins, 36), steps: Object.fromEntries(LINES.map((line, i) => [line, Number(bought[i])])), paint: `${paint}.${round}`,
    duel: { met: Number(met), won: Number(won), beat: Number(beat) }, wins: Number(wins), goods: parseInt(goods, 36), flame: Number(flame), smoke: Number(smoke),
  };
  for (const race of races) {
    const [key, met, stars, best, missed] = race.split('.');
    if (!KEY.test(key) || !best) return null;
    if (met & 3) purse.goals[key] = met & 3;
    if (met >> 2) purse.paid[key] = met >> 2;
    if (Number(stars) || best !== '0') purse.again[key] = { stars: Number(stars), best: parseInt(best, 36) / 1000 };
    [1, 2].forEach((round, i) => { if (Number(missed?.[i])) purse.misses[`${key}.${round}`] = Number(missed[i]); });
  }
  return purse;
}
/*! ]coins:on */
