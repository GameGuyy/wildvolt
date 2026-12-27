// The cards for paint and for the shop: what lies on them, what a touch would do, and that they fit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../dist/racing.section.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { keyOf } from '../../../core/page/store.js';
import { emptyProgress } from '../page/save.js';
import { compile } from '../rules/lang.mjs';
import { shelfOf, shelfScreen } from '../ui/shelf.mjs';
import { STYLES } from '../ui/styles.mjs';
import { files } from './sample.mjs';

const SIZES = [[800, 360], [667, 320], [360, 800], [360, 640]];
const made = (base, more = '') => compile([...files, { name: 'mine.wv', text: `style { base: ${base} }\n${more}` }]).game;
const player = (game, change = () => {}) => {
  const progress = emptyProgress(game);
  const keys = game.races.map(({ name }) => keyOf(name));
  change(progress, keys);
  return (kind, picked) => shelfOf(game, keys, progress, 0, kind, picked);
};
const item = ({ items }, id) => items.find((one) => one.id === id);

test('the shop shows flames, smokes, the colours of the main rival and the paints whose goal was missed', () => {
  const game = made('street');
  const shelf = player(game, ({ purse }, keys) => { purse.goals[keys[0]] = 1; })('shop');
  assert.deepEqual(shelf.items.slice(0, 7).map(({ id }) => id), ['flame.1', 'flame.2', 'flame.3', 'smoke.1', 'smoke.2', 'smoke.3', 'rival.3']);
  assert.equal(shelf.items.length, 7 + game.paints.length - 1);
  assert.equal(shelf.picked, 'flame.1', 'something is seen on the car at once');
});

test('one line says why a thing cannot be bought, and the button what is missing or that it can be', () => {
  const game = made('street');
  const shelf = player(game, ({ purse }) => { purse.coins = 100; purse.duel.beat = 1; });
  assert.deepEqual([shelf('shop', 'rival.3').now.note, shelf('shop', 'rival.3').now.can], ['Beat Vex 2 more times', false]);
  const flame = shelf('shop', 'flame.2').now;
  assert.deepEqual([flame.note, flame.can, flame.price - 100], [`${flame.price - 100} to go`, false, flame.price - 100]);
  const first = `${keyOf(game.races[0].name)}.1`;
  assert.match(shelf('shop', first).now.note, /^First Rain: Win a star/);
  const rich = player(game, ({ purse }) => { purse.coins = 9000; });
  assert.deepEqual([rich('shop', 'flame.2').now.note, rich('shop', 'flame.2').now.can], ['', true]);
});

test('the paints are the own one and those to win, with the goal and the race that win them', () => {
  const game = made('street');
  const shelf = player(game, ({ purse }, keys) => { purse.goals[keys[0]] = 1; purse.paint = `${keys[0]}.1`; })('paint');
  assert.equal(shelf.items.length, game.paints.length + 2);
  assert.equal(shelf.items[0].id, '');
  assert.equal(shelf.picked, shelf.items.find(({ worn }) => worn).id);
  assert.equal(shelf.now.note, 'Owned');
  const other = shelf.items.find(({ has, id }) => !has && id !== 'rival.3');
  assert.match(player(game)('paint', other.id).now.note, /^.+: .+$/);
  assert.equal(item(shelf, '').has, true);
});

test('both cards are whole in every style and size, with every thing on them picked', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    for (const size of SIZES) for (const kind of ['shop', 'paint']) for (const coins of [0, 12000]) {
      const all = player(game, ({ purse, races }, keys) => { purse.coins = coins; purse.goods = 0b1001; purse.flame = 1; for (const key of keys) races[key] = { stars: 1, best: 80 }; });
      for (const { id } of all(kind).items) {
        const { placed } = placeScreen(game, 'menu', (about) => shelfScreen(about, all(kind, id), {}), size);
        const label = `${base} ${size} ${kind} ${id} ${coins}`;
        assert.deepEqual(placed.clashes, [], label);
        const nodes = placed.parts.flatMap((part) => [...walk(part.node)].map(([node]) => node));
        for (const { box: [x, y, w, h], text, cut } of nodes.filter(({ box }) => box)) {
          assert.ok(x >= -1 && y >= -1 && x + w <= size[0] + 1 && y + h <= size[1] + 1, `${label} ${text}`);
          assert.ok(!cut, `${label}: ${text} is cut`);
        }
        assert.equal(nodes.filter(({ id }) => id?.startsWith('pick-')).length, all(kind).items.length, label);
      }
    }
  }
});

test('the author can put the card elsewhere', () => {
  const game = made('street', 'screen menu { shelf: left }');
  const shelf = player(game)('shop');
  const { placed } = placeScreen(game, 'menu', (about) => shelfScreen(about, shelf, game.screens.menu.places), SIZES[0]);
  assert.ok(placed.parts.find(({ name }) => name === 'shelf').box[0] < 60);
});
