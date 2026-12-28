// The race itself, in fixed steps of 1/60 s. The phone and the test drivers in the chat run this same file.
//
// A car lives on the road, not in the world: `s` metres along it, `x` metres right of its middle, and `yaw`, the angle
// between where it is going and where the road goes. So a car can never leave the road, and help from the
// road is one line. A step builds no arrays or objects of its own, because slow phones stutter when they clean up. The
// engine under it still sets aside some memory for numbers: about 0.1 to 1.1 KB a step in Node.
//
// What a car can do is in its `ride`. Who wins is for the referee: here a car is only in the race or out of it.
import { drive, newMind } from './drivers.mjs';
import { newEvents, tell } from './events.mjs';
import { COUNTDOWN, DT, FOLLOW, GRAVITY, KMH, STEER_SPEED, airTime, riseFrom, sinceLast, turn } from './handling.mjs';
import { balance, judge, newReferee, sortPlaces } from './referee.mjs';
import { RIDE, middleOf, rideOf, rowsApart, touchWithin } from './ride.mjs';
import { castFor } from './cast.mjs';
import { NO_STEPS, STEP, rivalSpeed, topOf } from './rewards.mjs';
import { TURN, clamp, cos, ease, randomFrom, sin } from '../../../core/maths.mjs';
import {
  BOOST_LENGTH, BOOST_WIDTH, buildTrack, frameAt, newFrame, offFork, ontoFork, rampAt, rampHeight, rampSlope, valueAt,
} from './track.mjs';

export { KMH };
/** The size of a car. That of another vehicle is in its ride. */
export const { wide: CAR_WIDTH, long: CAR_LENGTH } = RIDE;

// Drift
const DRIFT_TOP = 0.93;
const DRIFT_REST = 0.16; // seconds without brake and steering that end it

// Nitro
export const NITRO_MIN = 0.12;
export const PERFECT_FROM = 0.5;
export const PERFECT_TO = 0.85;
const BURST_TOP = [0, 0.13, 0.2, 0.3];
const BURST_PULL = [0, 9, 15, 24];
const BURST_COST = [0, 0.17, 0.27, 0.23];
const PAD_TIME = 1.1;
const PAD_TOP = 0.17;

// Air
const TRICK_AIR = 0.75;

// Walls, hits and crashes
const HEAD_ON = 0.64; // the sine of the angle at which a wall is hit head on
const WALL_HELP = 9;
const WALL_GAP = 0.8;
const CRASH_TIME = 1.4;
const SAFE_TIME = 2;
/** The player is knocked out only `from` this second on, never twice within `rest` seconds, and by a nitro of `hard` or more. */
const MERCY = { from: 20, rest: 30, hard: 2 };

/** `who` is the rival's number in `game.rivals`, or -1. */
function makeCar(car, index, top, { engine, tyres, nitro } = NO_STEPS) {
  const ride = rideOf(car);
  return {
    index, car, ride, who: -1,
    // where it is
    s: 0, x: 0, fork: -1, along: 0, dist: 0, lap: 1, yaw: 0, slide: 0, speed: 0,
    // what it is doing
    steer: 0, braking: false, drift: 0, driftTime: 0, driftRest: 0, driftMix: 0, air: null, nitro: 0, burst: 0, burstTime: 0, pad: 0,
    crashed: 0, place: index + 1, finishedAt: 0, out: 0, launched: 0, wait: 0,
    // what the screen needs
    pos: [0, 0, 0], forward: [0, 0, -1], up: [0, 1, 0],
    // what it can do
    top: top * (1 + STEP.top * engine), pull: (10 + 12 * car.pull) * (1 + STEP.pull * engine) * ride.pull,
    hold: (32 + 15 * car.grip) * ride.hold, driftHold: (32 + 15 * car.grip) * (1.22 + 0.36 * car.drift) * ride.hold,
    strength: (0.8 + 0.4 * car.nitro) * (1 + STEP.burst * nitro), thirst: 1 / (1 + STEP.long * nitro),
    driftTop: DRIFT_TOP + STEP.keep * tyres, driftFill: (0.12 + 0.1 * car.drift) * (1 + STEP.fill * tyres), driftPush: (3 + 3 * car.drift) * (1 + STEP.push * tyres),
    pace: 1,
    // what it remembers
    nitroHeld: false, brakeSpent: false, ramp: -1, lean: 0, slope: 0, safe: 0, wallRest: 0, hitRest: 0, nearRest: 0, tumble: 0, tumbleTo: 1, knockedAt: -Infinity,
    flight: { height: 0, flip: 0, spin: 0, roll: 0 }, rise: 0, airTime: 0, airWhole: 0, trick: 'none', turns: 0, trickSide: 1,
  };
}

/*! [coins:on */
/**
 * What a car can do with these steps, in numbers for people: [{ of, value }]. top, burst and push in km/h of the dial;
 * seconds_to a speed `to`, on a straight road; lasts, the seconds of the best nitro from a full bar; fill, the percent of
 * the bar that a second of drifting gives.
 */
