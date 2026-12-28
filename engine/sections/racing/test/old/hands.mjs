// Races driven by a hand that no test driver has: it steers, brakes and taps as it likes, crawls, slides near the least
// speed for it, hits walls head on and rams the others. The test drivers of old.mjs are too good to come near most limits
// of the rules, so these prints hold what those cannot see.
//
// hands.json was written by the rules as they were before vehicles had a `ride` and races had `rules`. After a change that
// is meant: node -e "import('./hands.mjs').then((all) => all.write())" in this folder.
import { readFileSync, writeFileSync } from 'node:fs';
import { randomFrom } from '../../../../core/maths.mjs';
import { drive } from '../../rules/drivers.mjs';
import { compile } from '../../rules/lang.mjs';
import { createRace, dialsOf, fingerprint, stepRace } from '../../rules/sim.mjs';
import { files } from './old.mjs';

const kept = new URL('./hands.json', import.meta.url);
export const expected = () => JSON.parse(readFileSync(kept, 'utf8'));
export const write = () => writeFileSync(kept, `${JSON.stringify(prints(), null, 1)}\n`);

/** Slow, usual and quick, with little, half and much of all else. */
const CARS = `car "Slow" { speed: 180, pull: 0.2, grip: 0.9, drift: 0.2, nitro: 0.3 }
car "Usual" { speed: 290, pull: 0.55, grip: 0.6, drift: 0.55, nitro: 0.5, stars: 1 }
car "Quick" { speed: 450, pull: 0.9, grip: 0.3, drift: 0.9, nitro: 0.9, stars: 2 }`;
const RUN = `track "Run" { look: noon, width: 14, loop: no
  straight 200 { boost at 90 }
  turn left 60 radius 110 climb 6
  straight 160 { boost at 40 }
  ramp 16 height 4 spin none
  straight 200
  fork right 180
  turn right 120 radius 55 climb -8 bank 12
  turn left 100 radius 65
  straight 420 climb -5
  turn right 35 radius 170
  straight 200
}`;
const text = (more) => `game "Hands" { kind: racing, start_car: "Slow" }
look noon { time: day }
${CARS}
race "Crowd" { track: "Crane Harbour", laps: 1, rivals: 7, level: 0.5 }
race "Two" { track: "Palm Causeway", laps: 2, rivals: 1, level: 0 }
race "Sprint" { track: "Run", rivals: 4, level: 1 }
${RUN}
${more}`;
const roads = files.find(({ name }) => name === 'tracks.wv');
const made = (more = '') => {
  const { game, problems } = compile([roads, { name: 'game.wv', text: text(more) }]);
  if (!game) throw new Error(JSON.stringify(problems));
  return game;
};

/** The test drivers of the rules, and some more: one that slips often, and one that holds its slides. */
const DRIVERS = [
  'careful', 'average', 'hurried',
  { react: 11, wobble: 0.2, margin: 0.8, drifts: 0.6, shortcuts: 0.4, perfect: 0.3, nitro: 0.13, line: 0.3, slips: 40, avoid: 0.2 },
  { react: 4, wobble: 0.02, margin: 0.95, drifts: 1, shortcuts: 0.5, perfect: 0.5, nitro: 0.3, line: 1, slips: 0, avoid: 1, holds: true },
];

/** The next car ahead or beside, for a hand that wants to hit somebody. */
function preyOf(race, me) {
  let best = null;
  for (const car of race.cars) if (car !== me && car.dist > me.dist - 2 && (!best || car.dist < best.dist)) best = car;
  return best;
}

