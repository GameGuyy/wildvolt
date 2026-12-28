// The referee: who is where, who is out, what counts, and when a race is over. `sim` moves the cars and tells what happens
// to them; this file reads that and decides. What a race is about is data, the `rules` of its block, and no way of racing
// has a name here. Of a car it writes only laps, places and the times of coming in and going out, and how fast a rival may go.
import { DT } from './handling.mjs';
import { tell } from './events.mjs';
import { MOST_STARS, TIME, starsFor } from './rewards.mjs';
import { towards } from '../../../core/maths.mjs';

/** A race without rules: who comes in first wins. */
const PLAIN = { rank: ['done', 'dist'], end: [{ when: 'done', gives: 'rank' }] };

/** What the referee adds to a race: `rules`, all written out, its `laps`, and the `sheet` with what it counts, for each car by its number. */
export function newReferee({ rules: given, measure = TIME, level, laps }, { loop }, total) {
  const rules = { ...PLAIN, ...given };
  const race = {
    rules, measure, result: null, laps: loop ? laps : 1,
    /** How rivals are held near the player: the most that one too far ahead slows down, and one too far behind hurries. */
    band: { slow: 0.12 - 0.04 * level, fast: 0.065 },
    // `done` is greater for who came in sooner. When it is `still`, nothing is counted any more.
    sheet: { home: 0, done: Array(total).fill(0), still: false, by: -1 },
  };
  /*! [rule:band */
  if (given?.band !== undefined) race.band = given.band && { ...race.band, ...given.band };
  /*! ]rule:band */
  /*! [rule:end */
  // Where nobody wins by coming in, nobody comes in: laps count on. At the end of an open road all have to stop.
  if (loop && !rules.end.some(({ when }) => when === 'done')) race.laps = Infinity;
  /*! ]rule:end */
  /*! [rule:clock */
  if (rules.clock) race.clock = rules.clock.from;
  /*! ]rule:clock */
  /*! [rule:score */
  if (rules.score) Object.assign(race.sheet, { score: new Float64Array(total), slide: new Float64Array(total) });
  /*! ]rule:score */
  /*! [rule:out */
  if (rules.out) {
    const lives = rules.out.find((one) => one.lives)?.lives ?? 0;
    Object.assign(race.sheet, {
      outs: rules.out.map((one) => OUT[Object.keys(OUT).find((key) => key in one)]),
      rounds: 0, lives: new Int32Array(total).fill(lives), hurtAt: new Int32Array(total), near: new Float64Array(total), caughtBy: -1,
    });
  }
  /*! ]rule:out */
  return race;
}

/** Keeps the race close: a rival far ahead of its own spot near the player eases off, one far behind hurries a little. */
export function balance(race, car) {
  const player = race.cars[0];
  const { band } = race;
  let pace = 1;
  if (band && !player.finishedAt && !player.out && !race.result) {
    const ahead = car.dist - player.dist - race.minds[car.index].spot;
    pace = ahead > 0 ? 1 - Math.min(ahead / 170, 1) * band.slow : 1 + Math.min(-ahead / 160, 1) * band.fast;
  }
  car.pace = towards(car.pace, pace, 0.04 * DT);
}

/** After every step: reads what `sim` told in it, and says what came of that. */
export function judge(race) {
  const { cars, rules, sheet } = race;
  if (sheet.still) return;
  const told = race.events.length;
  /*! [rule:clock */
  if (rules.clock && !race.result) runDown(race, told);
  /*! ]rule:clock */
  /*! [rule:score */
  if (rules.score && !race.result) addPoints(race, told);
  /*! ]rule:score */
  for (let i = 0; i < cars.length; i++) progress(race, cars[i]);
  /*! [rule:out */
  if (rules.out && !race.result) {
    arrange(race);
    for (let i = 0; i < rules.out.length; i++) sheet.outs[i](race, rules.out[i], told);
  }
  /*! ]rule:out */
  sortPlaces(race, false);
  for (let i = 0; i < rules.end.length && !race.result; i++) if (ENDS[rules.end[i].when](race, rules.end[i])) finish(race, rules.end[i]);
}

// ---- Laps and the line ----

