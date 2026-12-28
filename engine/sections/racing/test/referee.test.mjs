// The rules of a race as data: each field on real races, on the roads of the old project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drive } from '../rules/drivers.mjs';
import { tell } from '../rules/events.mjs';
import { compile } from '../rules/lang.mjs';
import { judge, measureOf } from '../rules/referee.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { raceOnce } from '../kit/playtest.mjs';
import { files } from './old/old.mjs';

const { game: old } = compile(files);
const LOOP = 0;
const SPRINT = 3;

const gameWith = (index, rules, more) => ({ ...old, races: old.races.map((race, i) => (i === index ? { ...race, ...more, ...(rules && { rules, measure: measureOf(rules) }) } : race)) });
const newRace = (rules, { index = LOOP, seed = 1, ...more } = {}) => createRace(gameWith(index, rules, more), index, { seed });

/** Steps on until the race is over or `seconds` have gone. `press` is a driver, an input or a function. Gives all that was told. */
function go(race, press = 'careful', seconds = 300) {
  const told = [];
  const until = race.time + seconds;
  while (race.phase !== 'finished' && race.time < until - 1e-9) {
    stepRace(race, typeof press === 'string' ? drive(race, 0, press) : typeof press === 'function' ? press(race) : press);
    for (const event of race.events) told.push({ ...event, at: race.time });
  }
  return told;
}
const started = (race) => { while (race.phase === 'countdown') stepRace(race); return race; };
const of = (told, ...kinds) => told.filter(({ kind }) => kinds.includes(kind));
/** Puts a car somewhere on the main road. */
const put = (car, s, more = {}) => Object.assign(car, { s, dist: s, x: 0, yaw: 0, slide: 0, fork: -1, ...more });

// ---- A plain race ----

test('a plain race is over in the step in which the player comes in, once, and the others race on', () => {
  for (const [index, style, seed] of [[LOOP, 'careful', 1], [LOOP, 'hurried', 2], [SPRINT, 'average', 3]]) {
    const race = newRace(null, { index, seed, rivals: 5 });
    const told = go(race, style);
    const last = race.events.map(({ kind, car }) => `${kind} ${car}`);
    assert.ok(last.indexOf('finish 0') >= 0 && last.indexOf('finish 0') < last.indexOf('over 0'), last.join());
    const [me] = race.cars;
    assert.deepEqual(race.result, { place: me.place, of: 6, won: me.place === 1, why: 'done', by: -1, stars: Math.max(0, 4 - me.place), value: me.finishedAt, ranked: true });
    const { result } = race;
    for (let k = 0; k < 60 * 40; k++) {
      stepRace(race);
      told.push(...race.events.map((event) => ({ ...event })));
    }
    assert.equal(of(told, 'over').length, 1);
    assert.equal(race.result, result);
    assert.ok(race.cars.every(({ finishedAt }) => finishedAt), 'all come in');
    assert.deepEqual(of(told, 'finish').map(({ car }) => race.cars[car].place), [1, 2, 3, 4, 5, 6]);
  }
});

test('a race without rivals is driven to its end, by the kit too', () => {
  const race = newRace(null, { rivals: 0 });
  assert.equal(race.cars.length, 1);
  go(race);
  assert.deepEqual([race.result.place, race.result.of, race.result.stars, race.result.ranked], [1, 1, 3, false]);
  const run = raceOnce(gameWith(LOOP, null, { rivals: 0 }), LOOP, { style: 'average', seed: 2 });
  assert.deepEqual([run.finished, run.place, run.stars, run.lead], [true, 1, 3, 0]);
  assert.ok(Math.abs(run.value - run.time) < 0.1);
});

test('the kit hears stars and value from the referee', () => {
  for (const seed of [1, 2, 3]) {
    const run = raceOnce(old, 1, { style: 'hurried', seed });
    assert.equal(run.stars, Math.max(0, 4 - run.place));
  }
  const lost = raceOnce(gameWith(LOOP, { clock: { from: 20, gate: 5 }, end: [{ when: 'done', gives: 'rank' }, { when: 'clock', gives: 'lose' }] }), LOOP, { style: 'careful', seed: 1 });
  assert.deepEqual([lost.finished, lost.stars, lost.value], [true, 0, null]);
});

