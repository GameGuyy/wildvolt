// How the cars are built, which needs no browser. How much the game weighs is in screens.test.mjs.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Shape } from '../../../core/page/shape.js';
import { carShape, lampsOf, numberOf } from '../page/carbody.js';
import { itemOf } from '../page/garage.js';
import { RIDE } from '../rules/ride.mjs';

const BODIES = ['wedge', 'coupe', 'muscle', 'rally', 'hyper', 'buggy'];
const HEIGHTS = ['low', 'normal', 'high'];
const SPOILERS = ['none', 'lip', 'wing', 'tall'];
const MOST = { near: 2850, far: 520 };

function* everyCar() {
  for (const body of BODIES) for (const height of HEIGHTS) for (const spoiler of SPOILERS) {
    for (const near of [true, false]) yield { car: { body, height, spoiler }, near, name: `${body}, ${height}, ${spoiler}, ${near ? 'near' : 'far'}` };
  }
}

test('every car has real points and not too many triangles', () => {
  for (const { car, near, name } of everyCar()) {
    const shape = carShape(car, near);
    assert.ok([...shape.points, ...shape.uvs].every(Number.isFinite), `${name}: a number that is not one`);
    const { indices } = shape.finish();
    const most = near ? MOST.near : MOST.far;
    assert.ok(indices.length / 3 <= most, `${name}: ${indices.length / 3} triangles, at most ${most}`);
    assert.ok(Object.values(lampsOf(car)).flat().every(Number.isFinite), `${name}: lamps`);
  }
});

test('the garage has of every car all that is asked of a vehicle, and refuses a body that nobody has made', () => {
  for (const body of BODIES) {
    const item = itemOf({ name: 'One', body, height: 'normal', spoiler: 'lip', paint: '#2060d0', trim: '#101010', stripe: 'none' });
    assert.equal(item.shape, 'car');
    assert.ok(item.near instanceof Shape && item.far instanceof Shape);
    assert.deepEqual([item.wheels.length, item.contacts.length, item.contacts], [4, 2, item.wheels.slice(0, 2)], 'marks come from the wheels at the back');
    assert.ok(item.contacts.every(({ z }) => z < 0) && item.wheels.every(({ rim, spokes }) => rim.length === 3 && spokes > 4));
    assert.ok(item.pipes.length && item.pipes.every((at) => at.length === 3 && at.every(Number.isFinite)));
    assert.deepEqual([item.lamps.nose.length, item.lamps.tail.length, item.paint.length], [4, 4, 3]);
    assert.equal(item.box, RIDE, 'as much room as a car takes');
  }
  assert.throws(() => itemOf({ name: 'One', body: 'van', height: 'normal', spoiler: 'none', paint: '#2060d0' }), /"van"/);
});

test('a car wears one of the good numbers, always the same', () => {
  const worn = new Set(Array.from({ length: 3000 }, (_, i) => numberOf(`Car ${i}`)));
  for (const bad of [0, 14, 18, 69, 88]) assert.ok(!worn.has(bad), `wears ${bad}`);
  assert.ok(worn.size > 90 && Math.max(...worn) < 100);
  assert.equal(numberOf('Comet'), numberOf('Comet'));
});

/** Looks straight up from under the car: the places where the first thing seen is an inside. */
function openings(points) {
  const nearest = new Map();
  for (let i = 0; i < points.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = points.slice(i, i + 9);
    // Above 0 when it faces up: x right, y up, z forward is a left-handed set.
    const turn = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(turn) < 1e-7) continue;
    for (let gx = Math.ceil(Math.min(ax, bx, cx) / 0.021); gx * 0.021 <= Math.max(ax, bx, cx); gx++) {
      for (let gz = Math.ceil(Math.min(az, bz, cz) / 0.017); gz * 0.017 <= Math.max(az, bz, cz); gz++) {
        const [x, z] = [gx * 0.021, gz * 0.017];
        const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / turn;
        const v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / turn;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const y = ay + u * (by - ay) + v * (cy - ay);
        const key = `${gx},${gz}`;
        if (!nearest.has(key) || y < nearest.get(key).y) nearest.set(key, { y, down: turn < 0, x, z });
      }
    }
  }
  return [...nearest.values()].filter((hit) => !hit.down);
}

test('no car is open from below', () => {
  for (const { car, near, name } of everyCar()) {
    if (car.spoiler !== 'none') continue; // the thin edges of a wing are no openings
    const open = openings(carShape(car, near).points).filter(({ x }) => Math.abs(x) < 0.85); // nor are those of the arches
    assert.ok(open.length < 12, `${name}: ${open.length} places, such as ${JSON.stringify(open.slice(0, 3))}`);
  }
});