export function dialsOf(model, steps) {
  // By the car alone, so that a step never changes to which speed the seconds are. Always one that it reaches.
  const to = model.speed > 215 ? 200 : Math.min(150, Math.floor(model.speed / 12) * 10);
  const car = makeCar(model, 0, model.speed / KMH, steps);
  const kmh = (speed) => Math.round(speed * KMH);
  const one = (value) => Math.round(value * 100) / 100;
  const road = { phase: 'racing', track: { loop: true } };
  let steady = 0;
  while (car.speed * KMH < to) {
    speedUp(road, car, false, 0);
    steady += DT;
  }
  return [
    { of: 'top', value: kmh(car.top) }, { of: 'seconds_to', value: one(steady), to },
    { of: 'push', value: one(car.driftPush * KMH) }, { of: 'fill', value: one(car.driftFill * 100) },
    { of: 'burst', value: kmh(car.top * BURST_TOP[3] * car.strength) }, { of: 'lasts', value: one(1 / (BURST_COST[3] * car.thirst)) },
  ];
}
/*! ]coins:on */

/** The line that wins time: wide before a bend, close to its inside, wide after it. `wide` is the widest vehicle of the race. */
function racingLine(road, wide) {
  const { count, loop, curve } = road;
  const mean = (i, from, to) => {
    let sum = 0;
    for (let d = from; d <= to; d++) sum += curve[loop ? (i + d + count) % count : clamp(i + d, 0, count - 1)];
    return sum / (to - from + 1);
  };
  return Float32Array.from({ length: count }, (_, i) => (
    clamp(95 * mean(i, -8, 8) - 45 * mean(i, -45, 45), -0.8, 0.8) * (road.width[i] / 2 - wide / 2 - 0.4)
  ));
}

/** A car by its number or its name. Anything else gives the start car. */
function carFor(game, wanted) {
  const named = (name) => game.cars.find((car) => car.name === name);
  return (Number.isInteger(wanted) ? game.cars[wanted] : named(wanted)) ?? named(game.startCar) ?? game.cars[0];
}

/** Any seed, a clock's time too, as 32 bits. Larger ones would lose their last digits when they are multiplied. */
const foldSeed = (seed) => ((seed >>> 0) ^ Math.imul(Math.floor(seed / 4294967296), 0x9e3779b1)) >>> 0;

/** The rivals' usual top speed: mostly the race's own level, partly what the player drives. */
function rivalTop(game, level, player) {
  const speeds = game.cars.map((car) => car.speed);
  const field = Math.min(...speeds) + (Math.max(...speeds) - Math.min(...speeds)) * level * 0.6;
  return (0.28 * field + 0.72 * player.speed) * (0.955 + 0.025 * level) / KMH;
}

/** The main rival is a little quicker than the others, and more so in the last race. */
const MAIN = 1.005;
const MAIN_LAST = 1.015;

/** Metres of nearly straight road before the finish, where the main rival uses the nitro that it saved. */
function lastStraight(track) {
  let i = Math.round(track.finish / track.step) - 1;
  const from = i;
  while (i > 0 && (from - i) * track.step < 400 && Math.abs(track.curve[i]) < 1 / 180) i--;
  return Math.max(150, (from - i) * track.step);
}

/** Puts the cars on the grid: two wide, the player at the back. With `level` all stand side by side on one line. */
function lineUp(cars, track, { level = false, bar = 0 } = {}) {
  const total = cars.length;
  const apart = rowsApart(Math.max(...cars.map(({ ride }) => ride.long)));
  for (const car of cars) {
    const slot = car.index === 0 ? total - 1 : car.index - 1;
    const row = Math.floor(slot / 2);
    const side = slot % 2 ? 1 : -1;
    car.s = car.dist = level ? 11 : 8 + (Math.floor((total - 1) / 2) - row) * apart + (side < 0 ? 3 : 0);
    car.x = level ? ((slot + 0.5) / total - 0.5) * track.width[8] * 0.9 : side * track.width[8] * 0.2;
    car.nitro = bar;
  }
}

/** A road takes a moment to build and never changes, so racing it again uses the same one. */
const roads = new WeakMap();
export function roadFor(def) {
  if (!roads.has(def)) roads.set(def, buildTrack(def));
  return roads.get(def);
}

/**
 * A race on the grid. `steps` are the player's upgrades and `round` is 2 for the second round: both only in a game with
 * rewards, where each race has a `pace` of its own. Where `steps` is not given, nobody in the race has upgrades: a
 * page without a place to buy them still has races that can be won. `misses` counts the finishes of this race so far
 * without a star, which make the rivals slower, and `wins` the first places in a row before it, which make them faster.
 * What the race is about is in its `rules`: see referee.mjs.
 */
