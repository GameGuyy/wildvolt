/*! [coins:on */
// What the page tells a player beside the race: what the next step of an upgrade brings, who passed whom, and what to do
// next. It gives numbers and names, no sentences; the words are the page's.
import { LINES, MOST_STEPS, priceOf } from './rewards.mjs';
import { dialsOf } from './sim.mjs';

/** What each line changes, the most telling first: see `dialsOf`. */
const SHOWN = { engine: ['top', 'seconds_to'], tyres: ['push', 'fill'], nitro: ['burst', 'lasts'] };

/** The next step of a line: { price, now, then }, both lists of { of, value, to }. Null when it has them all. */
export function gainOf(game, car, steps, line) {
  if (steps[line] >= MOST_STEPS) return null;
  const read = (own) => dialsOf(car, own).filter(({ of }) => SHOWN[line].includes(of));
  return { price: priceOf(game, steps, line), now: read(steps), then: read({ ...steps, [line]: steps[line] + 1 }) };
}

/** Metres that a car has to be in front before it counts as past. */
const PAST = 3;

/** The player against one car of the race, as with the main rival. `gap` is above 0 when the player is behind. */
export class Duel {
  constructor(race, other) {
    this.other = other;
    this.gap = 0;
    this.front = false;
  }

  /** After every step: 'you' when the player got past, 'they' when the rival did, else ''. */
  note({ cars, phase }) {
    if (this.other < 0 || phase === 'countdown') return '';
    this.gap = cars[this.other].dist - cars[0].dist;
    if (this.front ? this.gap < PAST : this.gap > -PAST) return '';
    this.front = !this.front;
    return this.front ? 'you' : 'they';
  }
}

/** The second round opens with a star in the last race. */
export const secondOpen = (keys, progress) => progress.races[keys.at(-1)]?.stars > 0;

/**
 * What to do next: { do: 'buy', line, price } or { do: 'race', index, round, why }. The reasons, the first that fits:
 * car (`stars` more open `car`), next, again (the second round), goal (it wins `paint`), stars, time.
 */
export function nextStep(game, keys, progress) {
  const { purse, races } = progress;
  const starsIn = (results, key) => results[key]?.stars ?? 0;
  const [line] = LINES.filter((each) => purse.steps[each] < MOST_STEPS).sort((a, b) => purse.steps[a] - purse.steps[b]);
  if (line && priceOf(game, purse.steps, line) <= purse.coins) return { do: 'buy', line, price: priceOf(game, purse.steps, line) };

  const race = (index, round, why, more) => ({ do: 'race', index, round, why, ...more });
  const fresh = keys.findIndex((key) => !starsIn(races, key));
  if (fresh >= 0) {
    const stars = keys.reduce((sum, key) => sum + starsIn(races, key), 0);
    const [car] = game.cars.filter((each) => each.stars > stars).sort((a, b) => a.stars - b.stars);
    return car ? race(fresh, 1, 'car', { car: car.name, stars: car.stars - stars }) : race(fresh, 1, 'next');
  }
  const again = keys.findIndex((key) => !starsIn(purse.again, key));
  if (again >= 0) return race(again, 2, 'again');
  const paint = game.paints.find((each) => !(((purse.goals[keys[each.race]] ?? 0) | (purse.paid[keys[each.race]] ?? 0)) & each.round));
  if (paint) return race(paint.race, paint.round, 'goal', { paint: paint.name });
  const less = keys.findIndex((key) => starsIn(races, key) < 3);
  return less >= 0 ? race(less, 1, 'stars') : race(keys.length - 1, 2, 'time');
}
/*! ]coins:on */
