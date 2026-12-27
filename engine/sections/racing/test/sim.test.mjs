import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile } from '../rules/lang.mjs';
import { drive } from '../rules/drivers.mjs';
import { randomFrom } from '../../../core/maths.mjs';
import {
  CAR_LENGTH, CAR_WIDTH, KMH, NITRO_MIN, PERFECT_FROM, PERFECT_TO, createRace, fingerprint, stepRace,
} from '../rules/sim.mjs';
import { valueAt } from '../rules/track.mjs';
import { game } from './sample.mjs';

const input = (steer = 0, brake = false, nitro = false) => ({ steer, brake, nitro });

/** A race on a road of our own, already going, with the only rival out of the way at the start line. */
function alone(pieces, { width = 16, loop = 'no', car = '' } = {}) {
  const { game: made, problems } = compile([{ name: 'game.wv', text: `game "T" { kind: racing }
look noon { time: day }
car "Comet" { speed: 300, ${car} }
race "One" { track: "T", rivals: 1, level: 0 }
track "T" { look: noon, width: ${width}, loop: ${loop}
${pieces.join('\n')}
}` }]);
  assert.ok(made, JSON.stringify(problems));
  const race = createRace(made, 0, { seed: 1 });
  while (race.phase === 'countdown') stepRace(race);
  const [me, other] = race.cars;
  other.top = 0.001;
  other.speed = 0;
  other.x = -5;
  other.finishedAt = 0;
  return { race, me, other };
}

/** Steps on with one input, or with what a function says, and gives everything that happened to the player. */
function go(race, seconds, press = input()) {
  const seen = [];
  for (let k = 0; k < Math.round(seconds * 60); k++) {
    stepRace(race, typeof press === 'function' ? press(k, race) : press);
    for (const event of race.events) if (event.car === 0 && event.kind !== 'place') seen.push({ ...event, at: k });
  }
  return seen;
}
const kinds = (events) => events.map((event) => event.kind);

/** Puts a car somewhere on the main road. */
function put(car, s, { x = 0, speed = car.top, yaw = 0 } = {}) {
  Object.assign(car, { s, dist: s, x, speed, yaw, steer: 0, slide: 0, fork: -1 });
}

/** Drives a whole race with a test driver. `watch` sees every step. */
function run(raceIndex, style, seed, { car, watch } = {}) {
  const race = createRace(game, raceIndex, { seed, car });
  for (let k = 0; race.phase !== 'finished' && k < 60 * 240; k++) {
    stepRace(race, drive(race, 0, style));
    watch?.(race);
  }
  return race;
}

/** True when every car is a proper car on the road. */
function assertSound(race) {
  for (const car of race.cars) {
    const road = car.fork < 0 ? race.track : race.track.forks[car.fork].path;
    const along = car.fork < 0 ? car.s : car.along;
    for (const value of [car.s, car.x, car.speed, car.yaw, car.slide, car.nitro, car.dist, ...car.pos, ...car.forward, ...car.up]) {
      assert.ok(Number.isFinite(value), `car ${car.index} at ${car.s}`);
    }
    assert.ok(car.s >= 0 && car.s <= race.track.length && car.nitro >= 0 && car.nitro <= 1 && car.speed >= 0 && car.speed < 150);
    assert.ok(car.x <= valueAt(road, road.wallRight, along) - CAR_WIDTH / 2 + 0.7, `right wall at ${car.s}: ${car.x}`);
    assert.ok(car.x >= CAR_WIDTH / 2 - valueAt(road, road.wallLeft, along) - 0.7, `left wall at ${car.s}: ${car.x}`);
  }
}