export function createRace(game, raceIndex, { seed = 1, car: wanted, steps = null, round = 1, misses = 0, wins = 0 } = {}) {
  const def = game.races[raceIndex];
  const track = roadFor(game.tracks.find((t) => t.name === def.track));
  const luck = foldSeed(seed);
  const random = randomFrom(luck * 7919 + raceIndex);
  const player = carFor(game, wanted);
  const total = def.rivals + 1;
  const top = def.pace ? rivalSpeed(def, topOf(player, steps ?? NO_STEPS), round, ...(game.rewards.help === false ? [] : [misses, wins])) / KMH : rivalTop(game, def.level, player);
  const [tyres, nitro] = (steps && def.gear?.[round - 1]) ?? [0, 0];
  const gear = { engine: 0, tyres, nitro };
  const cast = game.rivals ? castFor(game, raceIndex, round) : [];

  const cars = [];
  for (let i = 0; i < total; i++) {
    if (i === 0) cars.push(makeCar(player, 0, player.speed / KMH, steps ?? NO_STEPS));
    else {
      const model = game.cars[(i + Math.floor(random() * game.cars.length)) % game.cars.length];
      const quick = 0.985 + 0.03 * random();
      const rival = game.rivals?.[cast[i - 1]];
      cars.push(makeCar(rival ? carFor(game, rival.car) : model, i, top * (!rival?.main ? quick : raceIndex === game.races.length - 1 ? MAIN_LAST : MAIN), gear));
      if (rival) cars[i].who = cast[i - 1];
    }
  }
  const { rules = {} } = def;
  lineUp(cars, track, rules.start);
  const race = {
    phase: 'countdown', time: 0, track, cars, order: cars.map((_, i) => i),
    seed, level: def.level, steps: 0,
    ...newEvents(),
    ...newReferee(def, track, total),
    mercy: rules.mercy ?? MERCY, launch: null,
    line: racingLine(track, Math.max(...cars.map(({ ride }) => ride.wide))),
    minds: cars.map((_, i) => newMind(randomFrom(luck * 104729 + raceIndex * 131 + i), def.level, game.rivals?.[cast[i - 1]], rules.band?.spot)),
    sprint: lastStraight(track),
    gaps: new Float32Array(total * total), within: touchWithin(Math.max(...cars.map(({ ride }) => ride.long))),
  };
  /*! [rule:start */
  if (rules.start?.launch) race.launch = rules.start.launch;
  /*! ]rule:start */
  sortPlaces(race, true);
  for (const car of cars) pose(race, car);
  return race;
}

const roadOf = (race, car) => (car.fork < 0 ? race.track : race.track.forks[car.fork].path);
const alongOf = (car) => (car.fork < 0 ? car.s : car.along);

/** Half of the width that a car needs. One that is longer than a car sweeps wider when it stands across the road. */
const halfOf = ({ ride, yaw }) => ride.wide / 2 + (ride.long > RIDE.long ? Math.abs(sin(yaw)) * (ride.long - RIDE.long) / 2 : 0);
/** The middle between the sizes of two cars: so far apart, they only just touch. */
const wideOf = (a, b) => (a.ride.wide + b.ride.wide) / 2;
const longOf = (a, b) => (a.ride.long + b.ride.long) / 2;

/** Has this car come in? For the player also when the race is over in another way, and for all when nobody races on. */
const isHome = (race, car) => car.finishedAt > 0 || (race.phase === 'finished' && (car.index === 0 || race.sheet.still));

const STILL = { steer: 0, brake: false, nitro: false };

/** One step of 1/60 s. `input` is the player's: { steer: -1..1, brake, nitro }, and `quick`, how fast the wheels follow, which only a person has. */
export function stepRace(race, input = STILL) {
  race.events.length = 0;
  const { cars } = race;
  if (race.phase === 'countdown') {
    if (race.steps % 60 === 0 && race.steps < COUNTDOWN) tell(race, 'count', cars[0], 1 - race.steps / COUNTDOWN, -1, 3 - race.steps / 60);
    if (race.steps === COUNTDOWN) {
      race.phase = 'racing';
      tell(race, 'go', cars[0], 1);
    }
    /*! [rule:start */
    if (race.launch) for (let i = 0; i < cars.length; i++) launch(race, cars[i], i === 0 ? input : drive(race, i, 'rival'));
    /*! ]rule:start */
    cars[0].steer += ((clamp(input.steer, -1, 1) || 0) - cars[0].steer) * STEER_SPEED * (input.quick || 1) * DT;
    race.steps++;
    if (race.phase === 'countdown') return;
  }
  race.time += DT;
  race.steps++;
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    if (i > 0) balance(race, car);
    /*! [rule:out */
    if (car.out) {
      rollOut(race, car);
      continue;
    }
    /*! ]rule:out */
    moveCar(race, car, i === 0 && !isHome(race, car) ? input : drive(race, i, 'rival'));
  }
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) meet(race, cars[a], cars[b], a * cars.length + b);
  }
  for (let i = 0; i < cars.length; i++) pose(race, cars[i]);
  judge(race);
}