test('what the best of a race is kept in is known from its rules alone', () => {
  const end = (...list) => list.map(([when, gives]) => ({ when, gives }));
  for (const [rules, is] of [
    [{}, 'time less'],
    [{ rank: ['done'], par: { of: 'time', steps: [50, 60, 70] } }, 'time less'],
    [{ par: { of: 'dist', steps: [900, 600, 300] } }, 'dist more'],
    [{ rank: ['score'], end: end(['time', 'rank']) }, 'score more'],
    [{ end: end(['left', 'win'], ['out', 'rank']) }, 'lasted more'],
    [{ end: end(['caught', 'win'], ['time', 'lose']) }, 'time less'],
    [{ end: end(['caught', 'lose'], ['time', 'win']) }, 'lasted more'],
    [{ end: end(['clock', 'lose'], ['done', 'rank']) }, 'time less'],
    [{ end: end(['clock', 'lose']) }, 'lasted more'],
    [{ par: { of: 'dist', steps: [900, 600, 300] }, end: end(['out', 'lose']) }, 'dist more'],
  ]) {
    const { of: what, better } = measureOf(rules);
    assert.equal(`${what} ${better}`, is, JSON.stringify(rules));
  }
});

// ---- Going out ----

const ELIMINATION = { out: [{ last: 'lap' }], end: [{ when: 'left', count: 1, gives: 'win' }, { when: 'out', gives: 'rank' }] };

test('out last every lap: each lap of the leader takes the last one, and who is left has won', () => {
  const race = newRace(ELIMINATION, { rivals: 3, laps: 3, seed: 2 });
  const told = go(race);
  // The first to begin each lap.
  const leads = [2, 3, 4].map((lap) => of(told, 'lap').find(({ n }) => n === lap).at);
  const outs = of(told, 'out');
  assert.deepEqual(outs.map(({ n }) => n), [4, 3, 2], 'the first one out is the last of all');
  for (const { car, n, at } of outs) assert.deepEqual([race.cars[car].out, race.cars[car].place], [at, n]);
  assert.deepEqual(outs.map(({ at }) => at), leads);
  assert.equal(race.cars[0].out, 0);
  assert.deepEqual(race.result, { place: 1, of: 4, won: true, why: 'left', by: -1, stars: 3, value: race.time, ranked: false });
});

test('where nobody wins by coming in, nobody comes in: laps count on, and the player drives until the end', () => {
  for (const [rivals, laps, out] of [[5, 2, 'lap'], [7, 3, 'lap'], [5, 1, 20]]) {
    const race = newRace({ ...ELIMINATION, out: [{ last: out }] }, { rivals, laps, seed: 3 });
    const told = go(race, 'careful', 500);
    const [me] = race.cars;
    assert.deepEqual([race.result.why, race.result.won, me.finishedAt], ['left', true, 0], `${rivals} rivals, ${laps} laps`);
    assert.deepEqual(of(told, 'finish', 'last_lap'), []);
    assert.equal(of(told, 'out').length, rivals);
    assert.equal(me.lap, Math.floor(me.dist / race.track.length) + 1);
    assert.ok(me.lap > laps, `${me.lap} laps`);
    assert.ok(me.speed > me.top * 0.75, 'no slower than before');
  }
  // The end of an open road is the end for all.
  const open = newRace({ end: [{ when: 'time', at: 200, gives: 'rank' }] }, { index: SPRINT, rivals: 2 });
  assert.equal(of(go(open), 'finish').length, 3);
});

