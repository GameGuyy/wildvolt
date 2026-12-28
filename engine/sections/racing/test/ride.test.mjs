// Vehicles that are no car: what each number of a ride does, on real roads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drive } from '../rules/drivers.mjs';
import { compile } from '../rules/lang.mjs';
import { RIDE, rideOf } from '../rules/ride.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { valueAt } from '../rules/track.mjs';
import { files } from './old/old.mjs';

const { game: old } = compile(files);

/** The old project with other rides: `mine` for the first car, which the player has, and `theirs` for all others. */
function raceWith(mine, theirs = mine, { index = 0, rivals = 5, seed = 1 } = {}) {
  const cars = old.cars.map((car, i) => ({ ...car, ride: i ? theirs : mine }));
  return createRace({ ...old, cars, races: old.races.map((race) => ({ ...race, rivals })) }, index, { seed, car: 0 });
}

/** The player alone on the road, already going, and somebody else far behind. */
function alone(ride, theirs = ride) {
  const race = raceWith(ride, theirs, { rivals: 1 });
  while (race.phase === 'countdown') stepRace(race);
  const [me, other] = race.cars;
  // Whoever drives, the other one is of the other kind.
  other.ride = rideOf({ ride: theirs });
  Object.assign(other, { s: 40, dist: 40, speed: 0, top: 0.001 });
  Object.assign(me, { s: 150, dist: 150, x: 0, speed: 40, yaw: 0, steer: 0 });
  return { race, me, other };
}

function go(race, seconds, press = {}) {
  const kinds = [];
  for (let k = 0; k < Math.round(seconds * 60); k++) {
    stepRace(race, press);
    for (const { car, kind } of race.events) if (car === 0 && kind !== 'place') kinds.push(kind);
  }
  return kinds;
}

test('a car needs no ride, and one that writes the usual numbers out is a car to the last bit', () => {
  assert.equal(rideOf({}), RIDE);
  assert.deepEqual(rideOf({ ride: { long: 9 } }), { ...RIDE, long: 9 });
  const [plain, written] = [raceWith(undefined), raceWith({ ...RIDE })];
  for (let k = 0; k < 60 * 40; k++) {
    stepRace(plain, drive(plain, 0, 'average'));
    stepRace(written, drive(written, 0, 'average'));
  }
  const all = ({ cars }) => cars.map(({ s, x, yaw, speed, nitro, pos }) => [s, x, yaw, speed, nitro, ...pos]);
  assert.deepEqual(all(written), all(plain));
});

test('the grid leaves room for the longest', () => {
  for (const [long, apart] of [[4.4, 9], [2, 9], [8, 11], [12, 15]]) {
    const { cars } = raceWith({}, { long });
    const column = cars.filter(({ x }) => x < 0).map(({ s }) => s).sort((a, b) => a - b);
    assert.ok(Math.abs(column[1] - column[0] - apart) < 1e-9, `${long} m: ${column}`);
  }
});

test('brake, creep and hill are its own', () => {
  const slowed = (ride) => {
    const { race, me } = alone(ride);
    go(race, 0.5, { brake: true });
    const after = me.speed;
    go(race, 4, { brake: true });
    return [40 - after, me.speed];
  };
  const [car, bike] = [slowed({}), slowed({ brake: 9, creep: 2 })];
  assert.ok(Math.abs(car[0] - 13.5) < 0.6 && Math.abs(bike[0] - 4.5) < 0.6, `${car} ${bike}`);
  assert.ok(Math.abs(car[1] - 7) < 0.5 && bike[1] < 5, `${car} ${bike}`);
});

test('pull, hold and steer are factors', () => {
  const [usual, half] = [alone({}), alone({ pull: 0.5, hold: 0.5 })];
  for (const key of ['pull', 'hold', 'driftHold']) assert.equal(half.me[key], usual.me[key] / 2, key);
  const turned = (steer) => {
    const { race, me } = alone({ steer });
    go(race, 0.3, { steer: 1 });
    return me.yaw;
  };
  assert.ok(turned(0.5) < turned(1) * 0.6 && turned(1.5) > turned(1) * 1.3);
});

