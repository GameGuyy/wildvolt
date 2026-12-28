// What the rules do with a hand that no test driver has, to the last bit. Which limits these prints see: see old/hands.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { expected, prints } from './old/hands.mjs';

const before = expected();
const now = prints();

for (const [race, all] of Object.entries(before)) {
  test(`driven by a wild hand, ${race} ends as it always did`, () => assert.deepEqual(now[race], all));
}

test('no race by hand is left out', () => assert.deepEqual(Object.keys(now), Object.keys(before)));
