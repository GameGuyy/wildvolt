// Drivers: the rivals in every race, and the test players that try a game before a person does.
// They see the road and the cars, and they answer with the same three controls as a thumb.
import { COUNTDOWN, DRIFT_KEEPS, DRIFT_LEAN, DRIFT_STEER, FOLLOW, driftRate, sinceLast } from './handling.mjs';
import { clamp } from '../../../core/maths.mjs';
import { MOODS } from './cast.mjs';
import { valueAt } from './track.mjs';

/**
 * react: steps between two looks at the road. wobble: how unsteady the hand is. margin: speed kept in hand for bends,
 * above 1 is careful. drifts, shortcuts, perfect: how often they do it. nitro: the bar at which they use it.
 * line: how closely they follow the racing line. slips: mistakes a minute. holds: slides on until a bend is over.
 * The kit has more of them, in plan.mjs, and hands them over as they are.
 */
export const STYLES = {
  careful: { react: 3, wobble: 0.03, margin: 1.06, drifts: 0.95, shortcuts: 1, perfect: 0.9, nitro: 0.45, line: 0.9, slips: 0, avoid: 1 },
  average: { react: 7, wobble: 0.12, margin: 0.99, drifts: 0.6, shortcuts: 0.5, perfect: 0.35, nitro: 0.35, line: 0.6, slips: 2.5, avoid: 0.8 },
  hurried: { react: 11, wobble: 0.2, margin: 0.8, drifts: 0.25, shortcuts: 0.4, perfect: 0.1, nitro: 0.13, line: 0.3, slips: 7, avoid: 0.2 },
};

/**
 * What a driver remembers. `random` is its own, so a test driver never changes the race's luck. `who` is a rival of the
 * game with a mood, or nothing. `spot` is for a race that says where its rivals like to be: [from, to].
 */
export function newMind(random, level, who, spot) {
  const mood = MOODS[who?.mood] ?? {};
  const [luck, calm] = [random(), random()];
  const { brave = luck, steady = calm } = mood;
  const mind = {
    random,
    input: { steer: 0, brake: false, nitro: false },
    // Each rival has a character: some brave, some steady, some rough.
    rival: {
      react: 4 + Math.floor(5 * random()), wobble: 0.02 + 0.08 * (1 - steady), margin: 1.1 - 0.12 * brave,
      drifts: 0.35 + 0.6 * random(), shortcuts: 0.15 + 0.5 * brave, perfect: 0.15 + 0.4 * level, nitro: 0.3 + 0.5 * random(),
      line: 0.5 + 0.5 * steady, slips: 3.2 - 1.8 * level - steady, avoid: 0.5 + 0.5 * random(),
    },
    // Where this rival likes to be, in metres before or behind the player.
    spot: spot ? spot[0] + (spot[1] - spot[0]) * random() : -70 + 120 * random() + 25 * level,
    side: random() * 2 - 1,
    wait: 0, steer: 0, slip: 0, slipSide: 1, drifting: false, inBend: false, willDrift: false,
    fork: -1, takeFork: false, tapAt: -1, release: 0,
    saves: Boolean(who?.main),
  };
  for (const key of ['shortcuts', 'nitro', 'avoid']) mind.rival[key] = mood[key] ?? mind.rival[key];
  if (mood.spot) mind.spot += mood.spot;
  return mind;
}

const styleOf = (mind, style) => {
  if (style === 'rival') return mind.rival;
  if (style?.react) return style;
  if (!Object.hasOwn(STYLES, style)) throw new Error(`There is no driver called ${style}. Use careful, average, hurried or rival.`);
  return STYLES[style];
};

/** What this driver does now. The answer is the same object each time. */
export function drive(race, index, style = 'average') {
  const car = race.cars[index];
  const mind = race.minds[index];
  const how = styleOf(mind, style);
  const { input } = mind;
  if (car.crashed > 0) {
    input.steer = 0;
    input.brake = input.nitro = mind.drifting = false;
    return input;
  }
  if (mind.wait-- <= 0) {
    mind.wait = how.react - 1;
    look(race, car, mind, how);
  }
  input.steer = mind.steer;
  input.nitro = tapNitro(race, car, mind, how);
  return input;
}

