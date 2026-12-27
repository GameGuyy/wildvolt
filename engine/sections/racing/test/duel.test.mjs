// What the race shows of its goal and of the rival: the parts, what they say as the race goes, and that they have room.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../dist/racing.section.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { compile } from '../rules/lang.mjs';
import { gapText, goalNow } from '../ui/duel.mjs';
import { playingScreen } from '../ui/playing.mjs';
import { STYLES } from '../ui/styles.mjs';
import { files } from './sample.mjs';

const SIZES = [[800, 360], [667, 320], [360, 800], [360, 640]];
const made = (base, more = '') => compile([...files, { name: 'mine.wv', text: `style { base: ${base} }\n${more}` }]).game;
const NOW = { place: 2, cars: 6, lap: 'Lap 1/3', clock: '0:41.7', speed: 288, nitro: 0.5, track: null, dots: () => {} };
const shown = (game, extra, size = SIZES[0]) => placeScreen(game, 'playing', (about) => playingScreen(about, { ...NOW, extra }, game.screens.playing.places), size);
const LONG = { goal: { text: 'Podium, at most 1 hard hit', count: '1/2', state: '' }, gap: { name: 'Bartholomew Longways', colour: '#ff2e63' } };

test('the goal counts as the race counts it, is ready before the finish, and lost at once', () => {
  const { words } = made('street');
  const now = (goal, watch) => goalNow({ goal, at: 0, of: goal.size ?? 1, ready: false, lost: false, ...watch }, words);
  assert.deepEqual(now({ kind: 'long_drift', size: 2 }, { at: 1 }), { text: '2 long drifts', count: '1/2', state: '' });
  assert.deepEqual(now({ kind: 'long_drift', size: 2 }, { at: 3, ready: true }), { text: '2 long drifts', count: '', state: 'ready' });
  assert.deepEqual(now({ kind: 'perfect_nitro', size: 1 }), { text: 'One perfect nitro', count: '', state: '' });
  assert.deepEqual(now({ kind: 'time', size: 95 }, { at: 41.2 }), { text: 'Under 1:35', count: '', state: '' });
  assert.equal(now({ kind: 'no_walls' }, { at: 2, lost: true }).state, 'lost');
  assert.equal(goalNow({ goal: null }, words), null);
});

test('the gap to the rival is in seconds, with a plus while the rival is ahead', () => {
  assert.deepEqual([[24, 60], [-9, 60], [0.5, 60], [200, 4]].map(([gap, speed]) => gapText(gap, speed)), ['+0.4', '−0.1', '+0.0', '+9.9']);
});

test('goal and gap have their own parts in every style and size, and nothing lies on anything', () => {
  for (const base of Object.keys(STYLES)) for (const hand of ['', 'controls { left_handed: yes, buttons: L }']) {
    const game = made(base, hand);
    for (const size of SIZES) for (const state of ['', 'ready', 'lost']) {
      const label = `${base} ${hand} ${size} ${state}`;
      const { placed } = shown(game, { ...LONG, goal: { ...LONG.goal, state } }, size);
      assert.deepEqual(placed.clashes, [], label);
      for (const name of ['goal', 'rival']) assert.ok(placed.parts.some((part) => part.name === name), `${label} ${name}`);
      for (const { box: [x, y, w, h], text, cut } of placed.parts.flatMap((part) => [...walk(part.node)].map(([node]) => node)).filter(({ box }) => box)) {
        assert.ok(x >= -1 && y >= -1 && x + w <= size[0] + 1 && y + h <= size[1] + 1, `${label} ${text}`);
        assert.ok(!cut, `${label}: ${text} is cut`);
      }
      // The middle of the top belongs to the words that flash up.
      if (size[0] > size[1]) for (const { name, box } of placed.parts) if (name === 'goal' || name === 'rival') assert.ok(box[0] + box[2] < size[0] * 0.42, `${label} ${name}`);
    }
  }
});

test('both can be moved or left out, and a race without them is as it was', () => {
  const game = made('street', 'screen playing { goal: top_right, rival: off }');
  const { placed: { parts } } = shown(game, LONG);
  assert.ok(parts.find(({ name }) => name === 'goal').box[0] > 400);
  assert.ok(!parts.some(({ name }) => name === 'rival'));
  assert.deepEqual(shown(made('street'), undefined).placed.parts.map(({ name }) => name).filter((name) => name === 'goal' || name === 'rival'), []);
});