/*! [rule:start */
/** Hears the first tap on the nitro before the start. In the marked moment it gives a push, sooner it costs a wait. */
function launch(race, car, input) {
  const { from, to, push, wait } = race.launch;
  const tapped = input.nitro && !car.nitroHeld && !car.launched;
  car.nitroHeld = Boolean(input.nitro);
  if (tapped) {
    const at = sinceLast(race);
    car.launched = at < from ? -1 : at <= to ? 1 : 0;
  }
  if (race.phase === 'countdown') return;
  if (car.launched > 0) car.speed = Math.max(car.speed, push);
  else if (car.launched < 0) car.wait = wait;
}
/*! ]rule:start */

function moveCar(race, car, input) {
  car.wallRest -= DT;
  car.hitRest -= DT;
  car.nearRest -= DT;
  car.safe -= DT;
  car.pad = Math.max(0, car.pad - DT);
  if (car.crashed > 0) {
    tumble(race, car);
    return;
  }
  /*! [rule:start */
  if (car.wait > 0) {
    car.wait -= DT;
    return;
  }
  /*! ]rule:start */
  const road = roadOf(race, car);
  const curve = valueAt(road, road.curve, alongOf(car));
  const wanted = clamp(input.steer, -1, 1) || 0;
  car.steer += (wanted - car.steer) * STEER_SPEED * (input.quick || 1) * DT;

  // A brake still held from before a nitro tap counts again only after it is let go.
  if (!input.brake) car.brakeSpent = false;
  nitro(race, car, input);
  const brake = Boolean(input.brake) && !car.brakeSpent;
  drift(race, car, brake, wanted);
  const parted = partedFork(race.track, car);
  const strain = parted ? turn(car, curve, 0, parted.path.heading[0] - valueAt(race.track, race.track.heading, car.s)) : turn(car, curve, curve, 0);
  speedUp(race, car, brake, strain);

  const yawSin = sin(car.yaw);
  travel(race, car, car.speed * cos(car.yaw) * DT / Math.max(0.4, 1 - curve * car.x), car.speed * yawSin * DT);
  walls(race, car, curve);
  pads(race, car);
  fly(race, car);
}

function nitro(race, car, input) {
  const pressed = input.nitro && !car.nitroHeld;
  car.nitroHeld = Boolean(input.nitro);
  if (pressed && car.nitro >= NITRO_MIN) car.brakeSpent = Boolean(input.brake);
  if (pressed && car.burst === 0 && car.nitro >= NITRO_MIN) {
    car.burst = 1;
    car.burstTime = 0;
    endDrift(race, car, true);
    tell(race, 'nitro', car, 0.33);
  } else if (pressed && car.burst === 1 && car.burstTime > 0.12) {
    if (car.burstTime >= PERFECT_FROM && car.burstTime <= PERFECT_TO) {
      car.burst = 3;
      tell(race, 'perfect', car, 1);
    } else {
      car.burst = 2;
      tell(race, 'nitro', car, 0.66);
    }
  }
  if (car.burst === 0) return;
  car.burstTime += DT;
  car.nitro -= BURST_COST[car.burst] * car.thirst * DT;
  if (car.nitro <= 0 || (input.brake && !car.brakeSpent)) {
    car.nitro = Math.max(0, car.nitro);
    car.burst = 0;
  }
}

function drift(race, car, brake, wanted) {
  if (car.drift === 0) {
    car.driftMix = Math.max(0, car.driftMix - 5 * DT);
    if (brake && Math.abs(wanted) > 0.3 && car.speed > car.ride.drift_from && !car.air) {
      car.drift = wanted > 0 ? 1 : -1;
      car.driftTime = 0;
      car.driftRest = 0;
      tell(race, 'drift', car, car.speed / car.top);
    }
    return;
  }
  car.driftMix = Math.min(1, car.driftMix + 6 * DT);
  car.driftTime += DT;
  // The thumb may let go of the brake: steering into the drift holds it as well.
  const held = brake || wanted * car.drift > 0.25;
  car.driftRest = held ? 0 : car.driftRest + DT;
  if (car.driftRest > DRIFT_REST || car.speed < car.ride.drift_from * 0.8) endDrift(race, car, true);
  else if (!car.air && car.wallRest <= 0) car.nitro = Math.min(1, car.nitro + car.driftFill * Math.min(1, 0.4 + car.driftTime) * DT);
}

/** Ends a drift. A clean end pushes the car forward, more after a long one. */
function endDrift(race, car, clean) {
  if (car.drift === 0) return;
  const worth = Math.min(1, car.driftTime / 1.8);
  if (clean && car.driftTime > 0.4) car.speed += worth * car.driftPush;
  car.drift = 0;
  tell(race, 'drift_end', car, clean ? worth : 0);
}

/** The shortcut whose part of the road the car is on already, or again still, while it counts as on the main road. */
function partedFork(track, car) {
  if (car.fork >= 0) return null;
  const past = Math.abs(car.x) - valueAt(track, track.width, car.s) / 2;
  if (past < 0) return null;
  for (let i = 0; i < track.forks.length; i++) if (car.s > track.forks[i].from && car.s < track.forks[i].to) return track.forks[i];
  return null;
}