/** Looks at the road and decides about the wheel and the brake. */
function look(race, car, mind, how) {
  const { track } = race;
  const { ride } = car;
  const onFork = car.fork >= 0;
  const road = onFork ? track.forks[car.fork].path : track;
  const at = onFork ? car.along : car.s;
  const speed = Math.max(car.speed, 8);
  const near = 6 + speed * 0.42;

  const half = valueAt(road, road.width, at + near) / 2 - (ride.wide / 2 + 0.3);
  let aim = onFork ? 0 : valueAt(track, race.line, at + near) * how.line + mind.side * (1 - how.line) * half * 0.6;
  let free = false;
  if (!onFork) {
    const pad = padAhead(track, car, at, speed);
    if (pad !== null) aim = pad;
    const way = shortcutAhead(race, car, mind, how, near);
    if (way !== null) {
      aim = way;
      free = mind.takeFork;
    }
  }
  if (!free) aim = clamp(around(race, car, aim, half, how), -half, half);

  // Now and then the attention slips: the car runs wide for a moment.
  if (mind.slip > 0) {
    mind.slip -= how.react;
    aim = mind.slipSide * half * 1.1;
  } else if (mind.random() < how.slips * how.react / 3600) {
    mind.slip = 25 + 30 * mind.random();
    mind.slipSide = mind.random() < 0.5 ? -1 : 1;
  }

  // How sharp the road gets, and whether the tyres can take it at this speed.
  let sharpest = 0;
  let over = 0;
  // It counts on a little less than the brake gives.
  const slows = ride.brake * 8 / 9;
  for (let i = 0; i < 7; i++) {
    const metres = 4 + i * speed * 0.16;
    const bend = Math.abs(valueAt(road, road.curve, at + metres));
    if (bend > sharpest) sharpest = bend;
    const can = Math.sqrt(car.hold * ride.steer / (0.74 * Math.max(bend, 0.0005))) / how.margin;
    const then = Math.sqrt(can * can + 2 * slows * Math.max(0, metres - 6));
    over = Math.max(over, speed / then);
  }

  const most = free ? 0.5 : 0.32;
  const wish = clamp((aim - car.x) / near * 1.5, -most, most);
  const curve = valueAt(road, road.curve, at + speed * 0.12);
  const ahead = valueAt(road, road.curve, at + speed * 0.45);
  // The turn that the wheel must give, on top of what the car does by itself.
  const needed = curve * speed * (1 - FOLLOW) + (wish - car.yaw) * 3.4;
  if (free) mind.drifting = mind.input.brake = false;
  else steerDrift(car, mind, how, curve, sharpest, ahead, needed, over);
  if (!mind.drifting) {
    const rate = Math.min(1.3, car.hold / speed) * ride.steer;
    const asked = clamp(needed / rate, -1, 1);
    mind.steer = clamp(asked * 0.86 + (mind.random() - 0.5) * 2 * how.wobble, -1, 1);
    mind.input.brake = over > 1.04 && !car.air;
    // A brake with the wheel turned is a drift, so a driver who only wants to slow down does it first.
    if (mind.input.brake && Math.abs(mind.steer) > 0.3) {
      if (!free && (mind.willDrift || over > 1.12)) startDrift(mind, curve || mind.steer);
      else mind.input.brake = false;
    }
  }
}

function startDrift(mind, way) {
  mind.drifting = true;
  mind.steer = way > 0 ? 1 : -1;
  mind.input.brake = true;
}

/** Starts a drift where the bend is worth it, holds it through, and lets go in time. */
function steerDrift(car, mind, how, curve, sharpest, ahead, needed, over) {
  const bend = Math.abs(curve) > 1 / 170;
  if (bend && !mind.inBend) mind.willDrift = mind.random() < how.drifts;
  mind.inBend = bend;
  if (!mind.drifting) {
    if (bend && mind.willDrift && sharpest > 1 / 135 && Math.abs(ahead) > 1 / 200 && ahead * curve > 0 && car.speed > car.ride.see && !car.air && car.burst === 0) {
      startDrift(mind, curve);
    }
    return;
  }
  const way = curve > 0 ? 1 : -1;
  if (car.drift === 0 && !mind.input.brake) {
    mind.drifting = false;
    return;
  }
  const done = how.holds ? Math.abs(curve) < 1 / 400 || curve * car.drift < 0 : Math.abs(ahead) < 1 / 260 || ahead * way < 0 || car.air || (car.drift !== 0 && car.drift !== way && bend);
  if (done && over < 1.1) {
    mind.drifting = false;
    mind.willDrift = false;
    mind.input.brake = false;
    mind.steer = 0;
    return;
  }
  const side = car.drift || way;
  const most = driftRate(car);
  const bendRate = clamp(curve * car.speed * (1 - FOLLOW) * side, 0, most);
  mind.input.brake = true;
  const into = clamp(((needed * side - bendRate * DRIFT_KEEPS) / most - DRIFT_LEAN) / DRIFT_STEER, -1, 1);
  mind.steer = car.drift === 0 ? side : clamp(side * into + (mind.random() - 0.5) * how.wobble, -1, 1);
}

