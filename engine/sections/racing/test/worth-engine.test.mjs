import test from 'node:test';
import assert from 'node:assert/strict';
import { worthOf } from './worth.mjs';

test('each step of engine is worth at least 0.8 percent of the time of a race', () => {
  const worth = worthOf('engine', 0, 10);
  assert.ok(worth.every((percent) => percent >= 0.8), worth.map((percent) => percent.toFixed(2)).join(', '));
});
