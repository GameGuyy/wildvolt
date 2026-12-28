// Races every race of a game with the test drivers, in the same simulation that runs on the phone, and writes down what
// happened. Nothing here judges; that is for `checks.mjs`.
import { drive } from '../rules/drivers.mjs';
import { newPerson, playOn } from './person.mjs';
import { PLAIN, carBy, walk } from '../rules/plan.mjs';
import { starsFor } from '../rules/rewards.mjs';
import { KMH, createRace, stepRace } from '../rules/sim.mjs';
import { buildTrack, rampAt } from '../rules/track.mjs';

export const STYLES = ['careful', 'average', 'hurried'];
/** Seconds after which a race is stopped. */
export const LONGEST = 300;
const STEPS = 60;
/** How much is raced: seconds of driving, all cars together. */
const WORK = 110_000;
const MOST_ROUNDS = 8;
/** A car that gets less far than this in 5 seconds is stuck. */
const LEAST_WAY = 15;

/** What is raced besides in a game with rewards, this often each, and up to MOST_EXTRA times where the result is in doubt. */
const EXTRA_ROUNDS = 2;
const MOST_EXTRA = 8;
/** So many persons play round one of a game with rewards; of a large game only one, which has races enough. */
const PEOPLE = 3;
const LARGE = 12;
const peopleOf = (game) => (game.races.length > LARGE ? 1 : PEOPLE);
/** About how often a person tries a race. */
const TRIES = 1.5;

const built = new WeakMap();
/** The built track of a race, with the distance that is raced on it. */
export function roadOf(game, race) {
  const def = game.tracks.find(({ name }) => name === race.track);
  if (!built.has(def)) built.set(def, buildTrack(def));
  const track = built.get(def);
  return { def, track, distance: track.loop ? track.length * race.laps : track.finish };
}

/** Roughly how long a race takes, in seconds, before anybody has driven it. One that ends by time takes no longer than that. */
const guessTime = (game, race, car) => 6 + Math.min(roadOf(game, race).distance / (0.95 * car.speed / KMH), ...(race.rules?.end ?? []).map(({ when, at }) => (when === 'time' ? at : Infinity)));

/** How often each driver races each race: the same on every computer. */
function roundsFor(game) {
  const slowest = game.cars.reduce((a, b) => (a.speed < b.speed ? a : b));
  const work = game.races.reduce((sum, race) => (
    sum + Math.min(LONGEST, guessTime(game, race, slowest)) * (race.rivals + 1) * STYLES.length
  ), 0);
  // Out of the same time, so that a game with rewards takes no longer to test.
  const extra = game.races.reduce((sum, race, i) => (
    sum + Math.min(LONGEST, guessTime(game, race, slowest)) * (race.rivals + 1) * (extrasFor(game, i).length * EXTRA_ROUNDS + (game.rewards ? TRIES * peopleOf(game) : 0))
  ), 0);
  return Math.max(1, Math.min(MOST_ROUNDS, Math.floor((WORK - extra) / work)));
}

/**
 * The other races of a game with rewards: the careful driver with what the player owns who wins everything, and in the
 * second round; and from race 3 on a driver without drift and nitro, who must not win.
 */
function extrasFor(game, index) {
  if (!game.rewards) return [];
  const row = (player, round) => walk(game, player)[(round - 1) * game.races.length + index];
  const all = [
    { what: 'first', style: 'careful', row: row('first', 1) }, { what: 'again', style: 'careful', row: row('second', 2) },
    ...(index >= 2 ? [{ what: 'plain', style: PLAIN, row: row('second', 1) }] : []),
  ];
  const same = ({ car, steps, wins }) => JSON.stringify([car, steps, wins]);
  // Who wins everything, owns the same and meets the same rivals drives the same race.
  return all.filter(({ what, row: own }) => what !== 'first' || same(own) !== same(row('second', 1)));
}