function speedUp(race, car, brake, strain) {
  const { burst, strength, ride } = car;
  car.braking = brake && car.drift === 0 && !car.air;
  if (car.air) return;
  let top = car.top * car.pace * (1 + BURST_TOP[burst] * strength + (car.pad > 0 ? PAD_TOP : 0));
  if (isHome(race, car)) top *= 0.6;
  const pull = car.pull + BURST_PULL[burst] * strength + (car.pad > 0 ? 20 : 0);
  if (car.drift) top *= car.driftTop;
  if (car.braking && car.speed > ride.creep) car.speed = Math.max(ride.creep, car.speed - ride.brake * DT);
  else if (car.braking) car.speed = Math.min(ride.creep, car.speed + car.pull * DT);
  else if (car.speed < top) {
    const part = car.speed / top;
    car.speed = Math.min(top, car.speed + (pull * (1 - part * part * part) + 0.6) * DT);
  } else car.speed -= (car.speed - top) * 1.1 * DT;
  if (strain > 0.85) car.speed -= (strain - 0.85) * 7 * DT;
  car.speed = Math.max(0, car.speed - car.slope * ride.hill * DT);
  if (!race.track.loop && isHome(race, car)) {
    car.speed = Math.min(car.speed, Math.sqrt(36 * Math.max(0, race.track.length - 8 - car.s)));
  }
}

/** Moves the car along and across, from the main road onto a shortcut and back. */
function travel(race, car, along, across) {
  const { track } = race;
  car.x += across;
  if (car.fork >= 0) {
    const fork = track.forks[car.fork];
    car.along += along;
    const s = fork.split + (car.along - fork.pathSplit) / (fork.pathJoin - fork.pathSplit) * (fork.join - fork.split);
    advance(track, car, s - car.s);
    if (car.along > fork.pathJoin + 2.5) {
      const before = car.s;
      car.fork = -1;
      offFork(track, fork, car.along, car);
      const now = car.s;
      car.s = before;
      advance(track, car, now - before);
    }
    return;
  }
  advance(track, car, along);
  for (let i = 0; i < track.forks.length; i++) {
    const fork = track.forks[i];
    const ahead = fork.split - 2.5 - car.s;
    if (ahead > 40 || ahead < -10) continue;
    const side = fork.side === 'left' ? -1 : 1;
    const past = car.x * side - valueAt(track, track.width, car.s) / 2;
    if (ahead > 0) {
      // The wedge between the two roads is not a wall to die on: the road that the car is heading for pulls it in.
      // Straight on leads into the shortcut, because the main road bends away from it.
      const heading = past + (sin(car.yaw) - valueAt(track, track.curve, car.s) * (1 - FOLLOW) * ahead / 2) * side * ahead;
      const half = car.ride.wide / 2;
      if (past > (heading > 0 ? -1.2 : -0.3) - half && past < half + 0.3) car.x += side * (heading > 0 ? 7 : -7) * DT;
    } else if (past > 0) {
      car.along = ontoFork(track, fork, car);
      car.fork = i;
    }
    return;
  }
}

function advance(track, car, by) {
  car.dist += by;
  car.s += by;
  if (track.loop) {
    if (car.s >= track.length) car.s -= track.length;
    else if (car.s < 0) car.s += track.length;
  } else {
    car.dist = clamp(car.dist, 0, track.length - 3);
    car.s = car.dist;
  }
}

/** Walls slide the car along and slow it. Only one hit nearly head on, at speed, is a crash. */
function walls(race, car, curve) {
  const road = roadOf(race, car);
  const along = alongOf(car);
  const half = halfOf(car);
  const right = valueAt(road, road.wallRight, along) - half;
  const left = valueAt(road, road.wallLeft, along) - half;
  const side = car.x > right ? 1 : car.x < -left ? -1 : 0;
  // A thumb that steers too long into the inside of a bend, or that is steering away already, is trying: walls help it.
  const towardsWall = side || (car.yaw > 0 ? 1 : -1);
  const wheel = car.steer * towardsWall;
  const tries = wheel < -0.15 || (wheel > 0.15 && curve * towardsWall > 0.002);
  if (side === 0) {
    const most = 0.055 * ((car.yaw > 0 ? right - car.x : left + car.x) - WALL_GAP);
    const angle = Math.abs(car.yaw);
    if (angle > most && angle < 0.6) car.yaw -= towardsWall * (angle - most) * WALL_HELP * (tries ? 1 : 0.25) * DT;
    return;
  }
  car.x = side > 0 ? right : -left;
  const into = sin(car.yaw) * side;
  if (into <= 0) return;
  const hard = into * car.speed;
  if (into > HEAD_ON && car.speed > car.ride.crash_from && car.safe <= 0) {
    crash(race, car, hard / 40, side);
    return;
  }
  if (car.wallRest <= 0 && hard > 2.5) tell(race, 'wall', car, hard / 22, -1, side);
  car.wallRest = Math.max(car.wallRest, hard > 2.5 ? 0.3 : 0.05);
  if (car.drift && hard > 9) endDrift(race, car, false);
  // Never slower than this by a wall alone, so nobody gets stuck on one.
  const least = Math.min(car.speed, car.top * 0.5);
  car.speed = Math.max(least, car.speed * (1 - 0.55 * Math.max(0, into - 0.03)) - (tries ? 2 : 11) * DT);
  car.yaw = -car.yaw * 0.12;
}