test('who came in is not taken out any more', () => {
  const race = started(newRace({ rank: ['dist'], out: [{ last: 10 }] }, { rivals: 2, laps: 1 }));
  const [me, first, last] = race.cars;
  put(first, 90, { dist: race.track.length - 1, speed: 50 });
  put(me, 700);
  put(last, 600);
  race.time = 9;
  go(race, {}, 1.2);
  assert.ok(first.finishedAt > 0 && !first.out && last.out > 0 && !me.out);
  // Behind the line its laps are no laps of the race, and one alone on the road is still the last one.
  const lap = started(newRace({ out: [{ last: 'lap' }] }, { rivals: 2, laps: 1 }));
  put(lap.cars[1], 90, { dist: lap.track.length - 1, speed: 50 });
  assert.deepEqual(of(go(lap, {}, 1), 'finish', 'out').map(({ kind, car }) => [kind, car]), [['finish', 1]]);
});

test('a player who goes out has lost, though only one is left', () => {
  const race = newRace(ELIMINATION, { rivals: 1, laps: 1 });
  go(race, { brake: true });
  assert.equal(race.result.why, 'out');
  assert.deepEqual([race.result.place, race.result.won, race.result.stars, race.result.value], [2, false, 2, race.time]);
  assert.equal(race.phase, 'finished');
});

test('out last every so many seconds', () => {
  const race = newRace({ ...ELIMINATION, out: [{ last: 10 }] }, { rivals: 5, laps: 9 });
  const outs = of(go(race), 'out');
  assert.deepEqual(outs.map(({ at }) => Math.round(at)), [10, 20, 30, 40, 50].slice(0, outs.length));
  for (const { car, at } of outs) assert.ok(Math.abs(race.cars[car].out - at) < 1e-9);
});

test('a car that is out rolls to the side, stands there, and nothing touches it', () => {
  const race = started(newRace({ out: [{ last: 10 }] }, { rivals: 2, laps: 9 }));
  const [me, first, second] = race.cars;
  put(me, 700, { speed: 50 });
  put(second, 600, { speed: 50, x: 1 });
  put(first, 560, { speed: 50, x: -1, burst: 1, drift: 1 });
  race.time = 9.99;
  go(race, 'careful', 0.05);
  assert.ok(first.out > 0 && !second.out && !me.out);
  assert.deepEqual([first.place, second.place, me.place], [3, 2, 1]);
  go(race, 'careful', 6);
  const side = race.track.wallLeft[Math.round(first.s / race.track.step)] - Math.abs(first.x);
  assert.deepEqual([first.speed, first.burst, first.drift], [0, 0, 0]);
  assert.ok(Math.abs(first.yaw) < 0.01 && side < 2.5, `${side} m from the wall`);
  const { s, x } = first;
  put(me, s - 20, { x, speed: 60 });
  const told = go(race, {}, 1);
  assert.ok(me.s > s + 10, 'through it');
  assert.deepEqual(of(told, 'hit', 'near', 'knockout', 'knocked', 'crash').filter(({ car, other }) => car === 0 && other === first.index), []);
  assert.deepEqual([first.s, first.x], [s, x]);
  assert.ok(first.place === 3, 'and it stays last, though it is ahead');
});

test('who is knocked out of the race for good rolls over once and does not come back', () => {
  const race = started(newRace({ out: [{ by: ['knocked'], lives: 1 }] }, { rivals: 2, laps: 9 }));
  const [me, prey] = race.cars;
  race.time = 10;
  put(prey, 320, { speed: 40 });
  put(me, 312, { speed: 60, burst: 3, nitro: 1 });
  const told = go(race, {}, 4);
  assert.deepEqual(of(told, 'knockout', 'life', 'out', 'back').map(({ kind, car, other, n }) => [kind, car, other, n]), [['knockout', 0, 1, 0], ['life', 1, 0, 0], ['out', 1, 0, 3]]);
  assert.deepEqual([prey.crashed, prey.speed, prey.up[1] > 0.95], [0, 0, true]);
});