function progress(race, car) {
  if (car.finishedAt || car.out) return;
  const { track, laps, sheet, cars } = race;
  const goal = track.loop ? laps * track.length : track.finish;
  if (car.dist >= goal) {
    sheet.done[car.index] = cars.length - sheet.home++;
    car.finishedAt = race.time;
    car.burst = 0;
    tell(race, 'finish', car, 1 - (sheet.home - 1) / cars.length, -1, sheet.home);
    return;
  }
  const lap = Math.floor(car.dist / track.length) + 1;
  if (track.loop && lap > car.lap) {
    car.lap = lap;
    tell(race, 'lap', car, lap / laps, -1, lap);
    if (lap === laps) tell(race, 'last_lap', car, 1, -1, lap);
  }
}

// ---- Places ----

const more = (list, { index: a }, { index: b }) => (list[a] > list[b] ? 1 : list[a] < list[b] ? -1 : 0);

/** By each key of `rank`: 1 when the first car stands better, -1 when the second does. Only whole numbers, which cost no memory. */
const BETTER = {
  done: ({ sheet }, a, b) => more(sheet.done, a, b),
  dist: (race, a, b) => (a.dist > b.dist ? 1 : a.dist < b.dist ? -1 : 0),
  '[rule:rank': 0,
  score: ({ sheet }, a, b) => more(sheet.score, a, b),
  lives: ({ sheet }, a, b) => more(sheet.lives, a, b),
  ']rule:rank': 0,
};

/** Before all else stands who is still in, and then who went out later. Where nothing else tells two apart, it is the way they came. */
function isAhead(race, a, b) {
  /*! [rule:out */
  if (a.out !== b.out) return !a.out || (b.out > 0 && a.out > b.out);
  /*! ]rule:out */
  const { rank } = race.rules;
  for (let i = 0; i < rank.length; i++) {
    const by = BETTER[rank[i]](race, a, b);
    if (by) return by > 0;
  }
  /*! [rule:rank */
  if (a.dist !== b.dist) return a.dist > b.dist;
  /*! ]rule:rank */
  return false;
}

function arrange(race) {
  const { order, cars } = race;
  for (let i = 1; i < order.length; i++) {
    const index = order[i];
    let j = i - 1;
    while (j >= 0 && isAhead(race, cars[index], cars[order[j]])) {
      order[j + 1] = order[j];
      j--;
    }
    order[j + 1] = index;
  }
}

/** Gives every car its place. The player hears of a new one, but not when `quiet`. */
export function sortPlaces(race, quiet) {
  arrange(race);
  const { order, cars } = race;
  for (let i = 0; i < order.length; i++) {
    const car = cars[order[i]];
    if (car.place === i + 1) continue;
    const better = car.place > i + 1;
    car.place = i + 1;
    if (order[i] === 0 && !quiet && !car.finishedAt) tell(race, 'place', car, better ? 1 : 0, -1, i + 1);
  }
}

/*! [rule:clock */
// ---- The clock ----

function runDown(race, told) {
  race.clock = Math.max(0, race.clock - DT);
  for (let i = 0; i < told; i++) if (race.events[i].kind === 'gate' && race.events[i].car === 0) race.clock += race.rules.clock.gate;
}
/*! ]rule:clock */

/*! [rule:score */
// ---- Points ----

/** A slide shorter than this many seconds is a tap on the brake and earns nothing. */
const LEAST_SLIDE = 0.6;

function addPoints(race, told) {
  const { cars, events, rules: { score }, sheet: { slide } } = race;
  for (let i = 0; i < told; i++) {
    const { kind, car, power, n } = events[i];
    if (cars[car].out) continue;
    // A slide counts when it ends well. A wall takes it all.
    if (kind === 'drift_end') {
      if (power > 0 && slide[car] > LEAST_SLIDE && score.drift) earn(race, cars[car], slide[car] * score.drift);
      slide[car] = 0;
    } else if (kind === 'wall' || kind === 'crash') slide[car] = 0;
    else if (kind !== 'drift' && score[kind]) earn(race, cars[car], score[kind] * (kind === 'trick' ? n : 1));
  }
  for (let i = 0; i < cars.length; i++) if (cars[i].drift && cars[i].wallRest <= 0) slide[i] += DT;
}