/** What a hand may do for a while: `k` steps since it began, `r` a number of its own from 0 to 1. Gives [steer, brake, nitro]. */
const WAYS = {
  loose: (race, me, k, r) => [r * 2.4 - 1.2, (r * 10) % 1 < 0.35, (r * 100) % 1 < 0.4],
  none: () => [0, false, false],
  crawl: (race, me, k, r) => [k > 50 ? r * 0.5 - 0.25 : 0, true, false],
  // To one side first, then at the wall of the other with all it has.
  wall: (race, me, k, r) => [(k < 30 ? -1 : 1) * (r < 0.5 ? -1 : 1), k > 30 && r * 10 % 1 < 0.5, false],
  slide: (race, me, k, r) => {
    const slow = me.speed < 14 + 6 * (r * 10 % 1);
    return [slow || me.drift ? (r < 0.5 ? -1 : 1) * (0.2 + 0.8 * r) : 0, !slow || k % 40 < 25, false];
  },
  // Two taps, the second one at any moment of the ring.
  burst: (race, me, k, r) => [me.yaw * -2, false, k % 90 < 4 || (k % 90 > 8 + 66 * r && k % 90 < 14 + 66 * r)],
  ram: (race, me, k, r) => {
    const prey = preyOf(race, me);
    return [prey ? (prey.x - me.x) / 3 - me.yaw * 4 : 0, false, k % 70 < 4 || (k % 70 > 38 && k % 70 < 42 && r < 0.6)];
  },
};
const NAMES = Object.keys(WAYS);

/** A number that no order of steps or events leaves the same. */
const fold = (hash, value) => Math.imul(hash ^ Math.round(value * 1e6), 16777619) >>> 0;

/** Folds in all that a step told. `over` came later and says nothing of its own. */
function heard({ events }, told) {
  let hash = told;
  for (const { kind, car, power, other, n } of events) {
    if (kind !== 'over') for (const value of [kind.length, kind.charCodeAt(0), car, power, other, n]) hash = fold(hash, value);
  }
  return hash;
}

/** A race driven by hand, as [after 10 s, some seconds after its end]. */
function raced(game, index, seed, options, seconds = 80) {
  const race = createRace(game, index, { seed, ...options });
  const [me] = race.cars;
  const random = randomFrom(seed * 97 + index);
  const press = { steer: 0, brake: false, nitro: false };
  let [told, early, left, k, r, after] = [seed, 0, 0, 0, 0, 0];
  let way = WAYS.none;
  while (race.time < seconds && after < 60 * 9) {
    if (left-- <= 0) {
      [left, k, r] = [30 + Math.floor(random() * 120), 0, random()];
      const n = Math.floor(random() * (NAMES.length + 4));
      way = WAYS[NAMES[n]];
      if (!way) left *= 3;
    }
    if (way) [press.steer, press.brake, press.nitro] = way(race, me, k++, r);
    stepRace(race, way ? press : drive(race, 0, DRIVERS[Math.floor(r * DRIVERS.length)]));
    told = heard(race, told);
    if (race.steps === 780) early = fold(told, fingerprint(race));
    if (race.phase === 'finished') after++;
  }
  return [early, fold(told, fingerprint(race))];
}

/**
 * Moments that seldom come by themselves: two cars put close together in any way, one before a wall or a ramp, one that just
 * crashed among others. Each lasts most of a second.
 */
function moments(game, seed, times) {
  const random = randomFrom(seed);
  const between = (low, high) => low + random() * (high - low);
  const chance = (share) => random() < share;
  const press = { steer: 0, brake: false, nitro: false };
  let told = seed;
  for (let i = 0; i < times; i++) {
    const race = createRace(game, 1, { seed: i, car: i % 3 });
    const { track, cars } = race;
    const [me, other] = cars;
    race.phase = 'racing';
    race.steps = 1000;
    race.time = between(1, 80);
    const by = [between(20, 280), track.ramps[0].from + between(-6, 14), track.length - between(0, 30)][Math.floor(random() * 3)];
    for (const car of cars) {
      const s = by + (car === me ? 0 : between(-14, 14));
      Object.assign(car, {
        s, dist: s, x: between(-7.4, 7.4), yaw: chance(0.4) ? 0 : between(-1.1, 1.1), speed: between(2, 70), nitro: random(),
        burst: Math.floor(random() * 4), burstTime: random(), drift: chance(0.6) ? 0 : chance(0.5) ? 1 : -1, driftTime: between(0, 2), driftMix: random(),
        safe: chance(0.8) ? 0 : 0.3, crashed: chance(0.9) ? 0 : 0.2,
      });
      if (chance(0.3)) other.x = me.x + between(-3.8, 3.8);
      if (chance(0.25)) {
        car.air = car.flight;
        Object.assign(car, { rise: between(-12, 3), airTime: random(), airWhole: between(1, 2), turns: Math.floor(random() * 3), trick: 'roll' });
        car.air.height = between(0, 2.5);
      }
    }
    me.knockedAt = race.time - between(20, 40);
    Object.assign(press, { steer: chance(0.3) ? between(-0.1, 0.1) : between(-1, 1), brake: chance(0.4), nitro: chance(0.3) });
    for (let k = 0; k < 40; k++) {
      stepRace(race, press);
      told = heard(race, told);
    }
    told = fold(told, fingerprint(race));
  }
  return told;
}

