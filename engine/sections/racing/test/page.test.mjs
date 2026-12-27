// The parts of the page that need no browser: quality control and saves.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as control from '../page/quality.js';
import * as saves from '../page/save.js';

const { LEVELS, Quality } = control;
const LAST = LEVELS.length - 1;
/** Feeds `seconds` of frames, each as long as `time` says for the quality of that moment. Lists the qualities on the way. */
function play(quality, seconds, time) {
  const seen = [];
  for (let gone = 0; gone < seconds * 1000;) {
    const ms = time(quality);
    gone += ms;
    if (quality.note(ms, 3)) seen.push(`${quality.scale.toFixed(2)}/${quality.level}`);
  }
  return seen;
}

test('quality comes back to everything at full size when the phone is fast', () => {
  for (const [scale, level] of [[1, LAST], [1, 1], [0.5, LAST], [0.7, 0]]) {
    const quality = new Quality(scale);
    quality.level = level;
    play(quality, 40, () => 16.7);
    assert.deepEqual([quality.scale, quality.level], [1, 0], `from ${scale}/${level}`);
  }
});

test('a level that was too much is given up at once and not tried again for a while', () => {
  const quality = new Quality(1);
  quality.level = 3;
  const seen = play(quality, 24, (q) => (q.level < 2 ? 24 : 16.7));
  assert.deepEqual(seen, ['1.00/2', '1.00/1', '1.00/2'], 'the size stays');
  assert.deepEqual([quality.scale, quality.level], [1, 2]);
});

test('a size that was too much is not tried again for a while', () => {
  const quality = new Quality(0.7);
  const seen = play(quality, 24, (q) => (q.scale > 0.85 ? 20 : 16.7));
  assert.ok(seen.length <= 4, seen.join(' '));
  assert.ok(quality.scale < 0.85 && quality.level === 0, `${quality.scale}/${quality.level}`);
});

test('a slow phone still ends at a quality it can hold', () => {
  const quality = new Quality(0.9);
  play(quality, 30, (q) => 12 + q.scale * 10 + (LAST - q.level) * 2);
  assert.ok(12 + quality.scale * 10 + (LAST - quality.level) * 2 <= 18.4, `${quality.scale}/${quality.level}`);
});

test('a phone runs the game well from 50 frames a second, with few long frames', () => {
  assert.equal(control.runsWell(60, 17), true);
  assert.equal(control.runsWell(50, 34), true);
  assert.equal(control.runsWell(49, 20), false);
  assert.equal(control.runsWell(60, 35), false);
});

test('progress from another phone never takes away a better result', () => {
  const mine = { opens: 9, car: 0, races: { a: { stars: 3, best: 60 }, b: { stars: 1, best: 80 }, c: { stars: 2, best: 0 } }, settings: { sound: true } };
  const found = { opens: 4, car: 2, races: { a: { stars: 1, best: 70 }, b: { stars: 2, best: 75 }, c: { stars: 0, best: 90 }, d: { stars: 1, best: 50 } }, settings: { sound: false } };
  const both = saves.better(mine, found);
  assert.deepEqual(both.races, { a: { stars: 3, best: 60 }, b: { stars: 2, best: 75 }, c: { stars: 2, best: 90 }, d: { stars: 1, best: 50 } });
  assert.equal(both.opens, 9);
  assert.equal(both.car, 2);
});

test('the page and the phase 0 board are packed by the same lines', async () => {
  for (const file of ['../src/page.mjs', '../../phase0/kit/lib/pack.mjs']) {
    const text = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.match(text, /fillPage/, file);
    assert.doesNotMatch(text, /&amp;|u003c/, file);
  }
});
