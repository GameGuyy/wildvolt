// What the page tells a player beside the race: what a step brings, who passed whom, and what to do next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keyOf } from '../../../core/page/store.js';
import { drive } from '../rules/drivers.mjs';
import { Duel, gainOf, nextStep, secondOpen } from '../rules/next.mjs';
import { newPurse } from '../rules/purse.mjs';
import { LINES, NO_STEPS } from '../rules/rewards.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { game } from './sample.mjs';

const keys = game.races.map(({ name }) => keyOf(name));
const progress = (stars, purse = {}) => ({
  races: Object.fromEntries(stars.flatMap((n, i) => (n === null ? [] : [[keys[i], { stars: n, best: 60 }]]))), purse: { ...newPurse(), ...purse },
});

test('each step says what it brings in real numbers, for every car', () => {
  for (const car of game.cars) {
    for (const line of LINES) {
      for (let step = 0; step < 3; step++) {
        const gain = gainOf(game, car, { ...NO_STEPS, [line]: step }, line);
        assert.equal(gain.price, [250, 600, 1200][step]);
        assert.equal(gain.now.length, gain.then.length);
        gain.now.forEach(({ of, value }, i) => {
          assert.equal(gain.then[i].of, of);
          const better = of === 'seconds_to' ? value - gain.then[i].value : gain.then[i].value - value;
          assert.ok(better > 0, `${car.name} ${line} ${step}: ${of} ${value} to ${gain.then[i].value}`);
        });
      }
      assert.equal(gainOf(game, car, { ...NO_STEPS, [line]: 3 }, line), null, 'no fourth step');
    }
  }
  const { now, then } = gainOf(game, game.cars[0], NO_STEPS, 'engine');
  assert.deepEqual([now[0], then[0]], [{ of: 'top', value: 290 }, { of: 'top', value: 294 }]);
});

test('the seconds to 200 are those of the race', () => {
  const race = createRace(game, 1, { seed: 1, car: 'Comet' });
  const [me] = race.cars;
  while (race.phase === 'countdown') stepRace(race);
  while (me.speed * 5.5 < 200) stepRace(race);
  const { value, to } = gainOf(game, game.cars[0], NO_STEPS, 'engine').now[1];
  assert.equal(to, 200);
  assert.ok(Math.abs(value - race.time) < 0.25, `${value} and ${race.time}`);
});

test('an upgrade never looks like a loss: the seconds are to the same speed before and after', () => {
  for (const speed of [205, 210, 212, 214, 216]) {
    for (let engine = 0; engine < 3; engine++) {
      const { now, then } = gainOf(game, { ...game.cars[0], speed }, { ...NO_STEPS, engine }, 'engine');
      assert.equal(now[1].to, then[1].to, `${speed}`);
      assert.ok(then[1].value < now[1].value, `${speed}, engine ${engine}: ${now[1].value} to ${then[1].value}`);
    }
  }
});

test('a duel tells each pass once, and not when two cars drive side by side', () => {
  const race = { phase: 'racing', cars: [{ dist: 0 }, { dist: 10 }] };
  const duel = new Duel(race, 1);
  const at = (mine) => { race.cars[0].dist = mine; return duel.note(race); };
  assert.deepEqual([0, 9, 11, 9, 11, 14, 15, 9, 5, 4].map(at), ['', '', '', '', '', 'you', '', '', 'they', '']);
  assert.equal(duel.gap, 6);
  const none = new Duel(race, -1);
  assert.equal(none.note(race), '');
});

test('the duel of a real race ends as the race does', () => {
  const race = createRace(game, 0, { seed: 2 });
  const main = race.cars.find(({ who }) => game.rivals[who]?.main).index;
  const duel = new Duel(race, main);
  const told = [];
  while (race.phase !== 'finished') {
    stepRace(race, drive(race, 0, 'careful'));
    const said = duel.note(race);
    if (said) told.push(said);
  }
  assert.ok(told.length > 0);
  told.forEach((said, i) => assert.notEqual(said, told[i - 1]));
  assert.equal(told.at(-1) === 'you', race.cars[0].place < race.cars[main].place);
});

test('there is always a next step, with one reason', () => {
  const next = (stars, purse) => nextStep(game, keys, progress(stars, purse));
  assert.deepEqual(next([]), { do: 'race', index: 0, round: 1, why: 'car', car: 'Drumlin', stars: 2 });
  assert.deepEqual(next([2], { coins: 425 }), { do: 'buy', line: 'engine', price: 250 });
  assert.deepEqual(next([2], { coins: 175, steps: { engine: 1, tyres: 0, nitro: 0 } }), { do: 'race', index: 1, round: 1, why: 'car', car: 'Old Thunder', stars: 4 });
  assert.deepEqual(next([3, 2, 3, 3, 3, 3, 3]), { do: 'race', index: 7, round: 1, why: 'next' }, 'every car is there');
  const all = [3, 3, 3, 3, 3, 3, 3, 1];
  assert.equal(secondOpen(keys, progress(all)), true);
  assert.equal(secondOpen(keys, progress([3])), false);
  assert.equal(secondOpen(keys, progress([3, 3, 3, 3, 3, 3, 3, 0])), false, 'the last race needs a star');
  assert.deepEqual(next(all), { do: 'race', index: 0, round: 2, why: 'again' });
  const again = Object.fromEntries(keys.map((key) => [key, { stars: 3, best: 50 }]));
  assert.deepEqual(next(all, { again }), { do: 'race', index: 0, round: 1, why: 'goal', paint: game.paints[0].name });
  const goals = Object.fromEntries(keys.map((key) => [key, 3]));
  assert.deepEqual(next(all, { again, goals }), { do: 'race', index: 7, round: 1, why: 'stars' });
  assert.deepEqual(next([3, 3, 3, 3, 3, 3, 3, 3], { again, goals }), { do: 'race', index: 7, round: 2, why: 'time' });
});