test('out by crashes: one accident costs one life, and the last life ends it', () => {
  const race = started(newRace({ out: [{ by: ['knocked', 'crash'], lives: 2 }], rank: ['lives', 'dist'], end: [{ when: 'out', gives: 'rank' }] }, { rivals: 3, laps: 9 }));
  const [me] = race.cars;
  const wreck = () => {
    put(me, 300 + 200 * race.sheet.lives[0], { x: 7, yaw: 1.1, speed: 40, safe: 0 });
    return go(race, {}, 4);
  };
  assert.deepEqual([...race.sheet.lives], [2, 2, 2, 2]);
  assert.deepEqual(of(wreck(), 'crash', 'life').filter(({ car }) => car === 0).map(({ kind, n }) => [kind, n]), [['crash', 0], ['life', 1]]);
  assert.equal(race.sheet.lives[0], 1);
  assert.equal(me.place, 4, 'by lives, whoever is ahead');
  wreck();
  assert.deepEqual([race.result.why, race.result.place, race.result.by], ['out', 4, -1]);
});

test('caught: a hunter that stays near for long enough, and not one that only comes by', () => {
  const rules = {
    roles: ['flee', 'catch', 'catch'], out: [{ caught: { within: 8, for: 3 } }],
    end: [{ when: 'caught', gives: 'lose' }, { when: 'time', at: 60, gives: 'win' }],
  };
  const chased = (near) => {
    const race = started(newRace(rules, { rivals: 2, laps: 9 }));
    const [me, one, two] = race.cars;
    const hold = (now) => {
      put(me, 150 + now.time, { speed: 0 });
      put(one, me.s - 200, { speed: 0 });
      put(two, me.s - (near(now.time) ? 6 : 30), { speed: 0 });
      return {};
    };
    go(race, hold, 90);
    return race;
  };
  const caught = chased((time) => time > 5);
  assert.deepEqual([caught.result.why, caught.result.by, caught.result.won, caught.result.stars], ['caught', 2, false, 0]);
  assert.ok(Math.abs(caught.time - 8) < 0.1 && caught.result.value === caught.cars[0].out, `${caught.time}`);
  const free = chased((time) => time % 4 < 2.5);
  assert.deepEqual([free.result.why, free.result.by, free.result.won, free.result.stars], ['time', -1, true, 3]);
  assert.ok(Math.abs(free.time - 60) < 0.1);
});

test('caught: a hunter close behind loses nobody on the way into a shortcut and out of it', () => {
  const race = started(newRace({ roles: ['flee', 'catch'], out: [{ caught: { within: 8, for: 3 } }], end: [{ when: 'caught', gives: 'lose' }] }, { rivals: 1, laps: 3 }));
  const [me, hunter] = race.cars;
  const [fork] = race.track.forks;
  put(me, fork.split - 40, { speed: 40, x: (fork.side === 'left' ? -1 : 1) * (race.track.width[0] / 2 - 2) });
  const past = [];
  const apart = new Set();
  const { time: from } = race;
  go(race, () => {
    // Where the player was six steps ago.
    past.push(Object.fromEntries(['s', 'dist', 'x', 'speed', 'fork', 'yaw', 'along'].map((key) => [key, me[key]])));
    if (past.length > 6) Object.assign(hunter, past.at(-7));
    if (hunter.fork !== me.fork) apart.add(me.fork);
    return {};
  }, 12);
  assert.ok(apart.has(0), 'for a moment they are on two roads');
  assert.equal(race.result?.why, 'caught');
  assert.ok(race.time - from < 3.3, `${race.time - from} s`);
});

test('the result names who caught the last one, and who took the player out', () => {
  const rules = { roles: ['flee', 'flee', 'catch', 'catch'], out: [{ caught: { within: 8, for: 1 } }], end: [{ when: 'caught', gives: 'rank' }] };
  const race = started(newRace(rules, { rivals: 3, laps: 9 }));
  const [me, prey, one, two] = race.cars;
  go(race, () => {
    [[me, 300], [prey, 600], [one, 306], [two, me.out ? 606 : 900]].forEach(([car, s]) => put(car, s, { speed: 0 }));
    return {};
  }, 9);
  assert.deepEqual([race.result.why, race.result.by], ['caught', 3]);
  // The player catches one, and a rival the last.
  const chase = started(newRace({ ...rules, roles: ['catch', 'flee', 'flee', 'catch'] }, { rivals: 3, laps: 9 }));
  const [hunter, first, last, other] = chase.cars;
  go(chase, () => {
    [[hunter, 300], [first, 306], [last, 600], [other, first.out ? 606 : 900]].forEach(([car, s]) => put(car, s, { speed: 0 }));
    return {};
  }, 9);
  assert.deepEqual([chase.result.why, chase.result.by], ['caught', 3]);
});