function pads(race, car) {
  if (car.air || car.pad > PAD_TIME - 0.3) return;
  const { boosts } = roadOf(race, car);
  const along = alongOf(car);
  for (let i = 0; i < boosts.length; i++) {
    const pad = boosts[i];
    if (Math.abs(along - pad.s) < BOOST_LENGTH / 2 && Math.abs(car.x - pad.x) < (BOOST_WIDTH + car.ride.wide) / 2) {
      car.pad = PAD_TIME;
      car.nitro = Math.min(1, car.nitro + 0.05);
      tell(race, 'boost', car, 0.6);
      return;
    }
  }
}

/** Is `s` at or just after `mark`? A car can also leave a ramp backwards, when another one pushes it. */
function isPast(track, s, mark) {
  let past = s - mark;
  if (track.loop) past -= track.length * Math.floor(past / track.length + 0.5);
  return past >= 0;
}

/** Leaves the ground at the end of a ramp, and comes down again the right way up. */
function fly(race, car) {
  const { track } = race;
  const ramp = car.fork < 0 ? rampAt(track, car.s) : -1;
  if (!car.air) {
    if (car.ramp >= 0 && ramp !== car.ramp && car.speed > 5 && isPast(track, car.s, track.ramps[car.ramp].to)) takeOff(race, car, track.ramps[car.ramp]);
    car.ramp = ramp;
    return;
  }
  const { flight } = car;
  car.airTime += DT;
  car.rise -= GRAVITY * DT;
  flight.height += car.rise * DT;
  car.nitro = Math.min(1, car.nitro + 0.05 * DT);
  if (car.turns > 0) {
    const angle = TURN * car.turns * car.trickSide * ease(car.airTime / (car.airWhole * 0.88));
    if (car.trick === 'flat') flight.spin = angle;
    else if (car.trick === 'roll') flight.roll = angle;
    else flight.flip = angle;
  }
  const ground = ramp < 0 ? 0 : rampHeight(track, car.s);
  if (flight.height > ground) return;
  car.air = null;
  car.ramp = ramp;
  flight.height = 0;
  tell(race, 'land', car, -car.rise / 26);
  if (car.turns > 0) {
    car.nitro = Math.min(1, car.nitro + 0.08 + 0.07 * car.turns);
    tell(race, 'trick', car, car.turns / 2, -1, car.turns);
  }
}

function takeOff(race, car, ramp) {
  const run = ramp.to - ramp.from;
  const { flight } = car;
  car.rise = riseFrom(car.speed, ramp.height, run);
  car.airWhole = airTime(car.rise, ramp.height);
  car.airTime = 0;
  flight.height = ramp.height;
  flight.flip = flight.spin = flight.roll = 0;
  car.air = flight;
  // A car that drifts over any ramp spins like a plate.
  car.trick = car.drift && ramp.spin === 'none' ? 'flat' : ramp.spin;
  car.trickSide = car.trick === 'flip' ? 1 : car.steer < -0.05 || (car.steer < 0.05 && car.x > 0) ? -1 : 1;
  car.turns = car.trick === 'none' || car.airWhole < TRICK_AIR ? 0 : car.airWhole > 1.95 ? 2 : 1;
  endDrift(race, car, true);
  tell(race, 'jump', car, car.airWhole / 2.4);
}

function crash(race, car, power, side) {
  car.crashed = CRASH_TIME;
  car.tumble = 0;
  car.tumbleTo = side || 1;
  car.burst = 0;
  car.pad = 0;
  car.drift = 0;
  car.driftMix = 0;
  car.air = null;
  car.ramp = -1;
  car.braking = false;
  car.yaw = clamp(car.yaw, -0.3, 0.3);
  tell(race, 'crash', car, Math.max(0.4, power));
}

/** A crashed car rolls on for a moment, then is back on the road. */
function tumble(race, car) {
  car.tumble += DT;
  car.speed *= 0.972;
  car.steer = 0;
  travel(race, car, car.speed * cos(car.yaw) * DT, car.speed * sin(car.yaw) * DT);
  stayInside(race, car);
  car.crashed -= DT;
  if (car.crashed > 0) return;
  car.crashed = 0;
  if (!car.out) comeBack(race, car);
}

/*! [rule:out */
/** A car that is out rolls to the side of the road and stands there. Nobody touches it any more. */
function rollOut(race, car) {
  if (car.crashed > 0) {
    tumble(race, car);
    return;
  }
  car.burst = car.drift = car.driftMix = car.pad = 0;
  car.speed = Math.max(0, car.speed - car.ride.brake / 2 * DT);
  car.yaw -= car.yaw * 4 * DT;
  car.slide -= car.slide * 4 * DT;
  travel(race, car, car.speed * DT, Math.min(5, car.speed) * (car.x < 0 ? -1 : 1) * DT);
  stayInside(race, car);
  fly(race, car);
}
/*! ]rule:out */