/** Is one more of these extra races needed? */
function moreOf(extra, runs) {
  if (runs.length < EXTRA_ROUNDS) return true;
  if (runs.length >= MOST_EXTRA) return false;
  const won = runs.filter(({ stars }) => stars === 3).length;
  return extra === 'plain' ? won * 2 >= runs.length : won === 0;
}

const count = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };

/** One race by one test driver in the player's car. Places are metres along the main road. */
export function raceOnce(game, raceIndex, { style, seed, car, steps, round, misses, wins, watch }) {
  const race = createRace(game, raceIndex, { seed, car, steps, round, misses, wins });
  const me = race.cars[0];
  const { track } = race;
  const out = {
    // `stars` and `value` are those of the referee: see referee.mjs. A race that was stopped has neither.
    style, seed, finished: false, time: 0, place: 0, stars: 0, value: null, lead: 0, stuck: null,
    crashes: [], walls: [], drifts: 0, bursts: 0, perfect: 0, near: 0, knockouts: 0, knocked: 0, changes: 0,
    // By number, for all cars together: jumps and tricks of each ramp, cars on each pad and in each shortcut. Pad 1 of
    // shortcut 0 is 'fork 0.1'.
    jumps: {}, tricks: {}, pads: {}, forks: {},
  };
  const ramps = race.cars.map(() => -1);
  const forks = race.cars.map(() => -1);
  let from = 0;
  while (race.phase !== 'finished' && race.time < LONGEST) {
    stepRace(race, drive(race, 0, style));
    for (const { kind, car: who, power } of race.events) {
      const driver = race.cars[who];
      if (kind === 'jump') count(out.jumps, ramps[who]);
      else if (kind === 'trick') count(out.tricks, ramps[who]);
      else if (kind === 'boost') count(out.pads, driver.fork < 0 ? nearest(track.boosts, driver.s) : `fork ${driver.fork}.${nearest(track.forks[driver.fork].path.boosts, driver.along)}`);
      if (who !== 0) continue;
      if (kind === 'crash') out.crashes.push(Math.round(me.s));
      else if (kind === 'wall' && power > 0.2) out.walls.push(Math.round(me.s));
      else if (kind === 'drift_end' && power > 0.2) out.drifts++;
      else if (kind === 'nitro' && power < 0.5) out.bursts++;
      else if (kind === 'perfect') out.perfect++;
      else if (kind === 'near') out.near++;
      else if (kind === 'knockout') out.knockouts++;
      else if (kind === 'knocked') out.knocked++;
      else if (kind === 'place') out.changes++;
    }
    race.cars.forEach((driver, i) => {
      const ramp = driver.air || driver.fork >= 0 ? -1 : rampAt(track, driver.s);
      if (ramp >= 0) ramps[i] = ramp;
      if (driver.fork >= 0 && forks[i] < 0) count(out.forks, driver.fork);
      forks[i] = driver.fork;
    });
    if (race.phase === 'racing' && !me.out && race.steps % (5 * STEPS) === 0) {
      if (race.time > 8 && me.dist - from < LEAST_WAY) out.stuck ??= Math.round(me.s);
      from = me.dist;
    }
    watch?.(race);
  }
  out.finished = race.phase === 'finished';
  out.time = Math.round(race.time * 10) / 10;
  out.place = race.result?.place ?? me.place;
  if (race.result) ({ stars: out.stars, value: out.value } = race.result);
  out.lead = Math.round(leadOf(race) * 10) / 10;
  return out;
}

/** Seconds that the player is in front of the next car, or behind the winner when below 0. Alone there is no lead. */
function leadOf({ cars, order, time }) {
  const [me] = cars;
  const other = cars[order[0] === 0 ? order[1] : order[0]];
  if (!other) return 0;
  return me.place === 1 ? (me.dist - other.dist) / Math.max(20, other.speed) : (other.finishedAt || time) - time;
}

/** The stars that a person in the middle of these runs would have. */
const starsIn = (race, runs) => (race.rules ? Math.floor(middle(runs.map(({ stars }) => stars))) : starsFor(Math.round(middle(runs.map(({ place }) => place)))));

