// Plays round one of a game with rewards as somebody who makes mistakes: wins coins, buys, follows what the page advises
// next, and tries a race again until there is a star. This finds what no single race shows: a player who falls behind.
import { PERSON, carBy, starsFor } from '../rules/plan.mjs';
import { nextStep } from '../rules/next.mjs';
import { buy, earn, newPurse, noteMiss, noteWin } from '../rules/purse.mjs';
import { rivalSpeed, topOf } from '../rules/rewards.mjs';
import { Watch } from '../rules/watch.mjs';

/** So many finishes in a row without a star, and the player is stuck. */
export const STUCK = 4;

/** A person before the first race. All of it is plain data, so a test can go on in another command. */
export const newPerson = (seed) => ({ seed, purse: newPurse(), stars: {}, rows: [], bare: 0, over: false });

const keysOf = (game) => game.races.map((_, i) => String(i));
const allStars = (stars) => Object.values(stars).reduce((sum, value) => sum + value, 0);

/** One more finish. `raceOnce` is that of the playtest. */
export function playOn(game, person, raceOnce) {
  const { purse, stars, rows } = person;
  const keys = keysOf(game);
  const progress = { purse, races: Object.fromEntries(Object.entries(stars).map(([key, value]) => [key, { stars: value }])) };
  const { index } = nextStep(game, keys, progress);
  const car = carBy(game, allStars(stars));
  const steps = { ...purse.steps };
  const misses = purse.misses[`${index}.1`] ?? 0;
  const { wins } = purse;
  let watch;
  const { place, finished } = raceOnce(game, index, {
    style: PERSON, seed: person.seed * 1000 + rows.length, car: car.name, steps, misses, wins,
    watch(race) { (watch ??= new Watch(race, game.races[index].goals[0])).note(race); },
  });
  const won = finished ? starsFor(place) : 0;
  const { all: earned } = earn(purse, game, keys[index], { place, drifts: watch.drifts, perfects: watch.perfects, met: watch.met });
  noteMiss(purse, `${index}.1`, won);
  noteWin(purse, won === 3);
  if (won) stars[index] = won;
  person.bare = won ? 0 : person.bare + 1;
  const buys = [];
  for (;;) {
    const step = nextStep(game, keys, { ...progress, races: Object.fromEntries(Object.entries(stars).map(([key, value]) => [key, { stars: value }])) });
    if (step.do !== 'buy' || !buy(purse, game, step.line)) break;
    buys.push(`${step.line} ${purse.steps[step.line]}`);
  }
  const top = topOf(car, steps);
  rows.push({
    index, car: car.name, steps, rivals: Math.round(100 * rivalSpeed(game.races[index], top, 1, ...(game.rewards.help === false ? [] : [misses, wins])) / top),
    place, met: watch.met, earned, buys, left: purse.coins, stars: allStars(stars),
  });
  person.over = person.bare >= STUCK || keys.every((key) => stars[key]);
}

/** What came of a person: { finishes, stars, bare (without a star), row (the most of these one after the other), stuck }. */
export function sumUp({ rows, stars, bare }) {
  let [now, most, all] = [0, 0, 0];
  for (const { place } of rows) {
    now = place > 0 && starsFor(place) ? 0 : now + 1;
    all += now > 0;
    most = Math.max(most, now);
  }
  return { finishes: rows.length, stars: allStars(stars), bare: all, row: most, stuck: bare >= STUCK };
}

/** The one in the middle of several, by finishes; whoever is stuck counts as the slowest. */
export const middleOf = (people) => [...people].sort((a, b) => a.rows.length + 1000 * (a.bare >= STUCK) - b.rows.length - 1000 * (b.bare >= STUCK))[Math.floor(people.length / 2)];