/** The sideways place of a boost pad worth steering for, or null. */
function padAhead(track, car, at, speed) {
  for (let i = 0; i < track.boosts.length; i++) {
    const pad = track.boosts[i];
    let gap = pad.s - at;
    if (track.loop && gap < 0) gap += track.length;
    if (gap > 5 && gap < speed * 1.5 && Math.abs(pad.x - car.x) < gap * 0.16) return pad.x;
  }
  return null;
}

/** The sideways place that leads into a shortcut, when this driver takes it. */
function shortcutAhead(race, car, mind, how, near) {
  const { track } = race;
  for (let i = 0; i < track.forks.length; i++) {
    const fork = track.forks[i];
    if (car.s < fork.from - 90 || car.s > fork.split) {
      if (mind.fork === i) mind.fork = -1;
      continue;
    }
    if (mind.fork !== i) {
      mind.fork = i;
      mind.takeFork = mind.random() < how.shortcuts;
    }
    const side = fork.side === 'left' ? -1 : 1;
    const half = valueAt(track, track.width, car.s) / 2;
    if (!mind.takeFork) return car.s > fork.from - 40 ? -side * half * 0.4 : null;
    const wide = fork.path.width[0];
    // Along the edge first, then with the shortcut as it parts from the main road.
    const open = valueAt(track, side > 0 ? track.wallRight : track.wallLeft, Math.min(car.s + near, fork.split - track.step));
    return side * (open - wide / 2);
  }
  return null;
}

/** Goes round a slower car ahead instead of into it. */
function around(race, car, aim, half, how) {
  const { cars, track } = race;
  let best = aim;
  let nearest = 32;
  for (let i = 0; i < cars.length; i++) {
    const other = cars[i];
    if (other === car || other.fork !== car.fork || other.crashed > 0 || other.out) continue;
    let gap = car.fork < 0 ? other.s - car.s : other.along - car.along;
    if (car.fork < 0 && track.loop) gap -= track.length * Math.floor(gap / track.length + 0.5);
    if (gap < 2 || gap > nearest || car.speed < other.speed - 1) continue;
    const pass = ((car.ride.wide + other.ride.wide) / 2 + 1) * how.avoid;
    if (Math.abs(other.x - aim) > pass) continue;
    nearest = gap;
    const roomRight = half - other.x > pass;
    const roomLeft = other.x + half > pass;
    const right = roomRight && (!roomLeft || car.x >= other.x);
    best = other.x + (right ? pass : -pass);
  }
  return best;
}

/** Nitro on straight road, and a second tap at the marked moment by those who can. */
function tapNitro(race, car, mind, how) {
  if (mind.release > 0) {
    mind.release--;
    return false;
  }
  /*! [rule:start */
  if (race.launch && race.phase === 'countdown') return launches(race, mind, how);
  /*! ]rule:start */
  if (car.air || mind.drifting || race.phase === 'countdown') return false;
  if (car.burst === 1 && mind.tapAt >= 0) {
    if (car.burstTime < mind.tapAt) return false;
    mind.tapAt = -1;
    mind.release = 6;
    return true;
  }
  // The habit of the main rival: nothing for most of the last lap, and all of it on the last straight.
  let least = how.nitro;
  if (mind.saves) {
    const left = (race.track.loop ? race.laps * race.track.length : race.track.finish) - car.dist;
    if (left < race.sprint) least = 0.12;
    else if (left < race.sprint + 900) return false;
  }
  if (car.burst > 0 || car.nitro < least) return false;
  const road = car.fork < 0 ? race.track : race.track.forks[car.fork].path;
  const at = car.fork < 0 ? car.s : car.along;
  if (car.fork < 0) {
    for (let metres = 0; metres < 100; metres += 20) {
      if (Math.abs(valueAt(road, road.curve, at + metres)) > (how.margin < 0.9 ? 1 / 70 : 1 / 180)) return false;
    }
  }
  mind.tapAt = mind.random() < how.perfect ? 0.6 + 0.15 * mind.random() : mind.random() < 0.5 ? 1.1 : -1;
  mind.release = 6;
  return true;
}

/*! [rule:start */
/** The tap before the start, in a race that gives a push for one at the right moment. Who misses it is too early or lets it pass. */
function launches(race, mind, how) {
  const { launch } = race;
  if (race.steps === 0) mind.tapAt = mind.random() < how.perfect ? launch.from + (launch.to - launch.from) * mind.random() : mind.random() < 0.5 ? launch.from - 0.1 : COUNTDOWN;
  const late = sinceLast(race) - mind.tapAt;
  return late >= 0 && late < 0.1;
}
/*! ]rule:start */