/** A car as if nothing had happened to it yet, somewhere on the main road. */
const FRESH = {
  yaw: 0, slide: 0, steer: 0, fork: -1, drift: 0, driftTime: 0, driftRest: 0, driftMix: 0, air: null, airTime: 0, rise: 0, turns: 0, nitro: 0.5, burst: 0, burstTime: 0, pad: 0, crashed: 0,
  nitroHeld: false, brakeSpent: false, ramp: -1, safe: 0, wallRest: 0, hitRest: 0, nearRest: 0, knockedAt: -30, pace: 1, finishedAt: 0,
};
const range = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);

/**
 * Goes along the limits in small steps: each knock, touch, wall and slide just below and just above the speed or the
 * moment from which it is another one. Gives what was told, for each limit by its name.
 */
function limits(game) {
  const race = createRace(game, 1, { seed: 1, car: 1 });
  const [me, other] = race.cars;
  race.phase = 'racing';
  race.steps = 1000;
  let told = 0;
  /** Sets both cars down, does so many steps, and hears them. `press` may ask for the step. */
  const scene = (mine, theirs = { s: 600, speed: 20 }, { steps = 1, press = {}, time = 40 } = {}) => {
    race.time = time;
    race.gaps.fill(0);
    for (const [car, more] of [[me, mine], [other, theirs]]) Object.assign(car, FRESH, { x: 0, ...more, dist: more.s });
    for (let k = 0; k < steps; k++) {
      stepRace(race, { steer: 0, brake: false, nitro: false, ...(typeof press === 'function' ? press(k) : press) });
      told = heard(race, told);
    }
    told = fold(told, fingerprint(race));
  };
  /** One more step with both cars as they are, but for what is given. */
  const then = (mine, theirs = {}) => {
    for (const [car, more] of [[me, mine], [other, theirs]]) Object.assign(car, more, { dist: more.s ?? car.dist });
    stepRace(race);
    told = heard(race, told);
  };
  const flying = (car, height, airTime) => { car.flight.height = height; return { air: car.flight, airTime, airWhole: 2 }; };
  const all = {
    knock_behind() {
      for (const burst of [0, 1, 2, 3]) for (const closing of range(2, 16, 0.05)) scene({ s: 600, speed: 30 + closing, burst }, { s: 604, speed: 30 });
      for (const burst of [0, 1, 2, 3]) for (const closing of range(5, 31, 0.1)) scene({ s: 604, speed: 20 }, { s: 600, speed: 20 + closing, burst });
    },
    knock_side() {
      for (const burst of [0, 1, 2]) for (const yaw of range(0.05, 0.4, 0.002)) for (const speed of [40, 60]) {
        scene({ s: 600, x: 0, speed, yaw, burst }, { s: 600.5, x: 1.8, speed: 40 });
        scene({ s: 600, x: 0, speed: 40 }, { s: 600.5, x: 1.8, speed, yaw: -yaw, burst });
      }
    },
    knock_above() {
      for (const rise of range(-14, 14, 0.25)) scene({ s: 600, speed: 24, ...flying(me, 3, 0.5), rise });
      for (const height of range(0.6, 1.4, 0.02)) for (const airTime of [0.3, 0.37, 0.39, 0.4, 0.6]) scene({ s: 600, speed: 40, ...flying(me, height, airTime) }, { s: 602, speed: 38 });
    },
    knock_time() { for (const time of range(3.8, 4.2, 0.02)) scene({ s: 600, speed: 50, burst: 3 }, { s: 604, speed: 30 }, { time }); },
    safe() {
      // Knocked again just as it comes back, and somewhat later.
      for (const wait of range(114, 126, 1)) {
        scene({ s: 200, speed: 20 }, { s: 600, speed: 20, crashed: 0.01 }, { steps: wait });
        then({ ...FRESH, s: other.s - 4, x: other.x, speed: other.speed + 12, burst: 3 });
      }
    },
    touch() {
      for (const ahead of range(4, 5, 0.02)) scene({ s: 600, speed: 30 }, { s: 600 + ahead, speed: 30 });
      for (const aside of range(1.5, 2.5, 0.02)) scene({ s: 600, speed: 30 }, { s: 601, x: aside, speed: 30 });
      // Again, so many steps after a touch, and after a knockout.
      for (const burst of [0, 3]) for (const wait of range(15, 30, 1)) {
        scene({ s: 600, speed: 34, burst }, { s: 604, speed: 30 }, { steps: wait });
        then({ s: 900, x: 0, yaw: 0, burst: 0, speed: 32 }, { s: 904, x: 0, yaw: 0, speed: 30, crashed: 0, safe: 0 });
      }
    },
    near() {
      for (const aside of range(1.9, 3.7, 0.02)) scene({ s: 600, speed: 60 }, { s: 600.75, x: aside, speed: 30 }, { steps: 2 });
      for (const faster of range(2, 4, 0.02)) scene({ s: 600, speed: 30 + faster }, { s: 600 + faster / 40, x: 2.8, speed: 30 }, { steps: 2 });
      for (const rest of range(0.7, 0.9, 0.005)) {
        scene({ s: 600, speed: 60 }, { s: 600.75, x: 2.8, speed: 30 }, { steps: 2 });
        then({ s: 700, nearRest: me.nearRest - rest }, { s: 700.75, x: me.x + 2.8 });
        then({});
      }
    },
    wall() {
      for (const speed of range(23, 26, 0.04)) scene({ s: 600, x: 7.4, yaw: 1, speed });
      for (const yaw of range(0.55, 0.8, 0.002)) scene({ s: 600, x: 7.4, yaw, speed: 24.6 });
      // A second time, so many steps after a soft and after a hard touch.
      for (const speed of [...range(8.2, 8.8, 0.02), 30]) for (const wait of [1, 2, 3, 4, 5, 16, 17, 18, 19, 20]) {
        scene({ s: 600, x: 7.45, yaw: 0.3, speed }, undefined, { steps: wait });
        then({ x: 7.45, yaw: 0.5, speed: 30 });
      }
      for (const speed of range(1, 60, 0.25)) scene({ s: 600, x: 7.45, yaw: 0.3, speed, drift: 1, driftTime: 1 }, undefined, { steps: 25, press: { steer: 0.5 } });
    },
    slide() {
      for (const speed of range(16, 18, 0.02)) scene({ s: 600, speed }, undefined, { press: { steer: 0.5, brake: true } });
      for (const steer of range(0.2, 0.4, 0.005)) scene({ s: 600, speed: 40 }, undefined, { steps: 8, press: { steer, brake: true } });
      for (const wait of range(4, 16, 1)) scene({ s: 600, speed: 40 }, undefined, { steps: 60, press: (k) => (k < 30 || k >= 30 + wait ? { steer: 0.6, brake: k < 30 } : {}) });
    },
    burst() { for (const second of range(2, 60, 1)) scene({ s: 600, speed: 40, nitro: 1 }, undefined, { steps: second + 8, press: (k) => ({ nitro: k < 1 || k === second }) }); },
    ramp() {
      const { from, to } = race.track.ramps[0];
      for (const speed of range(4, 6, 0.02)) scene({ s: to - 0.05, speed, ramp: 0 }, undefined, { steps: 3 });
      for (const steer of range(-0.08, 0.08, 0.0007)) for (const x of [-1, 1]) scene({ s: to - 0.2, x, speed: 50, ramp: 0, steer, drift: steer > 0 ? 1 : -1 }, undefined, { steps: 20, press: { steer } });
      scene({ s: from - 5, speed: 60 }, undefined, { steps: 120 });
    },
    back() {
      for (const gap of range(7, 10, 0.02)) scene({ s: 600, speed: 0, crashed: 0.01 }, { s: 600 + gap, speed: 0 });
      for (const x of range(2, 3, 0.01)) scene({ s: 600, speed: 0, crashed: 0.01 }, { s: 602, x, speed: 0 });
    },
  };
  return Object.fromEntries(Object.entries(all).map(([name, along]) => {
    told = 1;
    along();
    return [name, told];
  }));
}