function earn(race, car, points) {
  race.sheet.score[car.index] += points;
  tell(race, 'points', car, 1, -1, points);
}
/*! ]rule:score */

/*! [rule:out */
// ---- Going out ----

function countIn({ cars }) {
  let still = 0;
  for (let i = 0; i < cars.length; i++) if (!cars[i].out) still++;
  return still;
}

/** How far the first of those who still race has come. */
function farthest({ cars }) {
  let dist = 0;
  for (let i = 0; i < cars.length; i++) if (!cars[i].out && !cars[i].finishedAt && cars[i].dist > dist) dist = cars[i].dist;
  return dist;
}

function takeOut(race, car, by = -1) {
  car.out = race.time;
  if (car.index === 0) race.sheet.by = by;
  tell(race, 'out', car, 1, by, countIn(race) + 1);
}

/** What takes somebody out, by the key of the rule that says so. */
const OUT = {
  /** The last one still in goes, each time somebody begins a new lap that nobody began before, or every so many seconds. Who came in is safe. */
  last(race, { last }) {
    const { cars, order, sheet } = race;
    const rounds = Math.floor(last === 'lap' ? farthest(race) / race.track.length : race.time / last);
    if (rounds <= sheet.rounds) return;
    sheet.rounds = rounds;
    if (countIn(race) < 2) return;
    let i = order.length - 1;
    while (i >= 0 && (cars[order[i]].out || cars[order[i]].finishedAt)) i--;
    if (i >= 0) takeOut(race, cars[order[i]]);
  },

  /** Each of these events costs a life. A knock and the crash that comes of it are one. */
  by(race, { by }, told) {
    const { cars, events, sheet: { lives, hurtAt } } = race;
    for (let i = 0; i < told; i++) {
      const { kind, car: index, other } = events[i];
      const car = cars[index];
      if (car.out || car.finishedAt || hurtAt[index] === race.steps || !by.includes(kind)) continue;
      hurtAt[index] = race.steps;
      lives[index]--;
      tell(race, 'life', car, 0, other, lives[index]);
      if (lives[index] === 0) takeOut(race, car, other);
    }
  },

  /** Who flees is out when somebody who catches stays near for so long. */
  caught(race, { caught }) {
    const { cars, rules: { roles }, sheet: { near } } = race;
    for (let i = 0; i < cars.length; i++) {
      if (roles[i] !== 'flee' || cars[i].out || cars[i].finishedAt) continue;
      const by = hunterNear(race, cars[i], caught.within);
      near[i] = by < 0 ? 0 : near[i] + DT;
      if (near[i] < caught.for) continue;
      takeOut(race, cars[i], by);
      race.sheet.caughtBy = by;
    }
  },
};

/** The number of a car that is out to catch and within so many metres of this one, or -1. By where both stand in the world, so that the way into a shortcut loses nobody. */
function hunterNear({ cars, rules: { roles } }, { pos }, within) {
  for (let i = 0; i < cars.length; i++) {
    const { out, pos: at } = cars[i];
    const x = at[0] - pos[0];
    const y = at[1] - pos[1];
    const z = at[2] - pos[2];
    if (roles[i] === 'catch' && !out && x * x + y * y + z * z < within * within) return i;
  }
  return -1;
}
/*! ]rule:out */

// ---- The end ----

/** What can end a race. `done` and `out` speak of the player, and `left` of the last few, when the player is one of them. */
const ENDS = {
  done: ({ cars }) => cars[0].finishedAt > 0,
  '[rule:end': 0,
  time: (race, { at }) => race.time >= at,
  clock: ({ clock }) => clock <= 0,
  '[rule:out': 0,
  out: ({ cars }) => cars[0].out > 0,
  left: (race, end) => !race.cars[0].out && countIn(race) <= end.count,
  caught({ cars, rules: { roles } }) {
    for (let i = 0; i < cars.length; i++) if (roles[i] === 'flee' && !cars[i].out) return false;
    return true;
  },
  ']rule:out': 0,
  ']rule:end': 0,
};