test('it slides and is wrecked from its own speed on', () => {
  const at = (ride, speed, press, yaw = 0, x = 0) => {
    const { race, me } = alone(ride);
    Object.assign(me, { speed, yaw, x });
    return go(race, 0.4, press);
  };
  const slide = { steer: 1, brake: true };
  assert.ok(!at({}, 14, slide).includes('drift') && at({ drift_from: 8 }, 14, slide).includes('drift'));
  assert.ok(at({}, 30, {}, 1.1, 7).includes('crash') && !at({ crash_from: 40 }, 30, {}, 1.1, 7).includes('crash'));
  assert.ok(at({ crash_from: 10 }, 16, {}, 1.1, 7).includes('crash'));
});

test('a narrow one comes nearer to the wall, and a long one that stands across needs more road', () => {
  const least = (ride, yaw) => {
    const { race, me } = alone(ride);
    Object.assign(me, { x: 30, yaw, speed: 5 });
    stepRace(race);
    return valueAt(race.track, race.track.wallRight, me.s) - me.x;
  };
  assert.ok(Math.abs(least({}, 0) - 1) < 0.01 && Math.abs(least({ wide: 0.6 }, 0) - 0.3) < 0.01);
  assert.ok(Math.abs(least({ long: 12 }, 0) - 1) < 0.01);
  assert.ok(least({ long: 12 }, 0.5) > 2.5, `${least({ long: 12 }, 0.5)}`);
});

test('two touch by their own sizes, however long they are', () => {
  const meet = (ride, theirs, ahead, aside) => {
    const { race, me, other } = alone(ride, theirs);
    race.within = Math.max(12, ride.long + 2);
    Object.assign(me, { speed: 30 });
    Object.assign(other, { s: me.s + ahead, dist: me.s + ahead, x: aside, speed: 24, fork: -1 });
    stepRace(race);
    return me.speed < 30 || Math.abs(other.x - aside) > 0.01;
  };
  const [bike, car, truck] = [{ wide: 0.6, long: 1.8 }, { wide: 2, long: 4.4 }, { wide: 2.6, long: 12 }];
  assert.ok(meet(car, car, 4, 0) && !meet(car, car, 5, 0));
  assert.ok(meet(truck, truck, 11, 0) && meet(truck, car, 8, 0) && !meet(truck, car, 8.6, 0));
  assert.ok(meet(car, car, 3, 1.5) && !meet(bike, bike, 1.2, 0.8) && meet(bike, bike, 1.2, 0.2));
});

test('the heavier one moves less', () => {
  const pushed = (mass, theirs) => {
    const { race, me, other } = alone({ mass }, { mass: theirs });
    Object.assign(me, { speed: 30 });
    Object.assign(other, { s: me.s + 3, dist: me.s + 3, x: 0, speed: 20 });
    stepRace(race);
    return [30 - me.speed, other.speed - 20];
  };
  const [[mine, other], [heavy, light]] = [pushed(1, 1), pushed(4, 1)];
  assert.ok(heavy < mine * 0.6 && light > other * 1.4, `${[mine, other, heavy, light]}`);
});

test('drivers bring vehicles of every size home', () => {
  const RIDES = {
    bicycle: { wide: 0.6, long: 1.8, tall: 1.7, mass: 0.2, brake: 12, creep: 2, crash_from: 14, see: 14, drift_from: 12 },
    truck: { wide: 2.6, long: 12, tall: 3.4, mass: 6, pull: 0.6, hold: 0.8, brake: 14 },
  };
  for (const [name, ride] of Object.entries(RIDES)) {
    for (const index of [0, 2, 3]) {
      const race = raceWith(ride, ride, { index });
      while (race.time < 280 && race.cars.some(({ finishedAt }) => !finishedAt)) {
        stepRace(race, drive(race, 0, 'average'));
        for (const { x, s, fork } of race.cars) if (fork < 0) assert.ok(Math.abs(x) < 12, `${name} at ${s}: ${x}`);
      }
      assert.ok(race.cars.every(({ finishedAt }) => finishedAt), `${name} in race ${index + 1}: ${race.cars.map(({ dist }) => Math.round(dist))}`);
    }
  }
});