/** Is there room for the car at this place? */
function isFree(race, car, back, x) {
  const { track, cars } = race;
  for (let i = 0; i < cars.length; i++) {
    const other = cars[i];
    if (other === car || other.out) continue;
    let gap = other.dist - (car.dist - back);
    if (track.loop) gap -= track.length * Math.floor(gap / track.length + 0.5);
    if (Math.abs(gap) < longOf(car, other) + 4 && (other.fork !== car.fork || Math.abs(other.x - x) < wideOf(car, other) + 0.6)) return false;
  }
  return true;
}

function comeBack(race, car) {
  const road = roadOf(race, car);
  const lane = Math.max(0, valueAt(road, road.width, alongOf(car)) / 2 - car.ride.wide) * 0.6;
  let back = 0;
  let x = 0;
  search: for (; back < 60; back += 5) {
    for (let n = 0; n < 3; n++) {
      x = n === 0 ? 0 : n === 1 ? lane : -lane;
      if (isFree(race, car, back, x)) break search;
    }
  }
  if (car.fork < 0) advance(race.track, car, -Math.min(back, car.dist));
  else car.along = Math.max(race.track.forks[car.fork].pathSplit, car.along - back);
  car.x = x;
  car.yaw = car.slide = 0;
  car.speed = car.top * 0.6;
  car.safe = SAFE_TIME;
  car.ramp = car.fork < 0 ? rampAt(race.track, car.s) : -1;
  tell(race, 'back', car, 0.5);
}

/** What happens between two cars: a touch, a near miss or a knockout. */
function meet(race, a, b, pair) {
  const { track, gaps } = race;
  const before = gaps[pair];
  gaps[pair] = 0;
  if (a.fork !== b.fork || a.crashed > 0 || b.crashed > 0 || a.out || b.out) return;
  let ahead = a.fork < 0 ? b.s - a.s : b.along - a.along;
  if (a.fork < 0 && track.loop) ahead -= track.length * Math.floor(ahead / track.length + 0.5);
  if (ahead > race.within || ahead < -race.within) return;
  gaps[pair] = ahead;
  const aside = b.x - a.x;
  const wide = Math.abs(aside);
  const long = Math.abs(ahead);
  const high = (a.air ? a.air.height : 0) - (b.air ? b.air.height : 0);
  // So far from each other they only just touch: beside, and one behind the other.
  const beside = wideOf(a, b);
  const behind = longOf(a, b);
  if (before * ahead < 0 && wide > beside && wide < beside + 1.5) nearMiss(race, before > 0 ? a : b, before > 0 ? b : a);
  if (wide >= beside || long >= behind || high > b.ride.tall || -high > a.ride.tall) return;

  const acrossA = a.speed * sin(a.yaw);
  const acrossB = b.speed * sin(b.yaw);
  const falling = Math.abs(high) > 0.7;
  const fromSide = beside - wide < (behind - long) * 0.7;
  // Who comes at whom, and how fast.
  const right = aside >= 0 ? 1 : -1;
  const closing = fromSide ? (acrossA - acrossB) * right : (a.speed - b.speed) * (ahead >= 0 ? 1 : -1);
  const aHits = falling ? high > 0 : fromSide ? acrossA * right > -acrossB * right : ahead >= 0;
  const by = aHits ? a : b;
  const on = aHits ? b : a;
  if (knocks(race, by, on, closing, fromSide, falling)) {
    on.knockedAt = race.time;
    tell(race, 'knockout', by, 0.6 + closing / 40, on.index);
    tell(race, 'knocked', on, 0.6 + closing / 40, by.index);
    by.nitro = Math.min(1, by.nitro + 0.15);
    by.hitRest = 0.4;
    crash(race, on, 0.9, fromSide ? (on === b ? right : -right) : 1);
    on.speed = Math.max(on.speed, by.speed * 0.9);
    return;
  }
  if (closing > 1.5 && a.hitRest <= 0 && b.hitRest <= 0 && !isHome(race, a) && !isHome(race, b)) {
    tell(race, 'hit', by, closing / 16, on.index);
  }
  if (closing > 1.5) a.hitRest = b.hitRest = 0.35;
  // Two that weigh the same share it all alike.
  const shareA = 2 * b.ride.mass / (a.ride.mass + b.ride.mass);
  const shareB = 2 - shareA;
  if (fromSide) {
    const push = (beside - wide) / 2 * right;
    a.x -= push * shareA;
    b.x += push * shareB;
    if (closing > 0) {
      // They share the push, and both keep going forward.
      a.yaw -= right * Math.min(0.14, closing * 0.6 / Math.max(a.speed, 10)) * shareA;
      b.yaw += right * Math.min(0.14, closing * 0.6 / Math.max(b.speed, 10)) * shareB;
    }
  } else {
    const front = ahead >= 0 ? b : a;
    const rear = ahead >= 0 ? a : b;
    const shareFront = ahead >= 0 ? shareB : shareA;
    const shareRear = 2 - shareFront;
    const push = (behind - long) / 2;
    shove(track, front, push * shareFront);
    shove(track, rear, -push * shareRear);
    if (closing > 0) {
      rear.speed -= closing * 0.62 * shareRear;
      front.speed += closing * 0.45 * shareFront;
      // A car stuck behind another one slips to its side instead of pushing it for ever.
      const slip = (aside === 0 ? 1 : right) * (rear === a ? -1 : 1) * 1.6 * DT;
      rear.x += slip;
      front.x -= slip;
    }
  }
  stayInside(race, a);
  stayInside(race, b);
}