test('all out in the same moment: nobody has won, and who was ahead stands first', () => {
  for (const ahead of [true, false]) {
    const race = started(newRace({ out: [{ by: ['wall', 'crash'], lives: 1 }], end: [{ when: 'left', count: 1, gives: 'win' }, { when: 'out', gives: 'rank' }] }, { rivals: 3, laps: 3 }));
    race.cars.forEach((car, i) => put(car, 100 + 30 * (ahead ? 3 - i : i), { yaw: 1.3, speed: 45 }));
    go(race, () => { for (const car of race.cars) Object.assign(car, { steer: 0, yaw: Math.max(car.yaw, 1.3) }); return {}; }, 5);
    assert.equal(new Set(race.cars.map(({ out }) => out)).size, 1);
    assert.deepEqual([race.result.why, race.result.place, race.result.won, race.result.stars], ['out', ahead ? 1 : 4, false, ahead ? 2 : 0]);
  }
});

// ---- Clock and points ----

test('the clock runs down, a gate gives seconds, and no seconds left is a loss without a time', () => {
  const race = started(newRace({ clock: { from: 12, gate: 8 }, end: [{ when: 'done', gives: 'rank' }, { when: 'clock', gives: 'lose' }] }));
  assert.ok(Math.abs(race.clock - 12 + 1 / 60) < 1e-9);
  go(race, 'careful', 5);
  assert.ok(Math.abs(race.clock - 7) < 0.05);
  // Gates stand on the road only with things. Told by hand they count the same, and only for the player.
  race.events.length = 0;
  tell(race, 'gate', race.cars[0], 1);
  tell(race, 'gate', race.cars[1], 1);
  judge(race);
  assert.ok(Math.abs(race.clock - 15) < 0.05);
  const told = go(race);
  assert.ok(Math.abs(race.time - 20) < 0.1, `${race.time}`);
  assert.deepEqual([race.result.why, race.result.won, race.result.stars, race.result.value], ['clock', false, 0, null]);
  assert.equal(of(told, 'over').length, 1);
});

test('points come for what a car does, and a race can go by them', () => {
  const score = { drift: 100, trick: 80, near: 50, knockout: 200 };
  const race = newRace({ rank: ['score', 'dist'], score, end: [{ when: 'time', at: 60, gives: 'rank' }] }, { laps: 9, seed: 4 });
  const sum = Array(6).fill(0);
  const told = go(race);
  for (const { kind, car, n } of told) {
    if (kind === 'near') sum[car] += 50;
    else if (kind === 'knockout') sum[car] += 200;
    else if (kind === 'trick') sum[car] += 80 * n;
  }
  const paid = of(told, 'points');
  for (const car of race.cars) {
    const all = race.sheet.score[car.index];
    assert.ok(Math.abs(paid.filter((event) => event.car === car.index).reduce((total, { n }) => total + n, 0) - all) < 1e-6);
    assert.ok(all >= sum[car.index] && all - sum[car.index] < 60 * 100, `${car.index}: ${all}, ${sum[car.index]} of it for deeds`);
  }
  assert.ok(race.sheet.score[0] > sum[0] + 300, 'the rest is for drifts');
  const order = race.order.map((i) => race.sheet.score[i]);
  assert.deepEqual(order, [...order].sort((a, b) => b - a));
  assert.deepEqual([race.result.why, race.result.place, race.result.value], ['time', race.cars[0].place, race.sheet.score[0]]);
  const places = race.cars.map(({ place }) => place);
  for (let k = 0; k < 600; k++) stepRace(race, {});
  assert.deepEqual([race.cars.map(({ place }) => place), race.sheet.score[0]], [places, race.result.value], 'after the end all stands still');
});