const FULL = [0.1, 0.121, 0.3, 0.36, 0.46, 0.7, 0.9];

/** What each driver does on every few metres of a road, as if it had just come there. */
function looks(game, index) {
  const { track } = createRace(game, index);
  return [...DRIVERS, 'rival'].map((style, n) => {
    const race = createRace(game, index, { seed: n });
    race.phase = 'racing';
    let told = n + 1;
    for (let s = 5; s < track.finish - 5; s += 4) {
      for (const car of race.cars) {
        const at = s + 0.5 * car.index;
        Object.assign(car, { s: at, dist: at, speed: 15 + (s * 7 + car.index * 13) % 45, nitro: FULL[(s + car.index) % FULL.length] });
        Object.assign(race.minds[car.index], { wait: 0, slip: 0, drifting: false, inBend: false, tapAt: -1, release: 0 });
        const { steer, brake, nitro } = drive(race, car.index, style);
        for (const value of [steer, brake, nitro]) told = fold(told, Number(value));
      }
    }
    return told;
  });
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

export function prints() {
  const plain = made();
  const out = {};
  plain.cars.forEach(({ name, speed }) => {
    plain.races.forEach((race, index) => { out[`${speed} ${race.name}`] = SEEDS.map((seed) => raced(plain, index, seed, { car: name })); });
  });
  // With rewards rivals have moods, one of them saves its nitro for the end, and everybody has upgrades.
  const rich = made('rewards { on: yes, coins: normal }');
  rich.races.forEach((race, index) => {
    out[`rewards ${race.name}`] = SEEDS.map((seed) => raced(rich, index, seed, { car: rich.cars[seed % 3].name, steps: { engine: seed % 4, tyres: (seed + 1) % 4, nitro: (seed + 2) % 4 }, round: 1 + seed % 2 }));
  });
  Object.entries(limits(plain)).forEach(([name, told]) => { out[`limit ${name}`] = [told]; });
  for (const [name, game] of [['plain', plain], ['rewards', rich]]) game.races.forEach((race, index) => { out[`looks ${name} ${race.name}`] = looks(game, index); });
  // What the shop says of each car with none, some and all of the upgrades. 215 km/h is where the seconds are to another speed.
  const models = [...plain.cars, { ...plain.cars[0], speed: 215 }, { ...plain.cars[0], speed: 220 }];
  models.forEach((car) => { out[`dials ${car.speed}`] = [0, 1, 3].map((n) => dialsOf(car, { engine: n, tyres: n, nitro: n })); });
  // From how far before the end the main rival uses what it saved.
  out.sprints = plain.races.map((race, index) => createRace(plain, index).sprint);
  out.moments = SEEDS.map((seed) => moments(plain, seed, 250));
  return out;
}