/** The race is over, once. Behind a player who came in, the others still race for their places; else nothing counts any more, and all roll home. */
function finish(race, end) {
  race.phase = 'finished';
  /*! [rule:end */
  if (end.when !== 'done') race.sheet.still = true;
  /*! ]rule:end */
  /*! [rule:rank */
  if (race.rules.rank[0] !== 'done') race.sheet.still = true;
  /*! ]rule:rank */
  race.result = resultOf(race, end);
  tell(race, 'over', race.cars[0], race.result.won ? 1 : 0, race.result.by, race.result.place);
}

/**
 * What the best of a race is kept in: { of: time, score, dist or lasted, better: less or more }. By its numbers to beat, by
 * its points, or by how it can be won: sooner, or by holding out longer. The kit writes it as `measure` into every race
 * that has rules.
 */
export function measureOf({ par, rank = PLAIN.rank, end = PLAIN.end }) {
  const when = end.find(({ gives }) => gives !== 'lose')?.when;
  const of = par?.of ?? (rank[0] === 'score' ? 'score' : when === 'done' || when === 'caught' ? 'time' : 'lasted');
  return { of, better: of === 'time' ? 'less' : 'more' };
}

/**
 * { place, of, won, why, by, stars, value, ranked }. `why` is the `when` that ended it. `by` is the number of the car that
 * caught the last one or knocked out the player, when that ended it, or else -1. `value` is what `measure` names, or null
 * where there is no time: only who came in has one, or who caught them all. `ranked`: the stars are those of its place.
 */
function resultOf(race, { when, gives }) {
  const { cars, rules, sheet, measure: { of: what } } = race;
  const [me] = cars;
  let value = me.finishedAt || null;
  /*! [rule:end */
  if (gives === 'lose') value = null;
  /*! ]rule:end */
  /*! [rule:out */
  if (when === 'caught' && gives !== 'lose' && !me.out) value = race.time;
  /*! ]rule:out */
  /*! [rule:measure */
  if (what !== 'time') value = { dist: me.dist, lasted: me.out || race.time, score: sheet.score?.[0] }[what];
  /*! ]rule:measure */
  const out = { place: me.place, of: cars.length, won: me.place === 1, why: when, by: -1, stars: starsFor(me.place), value, ranked: true };
  /*! [rule:unranked */
  out.ranked = gives === 'rank' && cars.length > 1 && !rules.par && !rules.sides;
  /*! ]rule:unranked */
  /*! [rule:out */
  if (when === 'out') out.by = sheet.by;
  if (when === 'caught') out.by = sheet.caughtBy;
  // Who goes out has not won, though all others went out in the same moment.
  if (me.out && out.won) Object.assign(out, { won: false, stars: starsFor(2) });
  /*! ]rule:out */
  /*! [rule:sides */
  if (rules.sides) {
    Object.assign(out, sidePlace(race));
    out.won = out.place === 1;
    // The side that comes last has lost, even as one of two.
    out.stars = out.place === out.of ? 0 : starsFor(out.place);
  }
  /*! ]rule:sides */
  /*! [rule:par */
  if (rules.par) {
    out.stars = value === null ? 0 : rules.par.steps.filter((step) => (what === 'time' ? value <= step : value >= step)).length;
    out.won = out.stars > 0;
  }
  /*! ]rule:par */
  /*! [rule:end */
  if (gives === 'win') {
    out.stars = rules.par ? Math.max(1, out.stars) : MOST_STARS;
    out.won = true;
  } else if (gives === 'lose') {
    out.stars = 0;
    out.won = false;
  }
  /*! ]rule:end */
  return out;
}

/*! [rule:sides */
/** The place of the player's side among the sides: by the points of its places, and then by its best place. */
function sidePlace({ cars, rules: { sides } }) {
  const all = new Map();
  for (const { index, place } of cars) {
    const side = all.get(sides.of[index]) ?? { points: 0, best: Infinity };
    side.points += sides.points[place - 1] ?? 0;
    side.best = Math.min(side.best, place);
    all.set(sides.of[index], side);
  }
  const mine = all.get(sides.of[0]);
  const ahead = [...all.values()].filter(({ points, best }) => points > mine.points || (points === mine.points && best < mine.best));
  return { place: 1 + ahead.length, of: all.size };
}
/*! ]rule:sides */
