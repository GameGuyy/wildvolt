// What an upgrade changes on the car, so that it is seen: wider tyres, larger exhausts, a larger wing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carShape, wheelsOf } from '../page/carshape.js';

const BODIES = ['wedge', 'coupe', 'muscle', 'rally', 'hyper', 'buggy'];
const NONE = { engine: 0, tyres: 0, nitro: 0 };
const points = (car, steps) => { const { points: all } = carShape(car, true, steps); return Array.from({ length: all.length / 3 }, (_, i) => all.slice(i * 3, i * 3 + 3)); };
/** How far the points of two shapes with as many points are apart at most. */
const apart = (a, b) => Math.max(...a.map((p, i) => Math.hypot(...p.map((v, k) => v - b[i][k]))));

test('each step of an upgrade makes one thing on the car larger, on every body and with every wing', () => {
  for (const body of BODIES) {
    for (const spoiler of ['none', 'lip', 'low', 'tall']) {
      const car = { body, spoiler, height: 'normal' };
      assert.deepEqual(points(car), points(car, NONE), `${body} ${spoiler}: no steps change nothing`);
      for (let n = 1; n <= 3; n++) {
        const at = (line, of) => points(car, { ...NONE, [line]: of });
        assert.ok(apart(at('engine', n), at('engine', n - 1)) > 0.01, `${body} ${spoiler} engine ${n}`);
        const [more, less] = [at('nitro', n), at('nitro', n - 1)];
        // The first step on a car without a wing gives it one.
        assert.ok(more.length > less.length || apart(more, less) > 0.025, `${body} ${spoiler} nitro ${n}`);
        const [wide, narrow] = [n, n - 1].map((tyres) => wheelsOf(car, { ...NONE, tyres })[0]);
        assert.ok(wide.wide > narrow.wide * 1.1 && Math.abs(wide.x) >= Math.abs(narrow.x), `${body} tyres ${n}`);
        assert.equal(wide.radius, narrow.radius);
      }
    }
  }
});