test('the simulation uses no maths that differs between browsers', () => {
  for (const name of ['../rules/sim', '../rules/handling', '../rules/drivers', '../rules/track', '../../../core/maths']) {
    const code = readFileSync(new URL(`${name}.mjs`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    const used = new Set([...code.matchAll(/Math\.(\w+)/g)].map((m) => m[1]));
    for (const exact of ['abs', 'ceil', 'floor', 'imul', 'max', 'min', 'round', 'sqrt']) used.delete(exact);
    assert.deepEqual([...used], [], name);
    assert.doesNotMatch(code, /\*\*|Date|performance/, name);
  }
});

test('a car is found by its number or by its name, whatever the name is', () => {
  const [first] = game.cars;
  const odd = { ...game, cars: [...game.cars, { ...first, name: '2' }, { ...first, name: 'map' }, { ...first, name: 'length' }] };
  const chosen = (car) => createRace(odd, 0, { car }).cars[0];
  for (const name of ['2', 'map', 'length', 'Halcyon']) {
    assert.equal(chosen(name).car.name, name);
    assert.ok(chosen(name).top > 30);
  }
  assert.equal(chosen(2).car, odd.cars[2]);
  assert.equal(chosen(0).car, first);
  for (const nothing of [undefined, null, 'filter', '0', 99, -1, 1.5, NaN, {}]) assert.equal(chosen(nothing).car.name, game.startCar, String(nothing));
});

test('rivals differ from each other for any seed, a clock as well', () => {
  const minds = (seed) => createRace(game, 5, { seed }).minds.slice(1).map((mind) => `${mind.spot} ${mind.rival.wobble}`);
  for (const seed of [0, 1, 4294967295, 4294967296, 1798000000000, Number.MAX_SAFE_INTEGER, -5, 0.5, NaN, Infinity]) {
    assert.equal(new Set(minds(seed)).size, 7, `seed ${seed}`);
  }
  assert.notDeepEqual(minds(1798000000000), minds(1798000000001), 'the next millisecond is another race');
  assert.notDeepEqual(minds(7), minds(7 + 2 ** 32), 'the high part counts');
});

test('the same seed and inputs give the same race, another seed another one', () => {
  const race = (seed) => fingerprint(run(3, 'average', seed));
  assert.equal(race(5), race(5));
  assert.notEqual(race(5), race(6));
});

test('a race counts down, goes, tells its laps and ends', () => {
  const seen = [];
  const race = run(0, 'careful', 2, { watch: ({ events }) => { for (const e of events) if (e.car === 0) seen.push(`${e.kind} ${e.n}`); } });
  const told = seen.filter((line) => /^(count|go|lap|last_lap|finish) /.test(line));
  assert.deepEqual(told, ['count 3', 'count 2', 'count 1', 'go 0', 'lap 2', 'last_lap 2', `finish ${race.cars[0].place}`]);
  assert.equal(race.phase, 'finished');
  assert.ok(Math.abs(race.cars[0].finishedAt - race.time) < 1e-9);
});

test('cars wait on the grid behind each other and facing forward', () => {
  const race = createRace(game, 7, { seed: 1 });
  assert.equal(race.cars.length, 8);
  assert.equal(race.cars[0].place, 8, 'the player starts last');
  const before = race.cars.map((car) => car.s);
  for (let k = 0; k < 170; k++) stepRace(race, input(1, true, true));
  assert.deepEqual(race.cars.map((car) => car.s), before);
  for (const a of race.cars) {
    assert.ok(a.forward[2] < -0.99);
    for (const b of race.cars) assert.ok(a === b || Math.abs(a.s - b.s) > CAR_LENGTH || Math.abs(a.x - b.x) > CAR_WIDTH);
  }
});

test('the car gets going by itself and reaches what its dial promises', () => {
  const { race, me } = alone(['straight 1500']);
  go(race, 3);
  assert.ok(me.speed * KMH > 200, `${me.speed * KMH}`);
  go(race, 5);
  assert.ok(Math.abs(me.speed * KMH - 300) < 3);
});

test('steering answers at once, is smooth, and lines up again on a straight', () => {
  const { race, me } = alone(['straight 1500']);
  put(me, 200);
  go(race, 0.1, input(1));
  assert.ok(me.yaw > 0.02, 'it turns within a tenth of a second');
  let last = me.yaw;
  for (let k = 0; k < 12; k++) {
    stepRace(race, input(1));
    assert.ok(Math.abs(me.yaw - last) < 0.03, 'no jump from step to step');
    last = me.yaw;
  }
  const { x } = me;
  go(race, 1.5);
  assert.ok(Math.abs(me.yaw) < 0.01, `it runs along the road again: ${me.yaw}`);
  assert.ok(me.x > x && me.x < 7.01);
});

test('the tyres give way little by little', () => {
  const turnFor = (steer) => {
    const { race, me } = alone(['straight 1500'], { width: 30 });
    put(me, 200);
    go(race, 0.3, input(steer));
    return me.yaw;
  };
  const [some, half, full] = [turnFor(0.3), turnFor(0.6), turnFor(1)];
  assert.ok(half > some * 1.6 && full > half * 1.2, 'more wheel is more turn');
  assert.ok(full / 1 < half / 0.6, `but less and less so: ${[some, half, full]}`);
});

test('a drift is entered with brake and steering, held by the wheel, and ends with a push', () => {
  const { race, me } = alone(['straight 300', 'turn right 150 radius 75', 'straight 300']);
  put(me, 290);
  const entry = go(race, 0.5, input(1, true));
  assert.deepEqual(kinds(entry), ['drift']);
  assert.ok(me.slide > 0.25, 'the back steps out');
  const held = go(race, 1.6, input(0.4, false));
  assert.deepEqual(kinds(held), [], 'steering into it is enough to hold it');
  assert.equal(me.drift, 1);
  assert.ok(me.speed > me.top * 0.85, 'a drift keeps its speed');
  assert.ok(me.nitro > 0.25, `it filled the bar to ${me.nitro}`);
  const before = me.speed;
  const end = go(race, 0.25);
  assert.deepEqual(kinds(end), ['drift_end']);
  assert.ok(end[0].power > 0.9 && me.speed > before + 2);
  go(race, 0.6);
  assert.ok(Math.abs(me.slide) < 0.03, 'the car is straight again');
});

test('in a drift the wheel makes the bend tighter or wider, and nobody spins', () => {
  const after = (steer) => {
    const { race, me } = alone(['straight 300', 'turn right 150 radius 90', 'straight 300'], { width: 30 });
    put(me, 292);
    go(race, 0.4, input(1, true));
    go(race, 0.7, input(steer, true));
    assert.ok(Math.abs(me.yaw + me.slide) < 1.2);
    return me.x;
  };
  assert.ok(after(1) > after(0) + 1.5);
  assert.ok(after(0) > after(-1) + 1.5);
});

test('holding brake and wheel through a whole bend only brushes the inside', () => {
  const { race, me } = alone(['straight 300', 'turn left 140 radius 70', 'straight 300']);
  put(me, 285);
  const seen = go(race, 2.6, input(-1, true));
  assert.ok(!kinds(seen).includes('crash') && !kinds(seen).includes('wall'), JSON.stringify(kinds(seen)));
  assert.ok(me.speed > me.top * 0.85 && me.nitro > 0.25);
});

test('nitro is faster, more so when stronger, and a tap in the marked moment is perfect', () => {
  const reach = (second) => {
    const { race, me } = alone(['straight 1500']);
    put(me, 100);
    me.nitro = 1;
    const seen = go(race, 2.5, (k) => input(0, false, k < 5 || (second && k >= second * 60 && k < second * 60 + 5)));
    return { kinds: kinds(seen), burst: me.burst, speed: me.speed / me.top, left: me.nitro };
  };
  const [one, two, perfect] = [reach(0), reach(1.2), reach((PERFECT_FROM + PERFECT_TO) / 2)];
  assert.deepEqual([one.kinds, one.burst], [['nitro'], 1]);
  assert.deepEqual([two.kinds, two.burst], [['nitro', 'nitro'], 2]);
  assert.deepEqual([perfect.kinds, perfect.burst], [['nitro', 'perfect'], 3]);
  assert.ok(one.speed > 1.08 && two.speed > one.speed + 0.03 && perfect.speed > two.speed + 0.03, JSON.stringify([one, two, perfect]));
  assert.ok(perfect.left > two.left, 'a perfect burst also wastes less');
});

test('nitro needs some of the bar, runs out, and stops for the brake', () => {
  const { race, me } = alone(['straight 1500']);
  put(me, 100);
  me.nitro = NITRO_MIN * 0.9;
  assert.deepEqual(kinds(go(race, 0.2, input(0, false, true))), []);
  go(race, 0.1);
  me.nitro = 0.3;
  go(race, 0.2, input(0, false, true));
  assert.equal(me.burst, 1);
  go(race, 0.1, input(0, true));
  assert.equal(me.burst, 0);
  assert.ok(me.nitro > 0.2, 'what is left stays');
  go(race, 0.1);
  go(race, 0.2, input(0, false, true));
  go(race, 3);
  assert.deepEqual([me.burst, me.nitro], [0, 0]);
});

test('a nitro tap out of a drift works while the thumb is still on the brake', () => {
  const { race, me } = alone(['straight 300', 'turn right 150 radius 90', 'straight 500']);
  put(me, 292);
  me.nitro = 0.5;
  go(race, 0.8, input(1, true));
  const seen = go(race, 0.5, (k) => input(0.4, true, k < 4));
  assert.deepEqual(kinds(seen), ['drift_end', 'nitro']);
  assert.equal(me.burst, 1);
});

test('a boost pad pushes', () => {
  const { race, me } = alone(['straight 800 { boost at 200 }']);
  put(me, 150);
  const seen = go(race, 1.6);
  assert.deepEqual(kinds(seen), ['boost']);
  assert.ok(me.speed > me.top * 1.05);
});

test('a ramp gives air from real speed, a turn in the air and a landing the right way up', () => {
  const fly = (speed, spin = 'flat') => {
    const { race, me } = alone(['straight 300', `ramp 20 height 3 spin ${spin}`, 'straight 500']);
    put(me, 312, { speed: me.top * speed });
    let highest = 0;
    let turnedOver = 1;
    const seen = go(race, 4, (k, { cars: [car] }) => {
      if (car.air) highest = Math.max(highest, car.air.height);
      turnedOver = Math.min(turnedOver, spin === 'flat' ? -car.forward[2] : car.up[1]);
      return input();
    });
    const time = (seen.find((e) => e.kind === 'land').at - seen.find((e) => e.kind === 'jump').at) / 60;
    assert.ok(me.up[1] > 0.99 && me.forward[2] < -0.99 && me.air === null);
    return { kinds: kinds(seen), time, highest, turnedOver };
  };
  const fast = fly(1);
  assert.deepEqual(fast.kinds, ['jump', 'land', 'trick']);
  assert.ok(fast.time > 1 && fast.time < 2 && fast.highest > 4.5, JSON.stringify(fast));
  assert.ok(fast.turnedOver < -0.9, 'it really turned round');
  assert.ok(fly(1.35).time > fast.time + 0.2, 'more speed is more air');
  assert.deepEqual(fly(0.25).kinds, ['jump', 'land'], 'a slow car only hops');
  assert.ok(fly(1, 'roll').turnedOver < -0.9);
  assert.ok(fly(1, 'flip').turnedOver < -0.9);
});

test('a car pushed back off the start of a ramp stays on the ground', () => {
  for (const back of [1.5, 30]) {
    const { race, me } = alone(['straight 300', 'ramp 20 height 3', 'straight 500']);
    put(me, 300.2, { speed: 20 });
    go(race, 1 / 60);
    assert.equal(me.ramp, 0);
    me.s -= back;
    me.dist -= back;
    assert.deepEqual(kinds(go(race, 1 / 60)), []);
    assert.equal(me.air, null);
    assert.deepEqual(kinds(go(race, 4)), ['jump', 'land'], 'and then it jumps as usual');
  }
});

test('a ramp at the very end of a loop still throws the car', () => {
  const { race, me } = alone(['straight 250', 'turn right 180 radius 100', 'straight 250', 'turn right 180 radius 100'], { loop: 'yes' });
  const { track } = race;
  track.ramps.push({ from: track.length - 18, to: track.length, height: 3, spin: 'none' });
  put(me, track.length - 30);
  assert.deepEqual(kinds(go(race, 0.6)).filter((kind) => kind === 'jump'), ['jump']);
  track.ramps.pop();
});

test('every trick on every ramp of the sample ends the right way up', () => {
  const landed = new Set();
  for (const raceIndex of [0, 1, 2, 3]) {
    run(raceIndex, 'hurried', 4, { watch: (race) => {
      for (const event of race.events) {
        if (event.kind !== 'land' || race.cars[event.car].crashed) continue;
        assert.ok(race.cars[event.car].up[1] > 0.8);
        landed.add(raceIndex);
      }
    } });
  }
  assert.equal(landed.size, 4);
});

test('a wall slides the car along and costs a little; only head on is a crash', () => {
  const hit = (yaw) => {
    const { race, me } = alone(['straight 1500']);
    put(me, 300, { x: 6.5, yaw });
    const seen = go(race, 0.4);
    return { kinds: kinds(seen), speed: me.speed / me.top };
  };
  const slide = hit(0.3);
  assert.deepEqual(slide.kinds, ['wall']);
  assert.ok(slide.speed > 0.8 && slide.speed < 0.97, `${slide.speed}`);
  assert.ok(hit(0.6).speed < slide.speed);
  assert.deepEqual(hit(1).kinds, ['crash']);
});

test('a driver who never steers scrapes round slowly but does not stop', () => {
  const { race, me } = alone(['straight 200', 'turn right 170 radius 80', 'straight 300']);
  put(me, 180);
  go(race, 4.5);
  assert.ok(me.speed > me.top * 0.45 && me.speed < me.top * 0.85, `${me.speed / me.top}`);
});

test('after a crash the car is back within 2 seconds: on the road, forward, moving and beside the others', () => {
  const { race, me, other } = alone(['straight 1500']);
  put(me, 300, { x: 6.5, yaw: 1 });
  const seen = [];
  let took = 0;
  while (!seen.includes('back') && took < 200) {
    // The other car waits exactly where the crashed one comes to rest.
    put(other, me.s, { x: 0, speed: 0 });
    seen.push(...kinds(go(race, 1 / 60)));
    took++;
  }
  assert.deepEqual(seen, ['crash', 'back']);
  assert.ok(took <= 120, `${took} steps`);
  assert.equal(me.crashed, 0);
  assert.ok(me.speed > me.top * 0.5 && Math.abs(me.yaw) < 0.05);
  assert.ok(me.forward[2] < -0.99 && me.up[1] > 0.99);
  assert.ok(Math.abs(me.x - other.x) >= CAR_WIDTH || Math.abs(me.s - other.s) >= CAR_LENGTH);
});

test('hitting a rival at speed knocks it out, touching it does not', () => {
  const meet = (burst, faster) => {
    const { race, me, other } = alone(['straight 1500']);
    race.time = 10;
    put(other, 320, { speed: 40 });
    other.top = 40;
    put(me, 310, { speed: 40 + faster });
    me.nitro = 1;
    me.burst = burst;
    const seen = [];
    for (let k = 0; k < 60; k++) {
      stepRace(race);
      seen.push(...race.events.map((e) => `${e.kind} ${e.car} ${e.other}`));
    }
    return seen.filter((line) => /knock|hit|crash/.test(line));
  };
  assert.deepEqual(meet(3, 15), ['knockout 0 1', 'knocked 1 0', 'crash 1 -1']);
  assert.ok(meet(0, 4).includes('hit 0 1'));
});

test('passing close by without a touch is a near miss and fills nitro', () => {
  const pass = (x) => {
    const { race, me, other } = alone(['straight 1500']);
    put(other, 340, { speed: 1, x: 0 });
    put(me, 310, { x });
    const seen = kinds(go(race, 1));
    return { seen, nitro: me.nitro };
  };
  assert.deepEqual(pass(2.8).seen, ['near']);
  assert.ok(pass(2.8).nitro > 0.05);
  assert.deepEqual(pass(5).seen, []);
});

test('shortcuts can be driven, are quicker, and nobody is hurt where they part', () => {
  const { track } = createRace(game, 0, { seed: 1 });
  const [fork] = track.forks;
  const side = fork.side === 'left' ? -1 : 1;
  for (let x = 0; x <= 7; x += 0.5) {
    const race = createRace(game, 0, { seed: 1 });
    race.phase = 'racing';
    const [me] = race.cars;
    for (const other of race.cars.slice(1)) put(other, 100 + 20 * other.index, { speed: 0 });
    put(me, fork.from, { x: side * x });
    let took = false;
    const seen = go(race, 3.4, () => {
      took ||= me.fork === 0;
      assertSound(race);
      return input();
    });
    assert.ok(!kinds(seen).includes('crash'));
    if (x >= 6.5) assert.ok(took, `straight on from ${x} m leads into the shortcut`);
    if (x === 0) assert.ok(!took);
    assert.equal(me.fork, -1);
  }
});

test('shortcuts one after the other can be driven, all of them or none', () => {
  for (const pieces of [['fork left 200', 'fork left 200'], ['fork left 200', 'fork right 200'], ['fork right 150 { width: 12 }', 'fork left 300 { width: 5 }', 'fork left 100']]) {
    for (const style of ['careful', 'average', 'hurried']) {
      const taken = new Set();
      for (let seed = 1; seed <= 6; seed++) {
        const { race } = alone(['straight 300', ...pieces, 'straight 300']);
        race.minds[0].random = randomFrom(seed);
        for (let k = 0; k < 60 * 60 && race.phase !== 'finished'; k++) {
          stepRace(race, drive(race, 0, style));
          assertSound(race);
          if (race.cars[0].fork >= 0) taken.add(race.cars[0].fork);
        }
        assert.equal(race.phase, 'finished');
        assert.ok(race.time < 40, `${style} took ${race.time} s`);
      }
      if (style === 'careful') assert.equal(taken.size, pieces.length, 'every shortcut can be taken');
    }
  }
});

test('a figure eight is raced to the end, under its own bridge', () => {
  const { race } = alone(['straight 110', 'turn right 270 radius 150 climb 9', 'straight 276', 'turn left 270 radius 150 climb -9', 'straight 166'], { loop: 'yes' });
  while (race.phase !== 'finished' && race.time < 60) {
    stepRace(race, drive(race, 0, 'average'));
    assertSound(race);
  }
  assert.equal(race.phase, 'finished');
});

test('the player hears of every new place, and nobody else does', () => {
  const heard = [];
  let place = 6;
  run(0, 'careful', 3, { watch: ({ events, cars, phase }) => {
    const told = events.filter((event) => event.kind === 'place');
    if (phase !== 'racing') return;
    assert.equal(told.length, cars[0].place === place ? 0 : 1);
    for (const { car, n, power } of told) {
      assert.deepEqual([car, n, power], [0, cars[0].place, n < place ? 1 : 0]);
      heard.push(power);
    }
    ({ place } = cars[0]);
  } });
  assert.ok(heard.filter((power) => power === 1).length >= 5, 'from last to first');
  assert.ok(heard.includes(0), 'and overtaken at least once');
});

test('rivals drift, jump, use nitro, take shortcuts, make mistakes and all come in', () => {
  const seen = new Set();
  const finished = [];
  for (const [raceIndex, seed] of [[3, 1], [4, 2], [5, 3]]) {
    const watch = (race) => {
      for (const event of race.events) if (event.car > 0) seen.add(event.kind);
      if (race.cars.some((car) => car.index > 0 && car.fork >= 0)) seen.add('shortcut');
    };
    const race = run(raceIndex, 'careful', seed, { watch });
    for (let k = 0; k < 60 * 30 && race.cars.some((car) => !car.finishedAt); k++) stepRace(race);
    finished.push(...race.cars.map((car) => car.finishedAt > 0));
    assert.deepEqual(race.order.map((index) => race.cars[index].place), race.order.map((_, i) => i + 1));
    const times = race.order.map((index) => race.cars[index].finishedAt);
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
  }
  assert.ok(finished.every(Boolean));
  for (const kind of ['drift', 'jump', 'land', 'trick', 'nitro', 'perfect', 'boost', 'shortcut', 'hit', 'wall', 'near', 'knockout', 'back']) {
    assert.ok(seen.has(kind), `rivals never did: ${kind}`);
  }
});

test('three minutes of random thumbs: never stuck, never off the road, never a broken number', () => {
  for (const [raceIndex, seed] of [[4, 11], [5, 12], [6, 13], [7, 14]]) {
    const random = randomFrom(seed);
    let race = createRace(game, raceIndex, { seed });
    race.laps = 99;
    const press = input();
    let hold = 0;
    let mark = 0;
    for (let k = 0; k < 60 * 180; k++) {
      if (hold-- <= 0) {
        hold = 5 + Math.floor(random() * 45);
        press.steer = random() < 0.3 ? 0 : random() * 2.4 - 1.2;
        press.brake = random() < 0.35;
        press.nitro = random() < 0.4;
      }
      stepRace(race, press);
      assertSound(race);
      if (race.phase === 'finished') {
        race = createRace(game, raceIndex, { seed: seed + k });
        mark = 0;
      } else if (k % 300 === 299 && race.time > 6) {
        assert.ok(race.cars[0].dist > mark + 25, `5 seconds and only ${race.cars[0].dist - mark} m at ${race.cars[0].s}`);
        mark = race.cars[0].dist;
      } else if (race.time < 5) mark = race.cars[0].dist;
    }
  }
});

test('slowest and fastest cars all finish on made-up roads at the limits of the language', () => {
  const random = randomFrom(3);
  const between = (low, high) => Math.round(low + random() * (high - low));
  const pick = (list) => list[Math.floor(random() * list.length)];
  let roads = 0;
  for (let tried = 0; tried < 200 && roads < 14; tried++) {
    const width = pick([8, 10, 14, 20, 30]);
    const loop = random() < 0.5;
    const pieces = Array.from({ length: between(2, 9) }, () => {
      const kind = pick(['straight', 'turn', 'turn', 'ramp', 'fork']);
      if (kind === 'straight') return `straight ${between(20, 400)} climb ${between(-4, 4)}`;
      if (kind === 'turn') return `turn ${loop ? 'right' : pick(['left', 'right'])} ${between(20, 130)} radius ${between(width / 2 + 8, 160)} bank ${between(0, 30)}`;
      if (kind === 'ramp') return `ramp ${between(12, 40)} height 3 spin ${pick(['none', 'flat', 'roll', 'flip'])}`;
      return `fork ${pick(['left', 'right'])} ${between(100, 400)} { width: ${between(5, Math.min(12, width))}, boost at 50 }`;
    });
    const { game: made } = compile([{ name: 'game.wv', text: `game "T" { kind: racing }
look noon { time: day }
car "Slow" { speed: 180, pull: 0, grip: 1 }
car "Fast" { speed: 450, pull: 1, grip: 0, drift: 1, nitro: 1 }
race "One" { track: "T", rivals: 7, level: 1 }
track "T" { look: noon, width: ${width}, loop: ${loop ? 'yes' : 'no'}
straight ${between(100, 300)}
${pieces.join('\n')}
straight 140
}` }]);
    if (!made) continue;
    roads++;
    for (const car of ['Slow', 'Fast']) {
      const race = createRace(made, 0, { seed: tried, car });
      let k = 0;
      while (race.cars.some((c) => !c.finishedAt) && k++ < 60 * 200) {
        stepRace(race, drive(race, 0, 'hurried'));
        assertSound(race);
      }
      assert.ok(race.cars.every((c) => c.finishedAt), `someone never came in: ${pieces.join(', ')}`);
    }
  }
  assert.equal(roads, 14);
});

test('odd input cannot break a race', () => {
  const { race, me } = alone(['straight 1500']);
  for (const press of [{ steer: NaN }, { steer: Infinity }, { steer: -9, brake: 1, nitro: 'yes' }, {}, undefined]) go(race, 0.5, press);
  assertSound(race);
  assert.ok(Math.abs(me.steer) <= 1);
  const early = createRace(game, 0, { seed: 1 });
  for (const press of [{ steer: NaN }, {}]) go(early, 2, press);
  assertSound(early);
  assert.ok(Number.isFinite(early.cars[0].steer), 'nor during the countdown');
  assert.throws(() => drive(race, 0, 'reckless'), /There is no driver called reckless/);
});

/** The best car that the stars of the races before this one can buy. */
const carBy = (raceIndex) => game.cars.filter((car) => car.stars <= raceIndex * 3).at(-1).name;

test('balance: the first race is kind, every race can be won, rough driving wins less', () => {
  const SEEDS = 24;
  const wins = {};
  for (let raceIndex = 0; raceIndex < game.races.length; raceIndex++) {
    for (const [name, style, car] of [
      ['careful', 'careful', undefined], ['careful, own car', 'careful', carBy(raceIndex)],
      ['average', 'average', carBy(raceIndex)], ['hurried', 'hurried', carBy(raceIndex)],
    ]) {
      wins[name] ??= [];
      let won = 0;
      if (raceIndex === 0 && name === 'careful, own car') {
        wins[name].push(wins.careful[0]);
        continue;
      }
      for (let seed = 1; seed <= SEEDS; seed++) {
        const race = run(raceIndex, style, seed, { car });
        assert.ok(race.time >= 60 && race.time <= 150, `race ${raceIndex + 1} took ${race.time} s`);
        if (race.cars[0].place === 1) won++;
      }
      wins[name].push(won);
    }
  }
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const all = JSON.stringify(wins);
  assert.ok(wins.average[0] >= SEEDS / 2, all);
  assert.ok(wins.careful.every((won) => won >= 1), `with the start car: ${all}`);
  assert.ok(wins['careful, own car'].every((won) => won >= SEEDS / 2), all);
  assert.ok(sum(wins.hurried) < sum(wins['careful, own car']) / 2 && sum(wins.hurried) < sum(wins.average), all);
  assert.ok(wins.hurried.every((won, i) => won <= wins['careful, own car'][i]), all);
});

test('races stay close, and the player is seldom knocked out', () => {
  let knocked = 0;
  let knockouts = 0;
  let minutes = 0;
  let apart = 0;
  let races = 0;
  for (let raceIndex = 0; raceIndex < game.races.length; raceIndex++) {
    for (let seed = 40; seed < 46; seed++) {
      let last = -99;
      const race = run(raceIndex, 'average', seed, { car: carBy(raceIndex), watch: ({ events, time }) => {
        for (const event of events) {
          if (event.kind === 'knockout' && event.car === 0) knockouts++;
          if (event.kind !== 'knocked' || event.car !== 0) continue;
          knocked++;
          assert.ok(time - last > 30, 'never twice in a short time');
          last = time;
        }
      } });
      const rivals = race.cars.slice(1).map((car) => Math.abs(car.dist - race.cars[0].dist)).sort((a, b) => a - b);
      apart += rivals[0];
      races++;
      minutes += race.time / 60;
    }
  }
  assert.ok(knocked / minutes < 0.5, `knocked out ${knocked} times in ${minutes} minutes`);
  assert.ok(knockouts / minutes > 0.4, `${knockouts} knockouts in ${minutes} minutes`);
  assert.ok(apart / races < 45, `the nearest rival ends ${apart / races} m away`);
});

test('a race with 8 cars is simulated in well under 1.5 seconds', () => {
  run(5, 'average', 1);
  const start = performance.now();
  const race = run(5, 'average', 2);
  assert.equal(race.cars.length, 8);
  assert.ok(performance.now() - start < 1500);
});