test('with as many points the one ahead is better: hands off is not a win', () => {
  const race = newRace({ rank: ['score'], score: { trick: 100 }, end: [{ when: 'time', at: 3, gives: 'rank' }] });
  go(race, {});
  assert.ok([...race.sheet.score].every((points) => points === 0));
  assert.deepEqual([race.result.place, race.result.won, race.result.stars], [6, false, 0]);
  assert.deepEqual(race.order.map((i) => race.cars[i].place), [1, 2, 3, 4, 5, 6]);
});

test('a drift pays by the second, at its clean end, and nothing after a wall or for a tap', () => {
  const slide = (seconds, wall = false) => {
    const race = started(newRace({ score: { drift: 100 }, end: [{ when: 'time', at: 60, gives: 'rank' }] }, { rivals: 0, laps: 9 }));
    const [me] = race.cars;
    put(me, 292, { speed: 45 });
    const from = race.time;
    // Into the first bend, which turns right.
    go(race, (now) => (now.time - from < seconds ? { steer: 0.7, brake: true } : {}), seconds);
    if (wall) { me.x = 7.6; me.yaw = 0.5; }
    go(race, {}, 1);
    return race.sheet.score[0];
  };
  const [one, two] = [slide(1), slide(1.8)];
  // It lasts a moment longer than the thumb, by the 0.16 s after which a slide ends.
  assert.ok(Math.abs(one - 117) < 5 && Math.abs(two - one - 80) < 3, `${one} ${two}`);
  assert.equal(slide(0.3), 0);
  assert.equal(slide(1.8, true), 0);
});

// ---- The end, and what it is worth ----

test('par: a race against numbers, where place means nothing', () => {
  const stars = (rules, more) => {
    const race = newRace(rules, { rivals: 0, laps: 1, ...more });
    go(race);
    return race.result;
  };
  const { value } = stars({ par: { of: 'time', steps: [1, 2, 3] } });
  assert.ok(value > 40 && value < 70);
  for (const [steps, won] of [[[value + 1, value + 2, value + 3], 3], [[value - 1, value + 1, value + 2], 2], [[value - 2, value - 1, value], 1], [[1, 2, 3], 0]]) {
    const result = stars({ par: { of: 'time', steps } });
    assert.deepEqual([result.stars, result.won, result.value], [won, won > 0, value]);
  }
  const far = (steps) => stars({ par: { of: 'dist', steps }, end: [{ when: 'time', at: 20, gives: 'rank' }] }, { laps: 9 });
  const { value: metres } = far([9000, 8000, 7000]);
  assert.ok(metres > 500 && metres < 1300);
  assert.equal(far([metres + 10, metres - 10, 100]).stars, 2);
  const held = stars({ par: { of: 'lasted', steps: [90, 60, 30] }, end: [{ when: 'time', at: 10, gives: 'win' }] }, { laps: 9 });
  assert.deepEqual([held.won, held.stars], [true, 1], 'a win is worth a star at least');
});

test('only who came in has a time, or who caught them all', () => {
  const rules = { par: { of: 'time', steps: [40, 60, 90] }, end: [{ when: 'done', gives: 'rank' }, { when: 'time', at: 50, gives: 'rank' }] };
  for (const press of [{}, 'careful']) {
    const race = newRace(rules, { rivals: 0, laps: 2 });
    go(race, press);
    assert.equal(race.cars[0].finishedAt, 0);
    assert.deepEqual([race.result.why, race.result.value, race.result.stars, race.result.won], ['time', null, 0, false]);
  }
  const chase = started(newRace({ roles: ['catch', 'flee'], out: [{ caught: { within: 8, for: 1 } }], end: [{ when: 'caught', gives: 'win' }] }, { rivals: 1, laps: 9 }));
  go(chase, () => { put(chase.cars[0], 300, { speed: 0 }); put(chase.cars[1], 305, { speed: 0 }); return {}; }, 5);
  assert.deepEqual([chase.result.value, chase.result.stars], [chase.time, 3]);
});

