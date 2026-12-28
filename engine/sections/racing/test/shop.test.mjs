// The shop for the coins left over: it sells what never changes a race, and nothing in it is paid twice or given for nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keyOf } from '../../../core/page/store.js';
import * as saves from '../page/save.js';
import { compile } from '../rules/lang.mjs';
import { COINS, rewardsFor } from '../rules/plan.mjs';
import { buy, earn, newPurse, noteDuel, paintsOf } from '../rules/purse.mjs';
import { nextStep } from '../rules/next.mjs';
import { buyGood, shopOf } from '../rules/shop.mjs';
import { files, game } from './sample.mjs';

const ID = 'j6ox9sy5g0vm';
const keys = game.races.map(({ name }) => keyOf(name));
const made = (rewards) => compile(files.map((file) => ({ ...file, text: file.text.replace(/rewards \{[^}]*\}/, `rewards { ${rewards} }`) })), { kept: null });

/** Somebody with coins, and with a star in the races of round one with these numbers. */
function owner(coins, starred = []) {
  const progress = saves.emptyProgress(game);
  for (const index of starred) saves.noteRace(progress, game.races[index], { stars: 2, value: 60 });
  progress.purse.coins = coins;
  return progress;
}
const ALL = game.races.map((_, i) => i);
const good = (progress, id) => shopOf(game, keys, progress).find((each) => each.id === id);
const get = (progress, id) => buyGood(game, keys, progress, id);

