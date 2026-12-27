// Races every race of a game with the test drivers, in the same simulation that runs on the phone, and writes down what
// happened. Nothing here judges; that is for `checks.mjs`.
import { drive } from '../../src/drivers.mjs';
import { KMH, createRace, stepRace } from '../../src/sim.mjs';
import { buildTrack, rampAt } from '../../src/track.mjs';

export const STYLES = ['careful', 'average', 'hurried'];
/** Seconds after which a race is stopped. */
export const LONGEST = 300;
const STEPS = 60;
/** How much is raced: seconds of driving, all cars together. */
const WORK = 110_000;
const MOST_ROUNDS = 8;
/** A car that gets less far than this in 5 seconds is stuck. */
const LEAST_WAY = 15;

/** The stars that a place is worth, as in the game's menu. */
export const starsFor = (place) => Math.max(0, 4 - place);

const built = new WeakMap();
/** The built track of a race, with the distance that is raced on it. */
export function roadOf(game, race) {
  const def = game.tracks.find(({ name }) => name === race.track);
  if (!built.has(def)) built.set(def, buildTrack(def));
  const track = built.get(def);
  return { def, track, distance: track.loop ? track.length * race.laps : track.finish };
}

/** Roughly how long a race takes, in seconds, before anybody has driven it. */
const guessTime = (game, race, car) => 6 + roadOf(game, race).distance / (0.95 * car.speed / KMH);

/** How often each driver races each race: the same on every computer. */
function roundsFor(game) {
  const slowest = game.cars.reduce((a, b) => (a.speed < b.speed ? a : b));
  const work = game.races.reduce((sum, race) => (
    sum + Math.min(LONGEST, guessTime(game, race, slowest)) * (race.rivals + 1) * STYLES.length
  ), 0);
  return Math.max(1, Math.min(MOST_ROUNDS, Math.floor(WORK / work)));
}

const count = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };

/** One race by one test driver in the player's car. Places are metres along the main road. */
export function raceOnce(game, raceIndex, { style, seed, car, watch }) {
  const race = createRace(game, raceIndex, { seed, car });
  const me = race.cars[0];
  const { track } = race;
  const out = {
    style, seed, finished: false, time: 0, place: 0, lead: 0, stuck: null,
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
    if (race.phase === 'racing' && race.steps % (5 * STEPS) === 0) {
      if (race.time > 8 && me.dist - from < LEAST_WAY) out.stuck ??= Math.round(me.s);
      from = me.dist;
    }
    watch?.(race);
  }
  out.finished = race.phase === 'finished';
  out.time = Math.round(race.time * 10) / 10;
  out.place = me.place;
  // Seconds in front of the next car, or behind the winner when below 0.
  const other = race.cars[race.order[0] === 0 ? race.order[1] : race.order[0]];
  const lead = me.place === 1 ? (me.dist - other.dist) / Math.max(20, other.speed) : (other.finishedAt || race.time) - race.time;
  out.lead = Math.round(lead * 10) / 10;
  return out;
}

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

/** The quickest car that this many stars open. */
function carFor(game, stars) {
  const start = game.cars.find(({ name }) => name === game.startCar);
  return game.cars.reduce((best, car) => (car.stars <= stars && car.speed > best.speed ? car : best), start);
}

function newRecord(game, index, stars) {
  const car = carFor(game, stars);
  const guess = guessTime(game, game.races[index], car);
  return { car: car.name, stars, won: 0, long: guess > LONGEST ? Math.round(guess) : 0, runs: [] };
}

/**
 * Races the whole game in order, as a person would: each race in the quickest car that the average driver's stars have
 * opened by then. `before` holds what was raced already, and `until` is the time (Date.now) at which to stop. At least one
 * race is driven in any case, so that it ends some day on every machine.
 *
 * Gives { done, rounds, races, solo, open }. `open` is the race that is not raced often enough yet. A race holds the car used, the stars before it, the stars won, `long` (its
 * guessed time when it is too long to race, else 0) and its runs. `solo` holds each car's time on the first race.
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
      record.runs.push(raceOnce(game, index, { style: STYLES[next % STYLES.length], seed: 1 + Math.floor(next / STYLES.length), car: record.car }));
    }
    const places = record.runs.filter(({ style }) => style === 'average').map(({ place }) => place);
    if (places.length) record.won = starsFor(Math.round(middle(places)));
    stars += record.won;
    all.races.push(record);
    all.open = null;
  }
  const first = all.races.findIndex(({ long }) => !long);
  for (let i = all.solo.length; i < game.cars.length && first >= 0; i++) {
    if (late()) return all;
    all.solo.push(raceOnce(game, first, { style: 'careful', seed: 1, car: game.cars[i].name }).time);
  }
  all.done = true;
  return all;
}