function shove(track, car, by) {
  if (car.fork < 0) advance(track, car, by);
  else car.along += by;
}

function stayInside(race, car) {
  const road = roadOf(race, car);
  const along = alongOf(car);
  const half = halfOf(car);
  car.x = clamp(car.x, half - valueAt(road, road.wallLeft, along), valueAt(road, road.wallRight, along) - half);
}

/** Does this hit throw the other car off the road? */
function knocks(race, by, on, closing, fromSide, falling) {
  if (on.safe > 0 || isHome(race, on) || isHome(race, by) || race.time < Math.min(4, race.mercy.from)) return false;
  if (on.index === 0) {
    // Rarely against the player, and never twice in a short time.
    const { from, rest, hard } = race.mercy;
    return by.burst >= hard && closing > (fromSide ? 7 : 11) && race.time > from && race.time - on.knockedAt > rest;
  }
  const hard = by.index === 0 ? 1 : 2;
  if (falling) return by.airTime > 0.4;
  if (fromSide) return closing > (by.burst > 0 || by.drift !== 0 ? 5.5 : 9) * hard;
  return closing > (by.burst === 3 ? 3 : by.burst > 0 ? 6 : 15) * hard;
}

function nearMiss(race, by, other) {
  if (by.speed - other.speed < 3 || by.nearRest > 0 || by.hitRest > 0 || by.air) return;
  by.nearRest = 0.8;
  by.nitro = Math.min(1, by.nitro + 0.08);
  tell(race, 'near', by, (by.speed - other.speed) / 20, other.index);
}

const frame = newFrame();

/** Turns `a` towards `b` (both unit axes, square to each other) by an angle, and `b` with it. */
function rotate(a, b, angle) {
  const s = sin(angle);
  const c = cos(angle);
  for (let axis = 0; axis < 3; axis++) {
    const value = a[axis];
    a[axis] = value * c + b[axis] * s;
    b[axis] = b[axis] * c - value * s;
  }
}

/** Works out where the car stands in the world and which way it faces, tricks and tumbling included. */
function pose(race, car) {
  const road = roadOf(race, car);
  const along = alongOf(car);
  const { pos, forward, right, up } = frameAt(road, along, car.x, frame);
  car.lean = -right[1];
  car.slope = forward[1];
  const middle = middleOf(car.ride);
  let height = 0;
  let pitch = 0;
  if (car.air) {
    height = car.air.height;
    pitch = clamp(car.rise / Math.max(car.speed, 20), -0.35, 0.35) * 0.6;
  } else if (car.fork < 0) {
    height = rampHeight(road, along);
    if (height > 0) pitch = rampSlope(road, along);
  }
  if (car.crashed > 0) {
    const t = clamp(car.tumble / (CRASH_TIME * 0.8), 0, 1);
    height += 4 * t * (1 - t) * 1.8;
  }
  // The car turns over around its own middle, not around its wheels.
  for (let axis = 0; axis < 3; axis++) pos[axis] += up[axis] * (height + middle);
  rotate(forward, right, car.yaw + car.slide);
  if (pitch) rotate(forward, up, pitch);
  if (car.air) {
    if (car.air.spin) rotate(forward, right, car.air.spin);
    if (car.air.flip) rotate(forward, up, car.air.flip);
    if (car.air.roll) rotate(up, right, car.air.roll);
  } else if (car.crashed > 0) {
    const t = ease(car.tumble / (CRASH_TIME * 0.8));
    rotate(up, right, TURN * t * car.tumbleTo);
    rotate(forward, right, TURN * 0.5 * t * car.tumbleTo);
  }
  for (let axis = 0; axis < 3; axis++) {
    car.pos[axis] = pos[axis] - up[axis] * middle;
    car.forward[axis] = forward[axis];
    car.up[axis] = up[axis];
  }
}

/** One number for the whole state of a race: equal in Node and in the browser when both ran the same race. */
export function fingerprint(race) {
  let hash = 2166136261;
  const box = new Float64Array(1);
  const bytes = new Uint8Array(box.buffer);
  const add = (value) => {
    box[0] = value;
    for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  };
  add(race.time);
  for (const car of race.cars) {
    for (const value of [car.s, car.x, car.yaw, car.slide, car.speed, car.nitro, car.dist, car.place, car.crashed, ...car.pos, ...car.forward]) add(value);
  }
  return hash;
}
