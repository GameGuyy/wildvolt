// A race that says itself how it ended and what it is measured in, beside one that knows only places and times.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge } from '../kit/checks.mjs';
import { makeFinder } from '../kit/source.mjs';
import { walk } from '../rules/plan.mjs';
import { cleanPurse, earn, newPurse, packPurse, unpackPurse } from '../rules/purse.mjs';
import { bestIn, isBetter, payFor, starsFor } from '../rules/rewards.mjs';
import { Watch } from '../rules/watch.mjs';
import { files, game } from './sample.mjs';

const POINTS = { measure: { of: 'score', better: 'more' } };
const LASTED = { measure: { of: 'lasted', better: 'more' } };

test('the first three places have stars, and what is no place has none', () => {
  assert.deepEqual([1, 2, 3, 4, 8, 0, NaN, undefined].map(starsFor), [3, 2, 1, 0, 0, 0, 0, 0]);
});

test('a race pays by its stars, and a loss like the last place', () => {
  assert.deepEqual([3, 2, 1, 0].map((stars) => payFor(game, { place: 1, stars }).place), [500, 375, 300, 250]);
  for (const place of [1, 2, 3, 4]) assert.deepEqual(payFor(game, { place }), payFor(game, { stars: starsFor(place) }));
  const lost = payFor(game, { place: 1, stars: 0, drifts: 2 });
  assert.deepEqual(lost, payFor(game, { place: game.races[0].rivals + 1, drifts: 2 }));
});

test('what is no number never reaches a purse', () => {
  for (const race of [{}, { place: NaN }, { place: 0 }, { stars: NaN }, { stars: null }, { stars: -2 }, { stars: 2.5 }, { stars: 9 }, { place: 1, drifts: NaN, perfects: NaN }, { place: 2, drifts: null }]) {
    const purse = { ...newPurse(), coins: 700 };
    const paid = earn(purse, game, 'a', race);
    assert.ok(Object.values(paid).every(Number.isInteger) && paid.all >= 250, JSON.stringify([race, paid]));
    assert.equal(purse.coins, 700 + paid.all, 'and what was there stays');
  }
});

test('a higher score is a better best, and a shorter time', () => {
  assert.deepEqual([isBetter({}, 40, 50), isBetter({}, 50, 40), isBetter({}, 50, 0), isBetter({}, 0, 50), isBetter({}, NaN, 50)], [true, false, true, false, false]);
  assert.deepEqual([isBetter(POINTS, 900, 4000), isBetter(POINTS, 4000, 900), isBetter(LASTED, 61, 60)], [false, true, true]);
  assert.deepEqual([39.51249, 36000, -1, NaN, undefined, 'x'].map((value) => bestIn({}, value)), [39.512, 0, 0, 0, 0, 0]);
  assert.deepEqual([40000, 1e9, NaN].map((value) => bestIn(POINTS, value)), [40000, 0, 0]);
  assert.deepEqual([[5], '12', true, null].map((value) => bestIn({}, value)), [0, 0, 0, 0], 'what a spoiled save may hold');
});

test('a score of the second round outlives the next start and the way to another phone', () => {
  const scored = { ...game, races: game.races.map((race, i) => (i === 1 ? { ...race, ...POINTS } : race)) };
  const keys = game.races.map((_, i) => `k${i}`);
  const purse = { ...newPurse(), coins: 5, again: { k0: { stars: 2, best: 71.25 }, k1: { stars: 3, best: 48250 } } };
  assert.deepEqual(cleanPurse(unpackPurse(packPurse(purse)), scored, keys), purse);
  assert.equal(cleanPurse(purse, game, keys).again.k1.best, 0, 'no race takes that many seconds');
});

test('a goal waits for the end that the referee sees, and counts only with a star', () => {
  const see = (result) => {
    const race = { cars: [{ finishedAt: 0, place: 1, drift: 0, driftTime: 0, fork: -1, dist: 0 }], events: [{ kind: 'perfect', car: 0, power: 1 }], laps: 1, time: 20, track: { forks: [], length: 1000 } };
    const watch = new Watch(race, { kind: 'perfect_nitro', size: 1 });
    watch.note(race);
    assert.deepEqual([watch.ready, watch.met, watch.lost], [true, false, false]);
    race.result = result;
    watch.note(race);
    return [watch.met, watch.lost];
  };
  assert.deepEqual(see({ place: 1, stars: 2 }), [true, false]);
  assert.deepEqual(see({ place: 1, stars: 0 }), [false, true], 'knocked out while first');
});

test('the two players that the kit plans for win two stars and three in every race', () => {
  const last = (player) => walk(game, player).at(-1);
  assert.deepEqual([last('second').stars, last('first').stars], [2 * game.races.length, 3 * game.races.length]);
});

test('a race is judged by its own numbers where it has them', () => {
  const [road] = game.tracks;
  const run = (style) => ({ style, finished: true, stuck: null, time: 14, place: style === 'careful' ? 1 : 2, stars: style === 'careful' ? 3 : 2, drifts: 0, crashes: [], walls: [], jumps: {}, tricks: {}, pads: {}, forks: {} });
  const results = { races: [{ car: game.startCar, long: 0, runs: ['careful', 'average', 'hurried'].map(run) }], solo: [], people: null };
  const told = (own) => judge({ ...game, rewards: undefined, tracks: [road], races: [{ ...game.races[0], track: road.name, ...own }] }, results, makeFinder(files))
    .map(({ text }) => text).filter((text) => /over in|nobody drifted|with no bend/.test(text));
  const plain = told({});
  assert.match(plain[0], /over in 14 s -> .*; 60 to 150 s works best$/);
  assert.match(plain[1], /nobody drifted/);
  assert.deepEqual(told({ judge: { time: [10, 30], best: [12, 25], drifts: false } }), []);
  assert.match(told({ judge: { time: [20, 50], best: [25, 40], drifts: false } })[0], /over in 14 s -> .*; 25 to 40 s works best$/);
  assert.match(told({ judge: { bends: 50 } }).at(-1), /with no bend, ramp or shortcut/);
  assert.equal(told({ judge: { bends: 0 } }).length, 2);
});