test('after an end without a finish all roll home, and stop before the end of an open road', () => {
  const race = newRace({ clock: { from: 40, gate: 5 }, end: [{ when: 'done', gives: 'rank' }, { when: 'clock', gives: 'lose' }] }, { index: SPRINT, rivals: 5 });
  go(race);
  assert.equal(race.result.why, 'clock');
  for (let k = 0; k < 60 * 200; k++) stepRace(race);
  for (const { s, speed } of race.cars) assert.ok(speed < 1 && s > race.track.finish && s < race.track.length - 4, `${s} of ${race.track.length}, ${speed} m/s`);
});

test('ranked: whether the stars are those of the place', () => {
  const ranked = (rules, more) => { const race = newRace(rules, { laps: 9, ...more }); go(race, {}, 9); return race.result.ranked; };
  const end = (gives) => [{ when: 'time', at: 2, gives }];
  assert.equal(ranked({ end: end('rank') }), true);
  assert.deepEqual([{ end: end('win') }, { end: end('lose') }, { end: end('rank'), par: { of: 'dist', steps: [3, 2, 1] } }, { end: end('rank'), sides: { of: [0, 0, 0, 1, 1, 1], points: [3, 2, 1] } }].map((rules) => ranked(rules)), [false, false, false, false]);
  assert.equal(ranked({ end: end('rank') }, { rivals: 0 }), false, 'alone there is no place');
});

test('the first end that is true counts, and win and lose are no matter of the place', () => {
  const [win, lose] = ['win', 'lose'].map((gives) => {
    const race = newRace({ end: [{ when: 'time', at: 5, gives }, { when: 'time', at: 5, gives: 'rank' }] });
    go(race, {});
    return race;
  });
  assert.deepEqual([win.result.won, win.result.stars, lose.result.won, lose.result.stars], [true, 3, false, 0]);
  assert.equal(win.result.place, win.cars[0].place);
  assert.equal(of(go(win, {}, 1), 'over').length, 0);
  // Whoever still drives when it is over is driven on, and slower.
  const [me] = win.cars;
  const speed = me.speed;
  for (let k = 0; k < 240; k++) stepRace(win, { steer: 1, brake: true });
  assert.ok(me.speed < me.top * 0.75 && me.speed > 10 && speed > 0 && !me.crashed, `${me.speed}`);
});

test('sides: the places of all in a side make its place', () => {
  const end = (sides, places) => {
    const race = started(newRace({ sides, end: [{ when: 'time', at: 10, gives: 'rank' }] }, { laps: 9 }));
    race.time = 9.99;
    places.forEach((place, i) => put(race.cars[i], 900 - 60 * place, { speed: 40 }));
    go(race, {}, 1);
    return race.result;
  };
  const sides = { of: [0, 0, 0, 1, 1, 1], points: [10, 8, 6, 5, 4, 3] };
  assert.deepEqual([end(sides, [2, 5, 6, 1, 3, 4])].map(({ place, of: all, won, stars }) => [place, all, won, stars]), [[2, 2, false, 0]], '8 + 4 + 3 against 10 + 6 + 5');
  assert.deepEqual([end(sides, [1, 2, 6, 3, 4, 5])].map(({ place, of: all, won, stars }) => [place, all, won, stars]), [[1, 2, true, 3]]);
  // 10 + 5 + 3 against 8 + 6 + 4: as many, but the first of all is mine.
  assert.equal(end(sides, [6, 1, 4, 2, 3, 5]).place, 1);
  assert.deepEqual([end({ of: [0, 1, 2, 0, 1, 2], points: [10, 8, 6, 5, 4, 3] }, [3, 1, 5, 4, 2, 6])].map(({ place, of: all, stars }) => [place, all, stars]), [[2, 3, 2]]);
});

// ---- Rivals, mercy and the start ----