test('three nitro flames and three tyre smokes are there from the start', () => {
  const progress = owner(700);
  const goods = shopOf(game, keys, progress).filter(({ kind }) => kind === 'flame' || kind === 'smoke');
  assert.deepEqual(goods.map(({ id, price, open, owned }) => [id, price, open, owned]), ['flame.1', 'flame.2', 'flame.3', 'smoke.1', 'smoke.2', 'smoke.3'].map((id) => [id, 300, true, false]));
  assert.equal(new Set(goods.map(({ colour }) => colour)).size, 6);
  assert.ok(goods.every(({ colour }) => /^#[0-9a-f]{6}$/.test(colour)));
  assert.ok(get(progress, 'flame.2'));
  assert.deepEqual([progress.purse.coins, progress.purse.flame, progress.purse.smoke, good(progress, 'flame.2').owned], [400, 2, 0, true], 'and it is on the car');
  assert.equal(get(progress, 'flame.2'), false, 'not twice');
  assert.equal(progress.purse.coins, 400);
  assert.ok(get(progress, 'smoke.3'));
  assert.equal(get(progress, 'smoke.1'), false, 'too few coins');
  assert.deepEqual([progress.purse.coins, good(progress, 'smoke.1').owned, progress.purse.smoke], [100, false, 3]);
  for (const id of ['flame.4', 'flame.0', 'nothing', '', undefined, '__proto__']) assert.equal(get(owner(1e6), id), false, id);
});

test('the paint of a missed goal is sold once round one is done, and the goal still pays', () => {
  const id = `${keys[3]}.1`;
  const early = owner(5000, ALL.slice(0, -1));
  assert.deepEqual([good(early, id).open, get(early, id)], [false, false]);
  const progress = owner(5000, ALL);
  progress.purse.goals[keys[0]] = 1;
  assert.equal(good(progress, `${keys[0]}.1`), undefined, 'won already');
  assert.equal(good(progress, `${keys[3]}.2`), undefined, 'the kit has only eight paints');
  assert.deepEqual([good(progress, id).price, good(progress, id).name], [800, game.paints[3].name]);
  assert.ok(get(progress, id));
  assert.deepEqual([progress.purse.coins, progress.purse.paint, paintsOf(progress.purse, game, keys)[3].won], [4200, id, true]);
  assert.equal(get(progress, id), false);
  assert.equal(earn(progress.purse, game, keys[3], { place: 1, met: true }).goal, 100, 'the goal was not met yet');

  const short = (text) => text.split('\n').filter((line) => !/^race/.test(line) || /"(First Rain|Salt Shaker)"/.test(line)).join('\n');
  const { game: small } = compile(files.map((file) => ({ ...file, text: file.name === 'races.wv' ? short(file.text) : file.text.replace(/stars: \d+/g, 'stars: 0') })), { kept: null });
  const two = small.races.map(({ name }) => keyOf(name));
  const again = saves.emptyProgress(small);
  again.purse.coins = 5000;
  for (const race of small.races) saves.noteRace(again, race, { stars: 3, value: 60 });
  assert.equal(buyGood(small, two, again, `${two[0]}.2`), false, 'round two of that race was not driven');
  saves.noteRace(again, small.races[0], { stars: 1, value: 60 }, 2);
  assert.ok(buyGood(small, two, again, `${two[0]}.2`));
});

test('the colours of the main rival are sold after three wins against that one', () => {
  const progress = owner(5000);
  const ahead = (...list) => { for (const one of list) noteDuel(progress.purse, one); return good(progress, 'rival.3'); };
  assert.deepEqual([ahead().at, ahead().of, ahead().open, get(progress, 'rival.3')], [0, 3, false, false]);
  assert.equal(ahead(true, false, null, true).at, 2, 'not only in a row');
  assert.deepEqual([ahead(true, true).at, ahead().open, ahead().price, ahead().colour], [3, true, 1500, game.rivals[0].colour]);
  assert.ok(get(progress, 'rival.3'));
  assert.deepEqual([progress.purse.coins, progress.purse.paint], [3500, 'rival.3']);
  const [paint] = paintsOf(progress.purse, game, keys).filter(({ id }) => id === 'rival.3');
  assert.deepEqual([paint.name, paint.colour, paint.won], ['Vex colours', game.rivals[0].colour, true]);
  assert.equal(get(progress, 'rival.3'), false);
});

test('what was bought goes with the line to copy, and an old line gives no coins back', () => {
  const progress = owner(5000, ALL);
  for (let i = 0; i < 3; i++) noteDuel(progress.purse, true);
  const line = saves.toLine(progress, ID);
  for (const id of ['flame.1', 'flame.3', 'smoke.2', 'rival.3', `${keys[5]}.1`]) assert.ok(get(progress, id), id);
  assert.equal(progress.purse.coins, 5000 - 900 - 1500 - 800);
  assert.deepEqual(saves.fromLine(saves.toLine(progress, ID), ID, game), progress);
  assert.deepEqual(saves.clean(JSON.parse(JSON.stringify(progress)), game), progress);
  const bring = (text) => Object.assign(progress, saves.better(progress, saves.fromLine(text, ID, game), game));
  const before = JSON.parse(JSON.stringify(progress.purse));
  for (let i = 0; i < 3; i++) {
    bring(line);
    assert.deepEqual([progress.purse.coins, shopOf(game, keys, progress).filter(({ owned }) => owned).length], [before.coins, 5]);
  }
  assert.equal(progress.purse.duel.beat, 3);

  // Two phones that spent the same coins on different things.
  const [mine, found] = [owner(900), owner(900)];
  assert.ok(get(mine, 'flame.1') && buy(found.purse, game, 'engine') && get(found, 'smoke.1'));
  const { purse } = saves.better(mine, found, game);
  assert.deepEqual([purse.coins, purse.steps.engine], [900 - 300 - 250 - 300, 1]);
  assert.deepEqual(shopOf(game, keys, { ...mine, purse }).filter(({ owned }) => owned).map(({ id }) => id), ['flame.1', 'smoke.1']);
});

test('what was bought for the last coin is in the line to copy', () => {
  const progress = saves.emptyProgress(game);
  progress.purse.coins = 300;
  assert.ok(get(progress, 'flame.1'));
  const { purse } = saves.fromLine(saves.toLine(progress, ID), ID, game);
  assert.deepEqual([purse.coins, purse.goods, purse.flame], [0, 1, 1]);
});

test('a chosen colour that the author took away is not worn any more, but stays owned', () => {
  const purse = { goods: 127, flame: 3, smoke: 1, paint: 'rival.3' };
  const worn = (rewards) => { const { goods, flame, smoke, paint } = saves.clean({ purse }, made(rewards).game).purse; return [goods, flame, smoke, paint]; };
  assert.deepEqual(worn('on: yes'), [127, 3, 1, 'rival.3']);
  assert.deepEqual(worn('on: yes, flames: #112233'), [127, 0, 1, 'rival.3']);
  assert.deepEqual(worn('on: yes, shop: no'), [127, 0, 0, '']);
});

test('an old line gives no coins back either when the author closed the shop in between', () => {
  const { game: closed } = made('on: yes, shop: no');
  const progress = owner(5000, ALL);
  for (let i = 0; i < 3; i++) noteDuel(progress.purse, true);
  const line = saves.toLine(progress, ID);
  for (const id of ['flame.1', 'smoke.2', 'rival.3', `${keys[5]}.1`]) assert.ok(get(progress, id), id);
  const later = saves.clean(JSON.parse(JSON.stringify(progress)), closed);
  const { purse } = saves.better(later, saves.fromLine(line, ID, closed), closed);
  assert.deepEqual([purse.coins, purse.goods, purse.paid], [5000 - 600 - 1500 - 800, progress.purse.goods, progress.purse.paid]);
});

test('a paint that was bought is not named as a prize any more', () => {
  const progress = owner(0, ALL);
  progress.purse.steps = { engine: 3, tyres: 3, nitro: 3 };
  for (const race of game.races) saves.noteRace(progress, race, { stars: 3, value: 60 }, 2);
  const first = nextStep(game, keys, progress);
  assert.deepEqual([first.why, first.paint], ['goal', game.paints[0].name]);
  progress.purse.coins = 800;
  assert.ok(get(progress, `${keys[0]}.1`));
  assert.equal(nextStep(game, keys, progress).paint, game.paints[1].name);
});

test('stored nonsense gives nothing for free, and what is not owned is not worn', () => {
  const clean = (purse) => saves.clean({ purse }, game).purse;
  for (const goods of ['x', null, {}, -1, NaN]) assert.equal(clean({ goods }).goods, 0);
  assert.deepEqual([clean({ flame: 2 }).flame, clean({ smoke: 1 }).smoke, clean({ paint: 'rival.3' }).paint], [0, 0, '']);
  assert.deepEqual([clean({ flame: 7, goods: 127 }).flame, clean({ flame: 1, goods: 127 }).flame], [0, 1]);
  assert.deepEqual([clean({ paid: { [keys[1]]: 9, other: 1 } }).paid, clean({ duel: { beat: 99 } }).duel.beat], [{ [keys[1]]: 3 }, 3]);
  assert.deepEqual(newPurse(), clean({}));
});

test('prices follow the coins, and the author can name colours or close the shop', () => {
  for (const coins of COINS) {
    const { pay, shop } = rewardsFor(coins);
    const races = [shop.glow, shop.paint, shop.rival].map((price) => price / pay[0]);
    [0.6, 1.6, 3].forEach((usual, i) => assert.ok(Math.abs(races[i] / usual - 1) <= 0.25, `${coins}: ${races}`));
  }
  const colours = (rewards) => { const { game: one, problems } = made(rewards); return problems.length ? problems[0].text : [one.rewards.shop.flames, one.rewards.shop.smokes]; };
  const [flames, smokes] = colours('on: yes');
  assert.deepEqual(colours('on: yes, flames: #112233 #445566, smokes: #ABCDEF'), [['#112233', '#445566'], ['#abcdef']]);
  assert.deepEqual(colours('flames: #112233, #445566, #778899, coins: few')[0], ['#112233', '#445566', '#778899'], 'commas too');
  assert.deepEqual(colours('flames: #112233\n  coins: few'), [['#112233'], smokes]);
  assert.match(colours('flames: #112233 #112234 #112235 #112236'), /flames has 4 colours\. Use at most 3\./);
  assert.match(colours('smokes: #112233 #112233'), /smokes has #112233 twice/);
  assert.match(colours('smokes: blue'), /smokes must be up to 3 colours, as in smokes: #ff4fd8 #4dff88 #ffc93d/);
  assert.equal(flames.length, 3);

  const { game: closed, problems } = made('on: yes, shop: no');
  assert.deepEqual([problems, closed.rewards.shop], [[], undefined]);
  const progress = saves.emptyProgress(closed);
  progress.purse.coins = 1e6;
  assert.deepEqual(shopOf(closed, keys, progress), []);
  assert.equal(buyGood(closed, keys, progress, 'flame.1'), false);
  assert.ok(paintsOf(progress.purse, closed, keys).every(({ id }) => id !== 'rival.3'));
});