/** The number of the pad nearest to `s`. */
function nearest(pads, s) {
  let best = 0;
  pads.forEach((pad, i) => { if (Math.abs(pad.s - s) < Math.abs(pads[best].s - s)) best = i; });
  return best;
}

export function middle(list) {
  const sorted = [...list].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

function newRecord(game, index, stars) {
  // With rewards the rivals are as fast as this player needs them: always second, and with the steps bought by then.
  const own = game.rewards && walk(game, 'second')[index];
  const car = own ? game.cars.find(({ name }) => name === own.car) : carBy(game, stars);
  const guess = guessTime(game, game.races[index], car);
  return { car: car.name, stars, won: 0, long: guess > LONGEST ? Math.round(guess) : 0, runs: [], ...(own ? { steps: own.steps, extra: {} } : {}) };
}

/**
 * Races the whole game in order, as a person would: each race in the quickest car that the average driver's stars have
 * opened by then. `before` holds what was raced already, and `until` is the time (Date.now) at which to stop. At least one
 * race is driven in any case, so that it ends some day on every machine.
 *
 * Gives { done, rounds, races, solo, open }. In a game with rewards a race also holds the `steps` of its player and the
 * `extra` races: see `extrasFor`. `open` is the race that is not raced often enough yet. A race holds the car used, the stars before it, the stars won, `long` (its
 * guessed time when it is too long to race, else 0) and its runs. `solo` holds each car's time on the first race, and
 * `people` in a game with rewards some players who make mistakes: see `person.mjs`.
 */
export function playtest(game, before = null, until = Infinity) {
  const all = before ?? { done: false, rounds: roundsFor(game), races: [], solo: [], open: null };
  let driven = 0;
  const late = () => driven++ > 0 && Date.now() > until;
  let stars = all.races.reduce((sum, race) => sum + race.won, 0);
  for (let index = all.races.length; index < game.races.length; index++) {
    all.open ??= newRecord(game, index, stars);
    const record = all.open;
    while (!record.long && record.runs.length < all.rounds * STYLES.length) {
      if (late()) return all;
      const next = record.runs.length;
      record.runs.push(raceOnce(game, index, { style: STYLES[next % STYLES.length], seed: 1 + Math.floor(next / STYLES.length), car: record.car, steps: record.steps }));
    }
    // A race that nobody won yet is tried some more, before it is called one that cannot be won.
    const careful = () => record.runs.filter(({ style }) => style === 'careful');
    while (game.rewards && !record.long && careful().length < MOST_EXTRA && !careful().some(({ stars }) => stars === 3)) {
      if (late()) return all;
      record.runs.push(raceOnce(game, index, { style: 'careful', seed: 1 + careful().length, car: record.car, steps: record.steps }));
    }
    for (const { what, style, row } of record.long ? [] : extrasFor(game, index)) {
      const runs = record.extra[what] ??= [];
      while (moreOf(what, runs)) {
        if (late()) return all;
        const { place, time, stars: won } = raceOnce(game, index, { style, seed: 1 + runs.length, car: row.car, steps: row.steps, round: row.round, wins: row.wins });
        runs.push({ place, time, stars: won });
      }
    }
    const average = record.runs.filter(({ style }) => style === 'average');
    if (average.length) record.won = starsIn(game.races[index], average);
    stars += record.won;
    all.races.push(record);
    all.open = null;
  }
  const first = all.races.findIndex(({ long }) => !long);
  for (let i = all.solo.length; i < game.cars.length && first >= 0; i++) {
    if (late()) return all;
    all.solo.push(raceOnce(game, first, { style: 'careful', seed: 1, car: game.cars[i].name }).time);
  }
  if (game.rewards && all.races.every(({ long }) => !long)) {
    all.people ??= Array.from({ length: peopleOf(game) }, (_, i) => newPerson(i + 1));
    for (const person of all.people) {
      while (!person.over) {
        if (late()) return all;
        playOn(game, person, raceOnce);
      }
    }
  }
  all.done = true;
  return all;
}