test('band: how rivals are held near the player, or not at all', () => {
  const paces = (band) => {
    const race = started(newRace(band === undefined ? null : { band }, { laps: 9 }));
    const seen = new Set();
    go(race, (now) => {
      now.cars.slice(1).forEach(({ pace }) => seen.add(pace));
      return { brake: true };
    }, 20);
    return { low: Math.min(...seen), high: Math.max(...seen), spots: race.minds.slice(1).map(({ spot }) => spot) };
  };
  const [usual, none, own] = [paces(), paces(false), paces({ slow: 0.5, fast: 0.3, spot: [40, 60] })];
  assert.ok(usual.low < 0.9 && usual.low > 0.87, `${usual.low}`);
  assert.deepEqual([none.low, none.high], [1, 1]);
  assert.ok(own.low < 0.55 && own.low >= 0.5, `${own.low}`);
  assert.ok(own.spots.every((spot) => spot >= 40 && spot <= 60) && new Set(own.spots).size === 5);
});

test('mercy: how well the player is protected from knocks', () => {
  const knocks = (mercy) => {
    const race = started(newRace({ mercy, end: [{ when: 'time', at: 90, gives: 'rank' }] }, { rivals: 1, laps: 99 }));
    const [me, other] = race.cars;
    // Somebody who comes from behind with nitro again and again.
    return of(go(race, (now) => {
      if (now.steps % 60 === 0 && !me.crashed) {
        put(me, me.s, { speed: 20, safe: 0 });
        put(other, Math.max(0, me.s - 7), { speed: 60, burst: 1, burstTime: 0, nitro: 1, hitRest: 0 });
      }
      return {};
    }), 'knocked').filter(({ car }) => car === 0).map(({ at }) => at);
  };
  assert.deepEqual(knocks({ from: 20, rest: 30, hard: 2 }), [], 'a weak nitro is not enough');
  const hard = knocks({ from: 20, rest: 30, hard: 1 });
  assert.ok(hard[0] > 20 && hard[0] < 26 && hard.length === 3, hard.join());
  const often = knocks({ from: 3, rest: 4, hard: 1 });
  assert.ok(often[0] < 8 && often.length > 8, often.join());
  for (const [list, rest] of [[hard, 30], [often, 4]]) list.forEach((at, i) => assert.ok(!i || at - list[i - 1] > rest));
});

test('start: a full bar, and all side by side on one line', () => {
  const { cars, track } = newRace({ start: { bar: 1, level: true } }, { rivals: 3 });
  assert.deepEqual(cars.map(({ s, nitro }) => [s, nitro]), Array(4).fill([11, 1]));
  const across = cars.map(({ x }) => x).sort((a, b) => a - b);
  across.forEach((x, i) => assert.ok(!i || x - across[i - 1] > 3));
  assert.ok(Math.abs(across[0]) < track.width[8] / 2 - 1 && Math.abs(across[0] + across[3]) < 1e-9);
});

test('start: a tap at the right moment gives a push, one too early costs a wait', () => {
  const launch = { from: 0.5, to: 0.85, push: 14, wait: 1 };
  const speeds = (tapAt) => {
    const race = newRace({ start: { launch } }, { rivals: 1 });
    const at = (seconds) => 120 + Math.round(seconds * 60);
    while (race.time < 0.9) stepRace(race, { nitro: race.steps >= at(tapAt) && race.steps < at(tapAt) + 5 });
    return race.cars[0].speed;
  };
  const [none, right, early, late] = [9, 0.6, 0.2, 0.92].map(speeds);
  assert.ok(right > none + 8, `${right} ${none}`);
  assert.equal(early, 0);
  assert.equal(late, none);
  // Good drivers hit it, and hurried ones seldom do.
  const hits = (style) => Array.from({ length: 20 }, (_, seed) => {
    const race = newRace({ start: { launch } }, { seed, rivals: 3 });
    while (race.phase === 'countdown') stepRace(race, drive(race, 0, style));
    return race.cars.map(({ launched }) => launched);
  });
  const [careful, hurried] = [hits('careful'), hits('hurried')];
  const good = (list) => list.filter(([mine]) => mine > 0).length;
  assert.ok(good(careful) >= 15 && good(hurried) <= 6, `${good(careful)} ${good(hurried)}`);
  assert.ok(careful.some((all) => all.slice(1).some((one) => one > 0)) && careful.some((all) => all.slice(1).some((one) => one < 0)), 'rivals try as well');
});
